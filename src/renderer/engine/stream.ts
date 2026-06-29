import type { StreamChunk } from '@loop-types'

/**
 * CodeWhale 风格的 SSE 流式客户端
 * 通过 Electron IPC 接收实时流式事件
 */
export interface StreamCallbacks {
  onContent?: (content: string) => void
  onThinking?: (thinking: string) => void
  onToolCall?: (toolId: string, toolName: string, input: string) => void
  onToolInput?: (toolId: string, partialInput: string) => void
  onUsage?: (inputTokens: number, outputTokens: number) => void
  onDone?: () => void
  onError?: (error: string) => void
}

export class StreamClient {
  private requestId: string
  private callbacks: StreamCallbacks
  private toolInputBuffers: Map<string, string> = new Map()
  private cleanupFn: (() => void) | null = null
  private timeoutId: ReturnType<typeof setTimeout> | null = null
  private done = false

  constructor(requestId: string, callbacks: StreamCallbacks) {
    this.requestId = requestId
    this.callbacks = callbacks
  }

  async start(
    providerId: string,
    messages: { role: string; content: string }[],
    tools?: any[],
    temperature?: number,
    maxTokens?: number
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      this.done = false
      let hasReceivedContent = false

      const localCleanup = () => {
        if (this.timeoutId) {
          clearTimeout(this.timeoutId)
          this.timeoutId = null
        }
      }

      const handler = (chunk: StreamChunk) => {
        if (this.done) return

        switch (chunk.type) {
          case 'content':
            // 注意：不要跳过空白内容，AI 可能有意发送空格或换行
            if (chunk.content !== undefined && chunk.content !== null) {
              hasReceivedContent = true
              console.log(`[Stream] 收到内容: "${chunk.content.slice(0, 50)}${chunk.content.length > 50 ? '...' : ''}"`)
              this.callbacks.onContent?.(chunk.content)
            }
            break
          case 'thinking':
            this.callbacks.onThinking?.(chunk.thinking || '')
            break
          case 'tool_call':
            if (chunk.toolId && chunk.toolName) {
              this.toolInputBuffers.set(chunk.toolId, '')
              this.callbacks.onToolCall?.(chunk.toolId, chunk.toolName, '')
            }
            break
          case 'tool_input':
            if (chunk.toolId && chunk.toolInput) {
              const current = this.toolInputBuffers.get(chunk.toolId) || ''
              const updated = current + chunk.toolInput
              this.toolInputBuffers.set(chunk.toolId, updated)
              this.callbacks.onToolInput?.(chunk.toolId, chunk.toolInput)
            }
            break
          case 'usage':
            if (chunk.usage) {
              this.callbacks.onUsage?.(chunk.usage.inputTokens, chunk.usage.outputTokens)
            }
            break
          case 'done':
            this.done = true
            localCleanup()
            this.callbacks.onDone?.()
            resolve()
            break
          case 'error':
            this.done = true
            localCleanup()
            this.callbacks.onError?.(chunk.error || '未知错误')
            // 无论之前是否收到内容，只要有错误就 reject，确保错误被传播
            reject(new Error(chunk.error || '流式请求失败'))
            break
        }
      }

      // 设置 IPC 监听器
      window.electronAPI.onStreamChunk(this.requestId, handler)
      this.cleanupFn = () => window.electronAPI.offStreamChunk(this.requestId)

      // 发送流式请求
      console.log(`[Stream] 开始请求: requestId=${this.requestId}, providerId=${providerId}, messages=${messages.length}条`)
      window.electronAPI.streamChat(
        this.requestId,
        providerId,
        messages,
        tools,
        temperature,
        maxTokens
      )

      // 超时保护（2分钟）
      this.timeoutId = setTimeout(() => {
        if (!this.done) {
          console.error(`[Stream] 请求超时: requestId=${this.requestId}`)
          this.done = true
          localCleanup()
          this.callbacks.onError?.('请求超时（2分钟未收到响应）')
          reject(new Error('流式请求超时'))
        }
      }, 120000)
    })
  }

  getToolInput(toolId: string): string | undefined {
    return this.toolInputBuffers.get(toolId)
  }

  cancel(): void {
    console.log(`[Stream] 取消请求: requestId=${this.requestId}`)
    window.electronAPI.cancelStreamChat(this.requestId)
    this.dispose()
  }

  dispose(): void {
    // 清除超时定时器，避免 cancel 后 5 分钟仍触发超时回调
    if (this.timeoutId) {
      clearTimeout(this.timeoutId)
      this.timeoutId = null
    }
    this.done = true
    this.cleanupFn?.()
    this.toolInputBuffers.clear()
  }
}
