import { useState, useCallback } from 'react'
import { useStore } from '../store'
import type { AgentMessage } from '@loop-types'

export function useAIChat(agentId: string) {
  const { settings, addMessage } = useStore()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sendMessage = useCallback(async (content: string, history: { role: string; content: string }[] = []) => {
    setIsLoading(true)
    setError(null)

    try {
      const agent = useStore.getState().agents.find(a => a.id === agentId)
      if (!agent) throw new Error('Agent not found')

      const providerId = agent.apiKeyId || settings.defaultProvider
      if (!providerId) throw new Error('未配置 API Key')

      const messages = [
        { role: 'system', content: agent.systemPrompt },
        ...history,
        { role: 'user', content }
      ]

      const response = await window.electronAPI.chatWithAI(providerId, messages)

      const assistantMessage: AgentMessage = {
        id: `msg-${Date.now()}`,
        agentId,
        role: 'assistant',
        content: response.content,
        timestamp: new Date().toISOString(),
        tokenCount: response.tokenCount
      }

      addMessage(assistantMessage)
      return assistantMessage
    } catch (err: any) {
      setError(err.message || '请求失败')
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [agentId, settings.defaultProvider, addMessage])

  return { sendMessage, isLoading, error }
}
