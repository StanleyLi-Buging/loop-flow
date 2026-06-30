import React, { useState, useRef, useEffect } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { AgentMessage, AgentConfig, FlowEdge } from '@loop-types'

interface AIDesignAssistantProps {
  onClose: () => void
  onApplyDesign: (agents: AgentConfig[], edges: FlowEdge[], acceptanceCriteria?: string) => void
}

const AIDesignAssistant: React.FC<AIDesignAssistantProps> = ({ onClose, onApplyDesign }) => {
  const { settings, setDesignConversation } = useStore()
  const { t } = useI18n()
  const [messages, setMessages] = useState<AgentMessage[]>(() => {
    const lang = settings.language || 'zh-CN'
    const welcomeContent = lang === 'en-US'
      ? 'Hello! I am the AI Team Design Assistant. I will help you design the best Agent team architecture for your task.\n\nPlease tell me:\n1. What task do you want to complete? (e.g., build a website, develop a tool, write a paper)\n2. What are the acceptance criteria for this task?'
      : '你好！我是 AI 团队设计助手。我来帮你设计最适合完成你任务的 Agent 团队架构。\n\n请告诉我：\n1. 你想完成什么任务？（例如：写一个网页、开发一个工具、写一篇论文）\n2. 这个任务需要什么样的验收标准？'
    return [{
      id: 'welcome',
      agentId: 'design-assistant',
      role: 'assistant',
      content: welcomeContent,
      timestamp: new Date().toISOString()
    }]
  })
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [designReady, setDesignReady] = useState(false)
  const [proposedAgents, setProposedAgents] = useState<AgentConfig[]>([])
  const [proposedEdges, setProposedEdges] = useState<FlowEdge[]>([])
  const [proposedAcceptanceCriteria, setProposedAcceptanceCriteria] = useState<string>('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }
  
  useEffect(() => {
    scrollToBottom()
  }, [messages])
  
  const handleSend = async () => {
    if (!inputValue.trim()) return
    
    const content = inputValue.trim()
    setInputValue('')
    
    const userMessage: AgentMessage = {
      id: `msg-${Date.now()}`,
      agentId: 'design-assistant',
      role: 'user',
      content,
      timestamp: new Date().toISOString()
    }
    setMessages(prev => [...prev, userMessage])
    
    const providerId = settings.defaultProvider || (settings.providers?.[0]?.id)
    if (!providerId) {
      setMessages(prev => [...prev, {
        id: `msg-${Date.now()}-err`,
        agentId: 'design-assistant',
        role: 'assistant',
        content: t('aiDesign.errorNoApiKey'),
        timestamp: new Date().toISOString()
      }])
      return
    }
    
    setIsLoading(true)
    
    try {
      const lang = settings.language || 'zh-CN'
      const systemPrompt = `你是 LoopFlow 软件的 AI 团队设计助手。你的任务是根据用户的需求，设计一个多 Agent 协作的团队架构。

设计原则：
1. 角色数量由任务复杂度决定，简单任务3-5人，中等任务5-7人，复杂任务可设计7-10人
2. 必须包含：总监（负责对接用户、协调）、工作员（执行具体任务）、审核员（验收质量 + 冲突检查）
3. 审核员的职责非常重要：除了常规验收外，还必须检查所有功能之间是否有冲突或重复（例如同一个功能在不同位置出现多次、UI 按钮重复、交互逻辑矛盾等）
4. 可以根据任务复杂度添加辅助角色（如：研究员、设计师、测试员等）
5. 每个角色要有明确的职责和系统提示词
6. 输出格式必须是可解析的 JSON

当用户描述完需求后，请输出以下 JSON 格式：
{
  "agents": [
    {
      "id": "角色唯一标识（如 director-1, worker-1, reviewer-1, custom-1 等）",
      "name": "角色名",
      "role": "director|worker|reviewer|custom",
      "description": "简短描述",
      "systemPrompt": "详细的系统提示词，如果是审核员必须包含冲突检查职责"
    }
  ],
  "edges": [
    { "source": "source-agent-id", "target": "target-agent-id" }
  ],
  "acceptanceCriteria": [
    "验收标准1",
    "验收标准2"
  ]
}

注意：
- 每个 agent 的 id 必须是唯一的，不要重复
- director、worker、reviewer 的 id 建议分别用 director-1、worker-1、reviewer-1
- 其他辅助角色用 custom-1、custom-2 等编号
- 边是有向的，表示信息流向
- 如果用户的需求还不够清晰，继续提问，不要输出 JSON

${lang === 'en-US' ? '\\n## Language\\nPlease answer in English. All role names, descriptions, and system prompts must be in English.' : '\\n## 语言\\n请用中文回答。所有角色名、描述和系统提示词都必须使用中文。'}`

      const history = messages.map(m => ({ role: m.role, content: m.content }))
      
      const response = await window.electronAPI.chatWithAI(providerId, [
        { role: 'system', content: systemPrompt },
        ...history,
        { role: 'user', content }
      ])
      
      const assistantMsg: AgentMessage = {
        id: `msg-${Date.now()}-ai`,
        agentId: 'design-assistant',
        role: 'assistant',
        content: response.content,
        timestamp: new Date().toISOString(),
        tokenCount: response.tokenCount
      }
      setMessages(prev => [...prev, assistantMsg])
      
      // 尝试解析 JSON 设计
      try {
        const jsonMatch = response.content.match(/```json\n?([\s\S]*?)\n?```/) || 
                         response.content.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const jsonStr = jsonMatch[1] || jsonMatch[0]
          const design = JSON.parse(jsonStr)
          
          if (design.agents && design.edges) {
            const { settings } = useStore.getState()
            const providers = settings.providers || []
            const defaultProvider = settings.defaultProvider
            // 智能分配 Provider
            const selectProvider = (role: string) => {
              if (providers.length === 0) return null
              if (providers.length === 1) return providers[0].id
              // Director 优先用最强模型（非 kimi-code）
              if (role === 'director') {
                const strong = providers.find(p => p.provider !== 'kimi-code')
                if (strong) return strong.id
              }
              // Worker 优先用编程模型（kimi-code）
              if (role === 'worker') {
                const coding = providers.find(p => p.provider === 'kimi-code')
                if (coding) return coding.id
              }
              // Reviewer 用分析型模型
              if (role === 'reviewer') {
                const strong = providers.find(p => p.provider !== 'kimi-code')
                if (strong) return strong.id
              }
              return defaultProvider || providers[0].id
            }
            
            const agents: AgentConfig[] = design.agents.map((a: any, i: number) => ({
              // 使用 AI 返回的 id，如果没有则按 role 生成回退
              id: a.id || (
                a.role === 'director' ? 'director-1' : 
                a.role === 'worker' ? 'worker-1' : 
                a.role === 'reviewer' ? 'reviewer-1' : 
                `custom-${i + 1}`
              ),
              name: a.name,
              role: a.role,
              description: a.description || '',
              systemPrompt: a.systemPrompt || '',
              apiKeyId: selectProvider(a.role),
              position: { 
                x: 250 + (i % 3 - 1) * 200, 
                y: 50 + Math.floor(i / 3) * 200 
              }
            }))
            
            const edges: FlowEdge[] = design.edges.map((e: any, i: number) => ({
              id: `e-${i + 1}`,
              source: e.source,
              target: e.target,
              animated: false
            }))
            
            setProposedAgents(agents)
            setProposedEdges(edges)
            setProposedAcceptanceCriteria(
              typeof design.acceptanceCriteria === 'string'
                ? design.acceptanceCriteria
                : Array.isArray(design.acceptanceCriteria)
                  ? design.acceptanceCriteria.join('\n')
                  : ''
            )
            setDesignReady(true)
          }
        }
      } catch (e) {
        // JSON 解析失败，说明 AI 还在提问，继续对话即可
      }
    } catch (err: any) {
      setMessages(prev => [...prev, {
        id: `msg-${Date.now()}-err`,
        agentId: 'design-assistant',
        role: 'assistant',
        content: `请求失败：${err.message || '未知错误'}`,
        timestamp: new Date().toISOString()
      }])
    } finally {
      setIsLoading(false)
    }
  }
  
  const handleApply = () => {
    // 保存完整的设计对话，供 Loop 执行时参考
    setDesignConversation([...messages])
    onApplyDesign(proposedAgents, proposedEdges, proposedAcceptanceCriteria || undefined)
    onClose()
  }
  
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-loop-panel rounded-xl shadow-xl w-full max-w-2xl h-[80vh] flex flex-col">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-loop-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
            </svg>
            <h2 className="text-lg font-semibold text-loop-text">{t('aiDesign.title')}</h2>
          </div>
          <button onClick={onClose} className="text-loop-text-secondary hover:text-loop-text">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        {/* 消息区 */}
        <div className="flex-1 overflow-y-auto loop-scrollbar p-4 space-y-4">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[90%] rounded-lg px-3 py-2 text-sm ${
                msg.role === 'user' 
                  ? 'bg-loop-primary text-white' 
                  : 'bg-loop-bg text-loop-text'
              }`}>
                <p className="whitespace-pre-wrap">{msg.content}</p>
              </div>
            </div>
          ))}
          
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-loop-bg rounded-lg px-3 py-2 text-sm flex items-center gap-2">
                <svg className="w-4 h-4 animate-spin text-loop-text-secondary" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                <span className="text-loop-text-secondary">{t('aiDesign.loading')}</span>
              </div>
            </div>
          )}
          
          {designReady && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-center">
              <p className="text-green-700 text-sm font-medium mb-2">{t('aiDesign.complete')}</p>
              <p className="text-green-600 text-xs mb-3">{t('aiDesign.agentCount').replace('{count}', String(proposedAgents.length))}</p>
              <button
                onClick={handleApply}
                className="px-4 py-2 bg-green-500 text-white rounded-lg text-sm font-medium hover:bg-green-600 transition-colors"
              >
                {t('aiDesign.apply')}
              </button>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
        
        {/* 输入区 */}
        <div className="p-4 border-t">
          <div className="flex gap-2">
            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder={t('aiDesign.placeholder')}
              className="flex-1 px-3 py-2 border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-loop-primary min-h-[40px] max-h-[120px]"
              rows={2}
              disabled={isLoading}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
            />
            <button
              onClick={handleSend}
              disabled={isLoading || !inputValue.trim()}
              className="px-4 py-2 bg-loop-primary text-white rounded-lg text-sm font-medium hover:bg-loop-primary-hover transition-colors disabled:opacity-50"
            >
              {t('aiDesign.send')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default AIDesignAssistant
