import type { AgentConfig, AgentMessage, EngineEvent, PermissionSettings, ToolDefinition } from '@loop-types'
import { EngineEventEmitter } from './events'
import { StreamClient, type StreamCallbacks } from './stream'
import { createToolRegistry, createComputerToolRegistry, mergeToolRegistries, type ToolSpec, ALL_TOOL_DEFINITIONS } from './tools'
import { buildApiMessages, compactContext, estimateMessageTokens, estimateSessionTokens, shouldCompact, type ContextSession } from './context'
import { useStore } from '../store'

/**
 * CodeWhale 风格的核心引擎
 * 
 * 每个 Agent 的交互是一个"回合"（Turn）：
 * 1. 构建请求（消息历史 + system prompt + 工具定义）
 * 2. 流式请求 LLM
 * 3. 解析内容块（文本、思考、工具调用）
 * 4. 执行工具（并行/串行，支持审批）
 * 5. 将工具结果写回会话，进入下一回合
 * 
 * 引擎在后台运行，通过事件与 UI 通信。
 */

export interface AgentTurn {
  step: number
  maxSteps: number
  messages: AgentMessage[]
  usage: { inputTokens: number; outputTokens: number }
}

export interface EngineConfig {
  maxTurnSteps: number
  tokenBudget: number
  temperature: number
  autoApprove: boolean
  enableTools: boolean
}

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  maxTurnSteps: 25,
  tokenBudget: 8000,
  temperature: 0.7,
  autoApprove: false,
  enableTools: true
}

export class AgentEngine {
  readonly events = new EngineEventEmitter()
  private abortController: AbortController | null = null
  private currentStreamClient: StreamClient | null = null
  private paused = false
  private pausePromise: Promise<void> | null = null
  private pauseResolve: (() => void) | null = null
  private config: EngineConfig
  // 流式内容缓冲（实例级别，用于 cancel 时清理）
  private contentBuffer: string = ''
  private contentFlushTimer: ReturnType<typeof setTimeout> | null = null
  private currentAgentId: string = ''
  private readonly FLUSH_DELAY_MS = 80

  constructor(config: Partial<EngineConfig> = {}) {
    this.config = { ...DEFAULT_ENGINE_CONFIG, ...config }
  }

  private flushContent(): void {
    if (this.contentBuffer) {
      this.events.emit({ type: 'message_delta', agentId: this.currentAgentId, content: this.contentBuffer })
      this.contentBuffer = ''
    }
    this.contentFlushTimer = null
  }

  private clearContentFlushTimer(): void {
    if (this.contentFlushTimer) {
      clearTimeout(this.contentFlushTimer)
      this.contentFlushTimer = null
    }
  }

  private appendToBuffer(content: string, agentId: string): void {
    this.currentAgentId = agentId
    this.contentBuffer += content
    this.clearContentFlushTimer()
    // 如果内容以标点符号或换行结尾，立即刷新，让用户看到完整句子
    if (/[。，！？；：\.\,\!\?\;\:\n]$/.test(this.contentBuffer)) {
      this.flushContent()
    } else {
      this.contentFlushTimer = setTimeout(() => this.flushContent(), this.FLUSH_DELAY_MS)
    }
  }

  private ensureContentFlushed(): void {
    this.clearContentFlushTimer()
    this.flushContent()
  }

