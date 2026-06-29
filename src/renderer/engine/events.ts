import type { EngineEvent, ToolDefinition } from '@loop-types'

/**
 * CodeWhale 风格的事件系统
 * 引擎通过 EventEmitter 与 UI 通信，实现非阻塞的实时更新
 */
export class EngineEventEmitter {
  private listeners: Map<EngineEvent['type'], Set<(event: EngineEvent) => void>> = new Map()

  on<T extends EngineEvent['type']>(type: T, handler: (event: Extract<EngineEvent, { type: T }>) => void): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set())
    }
    this.listeners.get(type)!.add(handler as any)
    return () => this.listeners.get(type)?.delete(handler as any)
  }

  emit(event: EngineEvent): void {
    const handlers = this.listeners.get(event.type)
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(event as any)
        } catch (err) {
          console.error('Engine event handler error:', err)
        }
      }
    }
  }

  offAll(type?: EngineEvent['type']): void {
    if (type) {
      this.listeners.delete(type)
    } else {
      this.listeners.clear()
    }
  }
}
