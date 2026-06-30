import type { AgentMessage } from '@loop-types'

/**
 * CodeWhale 风格的上下文管理
 * - 消息历史维护
 * - Token 估算和自动压缩
 * - 上下文恢复
 */
export interface ContextSession {
  messages: AgentMessage[]
  systemPrompt: string
  maxTokens: number
  tokenBudget: number
}

// 粗略 Token 估算（中文字符按 1.5 个 token 估算，英文按 0.75）
export function estimateTokens(text: string): number {
  let tokens = 0
  for (const char of text) {
    if (char.charCodeAt(0) > 127) {
      tokens += 1.5
    } else {
      tokens += 0.75
    }
  }
  return Math.ceil(tokens)
}

export function estimateMessageTokens(msg: AgentMessage): number {
  return estimateTokens(msg.content) + 4 // 角色开销
}

export function estimateSessionTokens(session: ContextSession): number {
  let total = estimateTokens(session.systemPrompt) + 10 // system 开销
  for (const msg of session.messages) {
    total += estimateMessageTokens(msg)
  }
  return total
}

export function shouldCompact(session: ContextSession): boolean {
  return estimateSessionTokens(session) > session.tokenBudget * 0.8
}

/**
 * 自动压缩上下文：保留最近 N 条消息，压缩旧消息为摘要
 * 参考 CodeWhale 的 compaction 策略
 */
export function compactContext(
  session: ContextSession,
  keepRecent: number = 10
): { messages: AgentMessage[]; summary: string } {
  const messages = [...session.messages]
  if (messages.length <= keepRecent) {
    return { messages, summary: '' }
  }

  const recent = messages.slice(-keepRecent)
  const old = messages.slice(0, -keepRecent)

  // 保留旧消息中的工具结果（tool 角色），确保 orchestrator 能检测到工具调用
  const toolMessages = old.filter(m => m.role === 'tool')

  // 生成摘要：保留用户指令和关键结果
  const summaryLines: string[] = []
  summaryLines.push('[上下文摘要：以下是最早期的对话记录]')
  for (const msg of old) {
    if (msg.role === 'tool') continue // 工具结果在 toolMessages 中保留
    const prefix = msg.role === 'user' ? 'User' : msg.role === 'assistant' ? 'Assistant' : 'System'
    const preview = msg.content.slice(0, 200).replace(/\n/g, ' ')
    summaryLines.push(`${prefix}: ${preview}...`)
  }

  return { messages: [...toolMessages, ...recent], summary: summaryLines.join('\n') }
}

/**
 * 构建发送给 API 的消息数组，包含 system prompt 和摘要
 */
export function buildApiMessages(session: ContextSession): any[] {
  const apiMessages: any[] = []

  if (session.systemPrompt) {
    // 在系统提示后追加工具使用指南，确保 AI 知道何时使用工具
    const toolGuide = `

【工具使用指南】当你需要执行以下操作时，必须调用对应的工具，不要在回复中直接输出代码或文件内容：
- 创建或修改文件 → 使用 write_file 工具（参数：path【必填】为相对路径如 "src/index.html"，content【必填】为文件完整内容）
- 读取文件内容 → 使用 read_file 工具（参数：path【必填】为相对路径）
- 列出文件目录 → 使用 list_files 工具（参数：path【必填】为相对路径，可选）
- 执行命令 → 使用 execute_shell 工具（参数：command【必填】为命令字符串）
- 执行代码 → 使用 execute_code 工具（参数：language【必填】和 code【必填】）
- 搜索网页 → 使用 browser_navigate 等浏览器工具

重要：
1. 如果任务涉及创建文件，你必须调用 write_file 工具，而不是在回复中直接输出代码。
2. 调用 write_file 时必须同时提供 path 和 content 两个参数，缺一不可。
3. path 必须是相对路径（如 "src/index.html"），不能是绝对路径。
4. 如果 path 中的目录不存在，write_file 会自动创建，无需先用 list_files 检查或手动创建目录。`
    apiMessages.push({ role: 'system', content: session.systemPrompt + toolGuide })
  }

  for (const msg of session.messages) {
    // 过滤 content 为空的 assistant 占位消息（避免 API 报错）
    if (msg.role === 'assistant' && !msg.content && !msg.toolCalls?.length) continue
    
    if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      // Assistant 消息包含工具调用（OpenAI 格式）
      apiMessages.push({
        role: 'assistant',
        content: msg.content,
        tool_calls: msg.toolCalls.map(tc => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: typeof tc.input === 'string' ? tc.input : JSON.stringify(tc.input)
          }
        }))
      })
    } else if (msg.role === 'tool' && msg.toolCallId) {
      // OpenAI 格式：tool 结果需要 tool_call_id
      apiMessages.push({
        role: 'tool',
        tool_call_id: msg.toolCallId,
        content: msg.content
      })
    } else if (msg.imageData) {
      // 支持多模态：文本 + 图像
      apiMessages.push({
        role: msg.role,
        content: [
          { type: 'text', text: msg.content },
          { type: 'image_url', image_url: { url: `data:image/png;base64,${msg.imageData}` } }
        ]
      })
    } else {
      apiMessages.push({ role: msg.role, content: msg.content })
    }
  }

  return apiMessages
}