  /**
   * 执行一个 Agent 的完整回合
   * 参考 CodeWhale 的 handle_deepseek_turn
   */
  async executeTurn(
    agent: AgentConfig,
    projectPath: string,
    initialMessages: AgentMessage[] = [],
    systemPrompt: string = '',
    workspacePath?: string  // 新增：工作空间路径
  ): Promise<{ messages: AgentMessage[]; usage: { inputTokens: number; outputTokens: number } }> {
    const abortController = new AbortController()
    this.abortController = abortController

    const session: ContextSession = {
      messages: [...initialMessages],
      systemPrompt: systemPrompt || agent.systemPrompt,
      maxTokens: 4096,
      tokenBudget: this.config.tokenBudget
    }

    const turn: AgentTurn = {
      step: 0,
      maxSteps: this.config.maxTurnSteps,
      messages: [],
      usage: { inputTokens: 0, outputTokens: 0 }
    }

    let turnError: string | null = null
    let streamRetryAttempts = 0
    const MAX_STREAM_RETRIES = 3

    this.events.emit({ type: 'turn_start', agentId: agent.id, turn: 1 })

    try {
      while (turn.step < turn.maxSteps) {
        // P1-5: 每轮开始时重置内容缓冲，避免残留 buffer 被错误刷新
        this.contentBuffer = ''
        this.currentAgentId = ''

        if (abortController.signal.aborted) {
          this.events.emit({ type: 'turn_complete', agentId: agent.id, status: 'interrupted' })
          return { messages: session.messages, usage: turn.usage }
        }

        await this.checkPaused()

        // 1. 自动压缩上下文（CodeWhale 风格）
        if (shouldCompact(session)) {
          this.events.emit({ type: 'status', agentId: agent.id, message: '自动压缩上下文...' })
          const compacted = compactContext(session, 10)
          if (compacted.summary) {
            session.messages = [
              { id: `compact-${Date.now()}`, agentId: agent.id, role: 'system', content: compacted.summary, timestamp: new Date().toISOString() },
              ...compacted.messages
            ]
          } else {
            session.messages = compacted.messages
          }
          this.events.emit({ type: 'context_compacted', agentId: agent.id, before: initialMessages.length, after: session.messages.length })
        }

        // 2. 构建 API 请求
        const apiMessages = buildApiMessages(session)
        const tools = this.config.enableTools ? ALL_TOOL_DEFINITIONS : undefined
        const providerId = agent.apiKeyId || useStore.getState().settings.defaultProvider || ''

        if (!providerId) {
          turnError = '未配置 API 提供商'
          break
        }

        // 3. 流式请求
        this.events.emit({ type: 'status', agentId: agent.id, message: `回合 ${turn.step + 1}/${turn.maxSteps}：正在思考...` })

        let streamContent = ''
        let streamThinking = ''
        let toolCalls: Array<{ id: string; name: string; input: string }> = []
        let currentToolCall: { id: string; name: string; inputBuffer: string } | null = null

        const requestId = `stream-${agent.id}-${Date.now()}`
        // 重置内容缓冲（防止之前取消留下的状态）
        this.contentBuffer = ''
        this.currentAgentId = agent.id

        const streamClient = new StreamClient(requestId, {
          onContent: (content) => {
            streamContent += content
            this.appendToBuffer(content, agent.id)
          },
          onThinking: (thinking) => {
            streamThinking += thinking
            this.events.emit({ type: 'thinking_delta', agentId: agent.id, content: thinking })
          },
          onToolCall: (toolId, toolName) => {
            currentToolCall = { id: toolId, name: toolName, inputBuffer: '' }
            this.events.emit({ type: 'tool_call_start', agentId: agent.id, toolId, toolName, input: {} })
          },
          onToolInput: (toolId, partialInput) => {
            if (currentToolCall && currentToolCall.id === toolId) {
              currentToolCall.inputBuffer += partialInput
            }
            this.events.emit({ type: 'tool_input_delta', agentId: agent.id, toolId, content: partialInput })
          },
          onUsage: (inputTokens, outputTokens) => {
            turn.usage.inputTokens += inputTokens
            turn.usage.outputTokens += outputTokens
          },
          onDone: () => {
            // 流完成时确保剩余 buffer 被刷新
            this.ensureContentFlushed()
          },
          onError: (error) => {
            // 错误由 executeTurn 后面的统一逻辑处理（通过 catch 块中的 turnError）
            this.ensureContentFlushed()
          }
        })
        
        this.currentStreamClient = streamClient

        try {
          await streamClient.start(
            providerId,
            apiMessages,
            tools,
            this.config.temperature,
            session.maxTokens
          )
        } catch (err: any) {
          // 透明重试（CodeWhale 风格）
          if (streamRetryAttempts < MAX_STREAM_RETRIES && !streamContent && toolCalls.length === 0) {
            streamRetryAttempts++
            this.events.emit({ type: 'status', agentId: agent.id, message: `连接中断，重试 ${streamRetryAttempts}/${MAX_STREAM_RETRIES}...` })
            continue
          }
          turnError = err.message || '流式请求失败'
          break
        } finally {
          // 确保流结束后剩余 buffer 被刷新
          this.ensureContentFlushed()
          // 收集工具调用（使用函数避免 TypeScript  narrowing 问题）
          const finalizeTool = (tc: any) => {
            if (!tc) return
            try {
              const parsedInput = JSON.parse(tc.inputBuffer || '{}')
              toolCalls.push({ id: tc.id, name: tc.name, input: parsedInput })
            } catch {
              toolCalls.push({ id: tc.id, name: tc.name, input: tc.inputBuffer })
            }
          }
          finalizeTool(currentToolCall)
          streamClient.dispose()
        }

        // 4. 重置重试计数器（成功时）
        if (!turnError) {
          streamRetryAttempts = 0
        }

        // 5. 发送 message_complete 事件
        if (streamContent || streamThinking) {
          this.events.emit({ type: 'message_complete', agentId: agent.id, content: streamContent || streamThinking })
        }

        // 6. 将 assistant 消息添加到会话（包含 toolCalls 以便后续 API 调用）
        const assistantMsg: AgentMessage = {
          id: `msg-${Date.now()}-a`,
          agentId: agent.id,
          role: 'assistant',
          content: streamContent || streamThinking,
          timestamp: new Date().toISOString(),
          tokenCount: estimateTokens(streamContent) + estimateTokens(streamThinking),
          toolCalls: toolCalls.length > 0 ? toolCalls : undefined
        }
        session.messages.push(assistantMsg)

        // 7. 如果没有工具调用，回合结束
        if (toolCalls.length === 0) {
          this.events.emit({ type: 'turn_complete', agentId: agent.id, status: 'success' })
          return { messages: session.messages, usage: turn.usage }
        }

        // 8. 执行工具调用
        for (const toolCall of toolCalls) {
          if (abortController.signal.aborted) {
            this.events.emit({ type: 'turn_complete', agentId: agent.id, status: 'interrupted' })
            return { messages: session.messages, usage: turn.usage }
          }

          await this.checkPaused()

          const result = await this.executeTool(toolCall, agent, projectPath, workspacePath)

      // 将工具结果添加到会话（包含 tool_call_id 以便 API 正确关联）
          const isComputer = toolCall.name === 'computer'
          const isBrowserScreenshot = toolCall.name === 'browser_screenshot'
          const toolResultMsg: AgentMessage = {
            id: `msg-${Date.now()}-t`,
            agentId: agent.id,
            role: 'tool',
            content: isComputer && result.base64
              ? `[Computer Action: ${(toolCall.input as any)?.action?.type || 'unknown'}]
执行结果：操作已完成，截图已附上。`
              : isBrowserScreenshot && result.base64
                ? `[Browser Screenshot]
截图已附上。URL: ${result.url || '未知'}`
                : `[Tool Result: ${toolCall.name}]
${JSON.stringify(result, null, 2)}`,
            imageData: (isComputer && result.base64) || (isBrowserScreenshot && result.base64) ? result.base64 : undefined,
            timestamp: new Date().toISOString(),
            tokenCount: undefined,
            toolCallId: toolCall.id
          }
          session.messages.push(toolResultMsg)
        }

        turn.step++
      }

      if (turn.step >= turn.maxSteps) {
        this.events.emit({ type: 'status', agentId: agent.id, message: '达到最大回合数限制' })
      }

      if (turnError) {
        this.events.emit({ type: 'error', agentId: agent.id, error: turnError })
      }

      this.events.emit({ type: 'turn_complete', agentId: agent.id, status: turnError ? 'error' : 'success' })
      return { messages: session.messages, usage: turn.usage }

    } finally {
      this.abortController = null
    }
  }

  /**
   * 执行单个工具调用
   */
  private async executeTool(
    toolCall: { id: string; name: string; input: any },
    agent: AgentConfig,
    projectPath: string,
    workspacePath?: string
  ): Promise<any> {
    const toolContext = this.createToolContext(agent, projectPath, workspacePath)
    const baseRegistry = createToolRegistry(toolContext)
    const computerRegistry = createComputerToolRegistry(toolContext)
    const registry = mergeToolRegistries(baseRegistry, computerRegistry)
    const toolSpec = registry.get(toolCall.name)

    // 调试日志：打印 registry 内容和 toolCall.name
    console.log(`[executeTool] toolCall.name=${toolCall.name}, registry keys=${Array.from(registry.keys()).join(',')}, toolSpec=${!!toolSpec}`)

    if (!toolSpec) {
      const error = `未知工具: ${toolCall.name}`
      console.error(`[executeTool] 错误: ${error}`)
      this.events.emit({ type: 'tool_call_complete', agentId: agent.id, toolId: toolCall.id, result: null, error })
      return { error }
    }

    // 检查是否需要审批（根据用户设置的权限策略）
    const permissions = useStore.getState().settings.permissions
    const toolToPermission: Record<string, keyof PermissionSettings> = {
      write_file: 'writeFile',
      read_file: 'readFile',
      list_files: 'readFile',
      execute_shell: 'executeCode',
      execute_code: 'executeCode',
      install_dependency: 'installDependency',
      browser_navigate: 'networkAccess',
      browser_click: 'networkAccess',
      browser_fill: 'networkAccess',
      browser_evaluate: 'networkAccess',
      browser_screenshot: 'networkAccess',
      browser_snapshot: 'networkAccess',
      computer: 'dangerousOperation'
    }
    const permissionKey = toolToPermission[toolCall.name]
    const permissionValue = permissionKey ? permissions[permissionKey] : 'deny'

    console.log(`[executeTool] 权限检查: name=${toolCall.name}, key=${permissionKey}, value=${permissionValue}`)

    // 权限为 'allow' → 直接执行（跳过审批）
    // 权限为 'ask' → 需要弹窗询问
    // 权限为 'deny' → 拒绝执行
    if (permissionValue === 'deny') {
      const error = `工具 ${toolCall.name} 被权限设置禁止`
      console.error(`[executeTool] ${error}`)
      this.events.emit({ type: 'tool_call_complete', agentId: agent.id, toolId: toolCall.id, result: null, error })
      return { error }
    }

    // P3-8: 危险操作白名单——即使 autoApprove 为 true，真正高风险工具仍保留审批
    // write_file 是核心功能，不在 autoApprove 模式下被阻塞
    const HIGH_RISK_TOOLS = ['execute_shell', 'execute_code', 'computer']
    const isHighRisk = HIGH_RISK_TOOLS.includes(toolCall.name)
    const requiresApproval = permissionValue === 'ask' || (this.config.autoApprove && isHighRisk)

    if (requiresApproval && toolSpec.capabilities.requiresApproval) {
      console.log(`[executeTool] 请求用户审批: ${toolCall.name}`)
      const approved = await this.requestApproval(agent.id, toolCall.name, toolSpec.approvalDescription || `执行工具: ${toolCall.name}`)
      if (!approved) {
        const error = '用户拒绝了工具执行'
        console.error(`[executeTool] ${error}`)
        this.events.emit({ type: 'tool_call_complete', agentId: agent.id, toolId: toolCall.id, result: null, error })
        return { error }
      }
    }

    // 如果 permissionValue === 'allow' 且不需要审批，直接执行（不弹窗）

    try {
      console.log(`[executeTool] 开始执行: ${toolCall.name}, input=${JSON.stringify(toolCall.input)}`)
      this.events.emit({ type: 'status', agentId: agent.id, message: `执行工具: ${toolCall.name}...` })
      const result = await toolSpec.execute(toolCall.input, toolContext)
      console.log(`[executeTool] 执行成功: ${toolCall.name}, result=${JSON.stringify(result)}`)
      this.events.emit({ type: 'tool_call_complete', agentId: agent.id, toolId: toolCall.id, result })
      return result
    } catch (err: any) {
      const error = err.message || '工具执行失败'
      console.error(`[executeTool] 执行错误: ${toolCall.name}, error=${error}, stack=${err.stack}`)
      this.events.emit({ type: 'tool_call_complete', agentId: agent.id, toolId: toolCall.id, result: null, error })
      return { error }
    }
  }

  /**
   * 创建 Tool 执行上下文
   */
  private createToolContext(agent: AgentConfig, projectPath: string, workspacePath?: string): import('./tools').ToolContext {
    return {
      projectPath,
      workspacePath: workspacePath || projectPath,  // 如果没有工作空间，回退到项目路径
      agentId: agent.id,
      requestApproval: async (toolName, description) => {
        return this.requestApproval(agent.id, toolName, description)
      },
      readFile: async (relativePath) => {
        return window.electronAPI.readFile(workspacePath || projectPath, relativePath)
      },
      writeFile: async (relativePath, content) => {
        return window.electronAPI.writeFile(workspacePath || projectPath, relativePath, content)
      },
      listFiles: async (relativePath) => {
        return window.electronAPI.listFiles(workspacePath || projectPath, relativePath)
      },
      executeCode: async (command, cwd) => {
        return window.electronAPI.executeCode(projectPath, command, cwd)
      },
      log: (message, type = 'info') => {
        useStore.getState().addLog({
          id: `log-${Date.now()}`,
          agentId: agent.id,
          type,
          message,
          timestamp: new Date().toISOString()
        })
      }
    }
  }

  /**
   * 请求用户审批
   */
  private requestApproval(agentId: string, toolName: string, description: string): Promise<boolean> {
    return new Promise((resolve) => {
      this.events.emit({
        type: 'approval_request',
        agentId,
        toolName,
        description,
        resolve
      })
    })
  }

  /**
   * 检查是否暂停
   */
  private async checkPaused(): Promise<void> {
    if (this.paused && this.pausePromise) {
      await this.pausePromise
    }
  }

  pause(): void {
    this.paused = true
    if (!this.pausePromise) {
      this.pausePromise = new Promise((resolve) => {
        this.pauseResolve = resolve
      })
    }
    this.events.emit({ type: 'engine_paused' })
  }

  resume(): void {
    this.paused = false
    if (this.pauseResolve) {
      this.pauseResolve()
      this.pausePromise = null
      this.pauseResolve = null
    }
    this.events.emit({ type: 'engine_resumed' })
  }

  cancel(): void {
    this.clearContentFlushTimer()
    this.currentStreamClient?.cancel()
    this.currentStreamClient = null
    this.abortController?.abort()
    this.resume() // 确保如果暂停中也能取消
    this.events.emit({ type: 'engine_stopped' })
  }

  isRunning(): boolean {
    return this.abortController !== null && !this.abortController.signal.aborted
  }

  isPaused(): boolean {
    return this.paused
  }
}

function estimateTokens(text: string): number {
  let tokens = 0
  for (const char of text) {
    tokens += char.charCodeAt(0) > 127 ? 1.5 : 0.75
  }
  return Math.ceil(tokens)
}
