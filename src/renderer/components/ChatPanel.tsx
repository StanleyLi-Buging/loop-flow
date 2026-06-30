import React, { useState, useRef, useEffect, useCallback } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { AgentMessage } from '@loop-types'

const ChatPanel: React.FC = () => {
  const { t } = useI18n()
  const { selectedAgent, agents, messages, settings, toggleRightPanel, activeAgentIds, pendingApproval, setPendingApproval } = useStore()
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [expandedMessages, setExpandedMessages] = useState<Set<string>>(new Set())
  const messagesEndRef = useRef<HTMLDivElement>(null)
  
  const agent = agents.find(a => a.id === selectedAgent)
  // 显示所有消息，不只是当前 Agent 的
  const allMessages = messages
  const isAgentActive = agent ? activeAgentIds.includes(agent.id) : false
  
  // 获取消息的发送者名称
  const getSenderName = (msg: AgentMessage) => {
    if (msg.agentId === 'orchestrator') return t('chat.system')
    const sender = agents.find(a => a.id === msg.agentId)
    return sender ? sender.name : t('chat.unknown')
  }
  
  const isCurrentAgentMessage = (msg: AgentMessage) => {
    return msg.agentId === selectedAgent
  }
  
  // 判断是否为系统消息（总监计划、总监回答、团队讨论记录等）
  // 注意：现在只有非当前选中的系统消息才标记为系统样式
  const isSystemMessage = (msg: AgentMessage) => {
    return msg.agentId === 'orchestrator' || 
           msg.content.startsWith('【第') ||
           msg.content.startsWith('【最终计划】') ||
           msg.content.startsWith('【团队讨论记录】') ||
           msg.content.startsWith('【总监回答】')
  }
  
  const [clarifyInput, setClarifyInput] = useState('')
  const [isContentExpanded, setIsContentExpanded] = useState(false)

  const handleApprove = useCallback(() => {
    if (pendingApproval) {
      pendingApproval.resolve(true)
      setPendingApproval(null)
      setIsContentExpanded(false)
    }
  }, [pendingApproval, setPendingApproval])
  
  const handleReject = useCallback(() => {
    if (pendingApproval) {
      pendingApproval.resolve(false)
      setPendingApproval(null)
      setIsContentExpanded(false)
    }
  }, [pendingApproval, setPendingApproval])

  const handleSubmitClarification = useCallback(() => {
    if (pendingApproval) {
      pendingApproval.resolve(clarifyInput)
      setClarifyInput('')
      setPendingApproval(null)
      setIsContentExpanded(false)
    }
  }, [pendingApproval, clarifyInput, setPendingApproval])

  const handleCancelClarification = useCallback(() => {
    if (pendingApproval) {
      pendingApproval.resolve('')
      setClarifyInput('')
      setPendingApproval(null)
      setIsContentExpanded(false)
    }
  }, [pendingApproval, setPendingApproval])
  
  const toggleExpand = (msgId: string) => {
    setExpandedMessages(prev => {
      const next = new Set(prev)
      if (next.has(msgId)) {
        next.delete(msgId)
      } else {
        next.add(msgId)
      }
      return next
    })
  }
  
  const isExpandable = (content: string) => {
    return content.startsWith('【讨论发言】') || 
           content.startsWith('【总监回答】') || 
           content.startsWith('【验收') ||
           content.startsWith('【第') ||
           content.startsWith('【最终计划】') ||
           content.startsWith('【团队讨论记录】') ||
           content.startsWith('【团队快速确认】')
  }
  
  const getPreviewText = (content: string) => {
    // 提取标题行
    const lines = content.split('\n')
    return lines[0] || content.slice(0, 80)
  }
  
  const scrollToBottom = () => {
    const container = chatContainerRef.current
    if (!container) return
    // 直接设置 scrollTop，避免 smooth 动画和用户手动滚动冲突
    container.scrollTop = container.scrollHeight
  }
  
  // 跟踪用户是否手动向上滚动（使用 ref 避免重渲染）
  const userScrolledUpRef = useRef(false)
  const programmaticScrollRef = useRef(false)
  const chatContainerRef = useRef<HTMLDivElement>(null)
  
  const handleScroll = useCallback(() => {
    const container = chatContainerRef.current
    if (!container) return
    // 如果是程序自动滚动触发的事件，忽略
    if (programmaticScrollRef.current) {
      programmaticScrollRef.current = false
      return
    }
    const isAtBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 50
    userScrolledUpRef.current = !isAtBottom
  }, [])
  
  useEffect(() => {
    // 只有用户没有手动向上滚动时，才自动滚动到底部
    if (!userScrolledUpRef.current) {
      programmaticScrollRef.current = true
      scrollToBottom()
    }
  }, [allMessages])
  
  const handleSend = useCallback(async () => {
    if (!inputValue.trim() || !agent) return
    
    const content = inputValue.trim()
    setInputValue('')
    
    // 1. 先添加用户消息到本地
    const userMessage: AgentMessage = {
      id: `msg-${Date.now()}`,
      agentId: agent.id,
      role: 'user',
      content,
      timestamp: new Date().toISOString()
    }
    useStore.getState().addMessage(userMessage)
    
    // 2. 获取 provider（Agent 指定 > 默认 > 第一个可用）
    const providerId = agent.apiKeyId || settings.defaultProvider || (settings.providers?.[0]?.id)
    if (!providerId) {
      useStore.getState().addMessage({
        id: `msg-${Date.now()}-err`,
        agentId: agent.id,
        role: 'assistant',
        content: '错误：未配置 API Key。请先前往「设置」→「API Key 管理」添加一个 API Key。',
        timestamp: new Date().toISOString()
      })
      return
    }
    
    setIsLoading(true)
    
    try {
      // 3. 构建对话历史，过滤掉 content 为空的 assistant 消息（避免 API 报错）
      const history = allMessages
        .filter(msg => msg.agentId === agent.id || msg.agentId === 'user')
        .map(m => ({
          role: m.role,
          content: m.content
        }))
        .filter(m => !(m.role === 'assistant' && (!m.content || m.content.trim() === '')))
      
      // 4. 调用 AI
      const response = await window.electronAPI.chatWithAI(providerId, [
        { role: 'system', content: agent.systemPrompt },
        ...history,
        { role: 'user', content }
      ])
      
      // 5. 添加 AI 回复
      const assistantMessage: AgentMessage = {
        id: `msg-${Date.now()}-ai`,
        agentId: agent.id,
        role: 'assistant',
        content: response.content,
        timestamp: new Date().toISOString(),
        tokenCount: response.tokenCount
      }
      useStore.getState().addMessage(assistantMessage)
    } catch (err: any) {
      useStore.getState().addMessage({
        id: `msg-${Date.now()}-err`,
        agentId: agent.id,
        role: 'assistant',
        content: `请求失败：${err.message || '未知错误'}`,
        timestamp: new Date().toISOString()
      })
    } finally {
      setIsLoading(false)
    }
  }, [inputValue, agent, allMessages, settings.defaultProvider])
  
  if (!agent) return null
  
  const isDirector = agent.role === 'director'
  
  return (
    <div className="chat-panel w-[400px] h-full flex flex-col absolute right-0 top-0 shadow-lg z-10">
      {/* 面板头部 */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-loop-panel">
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${
            agent.role === 'director' ? 'bg-blue-500' :
            agent.role === 'worker' ? 'bg-green-500' :
            agent.role === 'reviewer' ? 'bg-yellow-500' : 'bg-loop-bg0'
          }`} />
          <div>
            <h3 className="font-medium text-sm text-loop-text">{agent.name}</h3>
            <p className="text-xs text-loop-text-secondary">{agent.role === 'director' ? t('agent.director') : agent.role === 'worker' ? t('agent.worker') : agent.role === 'reviewer' ? t('agent.reviewer') : t('agent.custom')}</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button 
            onClick={() => toggleRightPanel()}
            className="p-1.5 hover:bg-loop-hover-bg rounded-lg text-loop-text-secondary"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
      
      {/* 角色信息 */}
      <div className="px-4 py-2 bg-loop-bg border-b text-xs text-loop-text-secondary">
        <p>{agent.description || t('agent.noDesc')}</p>
      </div>
      
      {/* 审批/澄清面板（当有待处理时显示） */}
      {pendingApproval && (
        <div className="border-b bg-blue-50 flex flex-col max-h-[40%] relative z-50 overflow-hidden">
          {/* 标题栏 */}
          <div className="flex-shrink-0 flex items-center justify-between px-4 py-2.5 border-b border-blue-200">
            <div className="flex items-center gap-2">
              {pendingApproval.type === 'clarification' ? (
                <svg className="w-4 h-4 text-amber-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 2.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zM12 16.5h.008v.008H12v-.008z" />
                </svg>
              ) : (
                <svg className="w-4 h-4 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              )}
              <span className="text-sm font-medium text-blue-800">{pendingApproval.title}</span>
            </div>
            <button
              onClick={pendingApproval.type === 'clarification' ? handleCancelClarification : handleReject}
              className="p-1 hover:bg-blue-100 rounded-lg text-blue-600"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          
          {/* 内容区域 */}
          <div className="flex-1 overflow-y-auto p-4 text-sm text-loop-text min-h-0">
            <p className="whitespace-pre-wrap">{pendingApproval.content}</p>
            {pendingApproval.fullContent && !isContentExpanded && (
              <button
                onClick={() => setIsContentExpanded(true)}
                className="mt-2 text-xs text-blue-600 hover:text-blue-800 underline"
              >
                {t('approval.expand') || '展开查看完整内容'}
              </button>
            )}
            {pendingApproval.fullContent && isContentExpanded && (
              <>
                <hr className="my-2 border-blue-200" />
                <p className="whitespace-pre-wrap text-loop-text-secondary">{pendingApproval.fullContent}</p>
                <button
                  onClick={() => setIsContentExpanded(false)}
                  className="mt-2 text-xs text-blue-600 hover:text-blue-800 underline"
                >
                  {t('approval.collapse') || '收起'}
                </button>
              </>
            )}
          </div>
          
          {/* 问题和操作区 */}
          <div className="flex-shrink-0 px-4 py-3 border-t border-blue-200 bg-blue-50">
            <p className="text-sm font-medium text-blue-800 mb-3">{pendingApproval.question}</p>
            {pendingApproval.type === 'clarification' ? (
              <div className="space-y-3">
                <textarea
                  value={clarifyInput}
                  onChange={(e) => setClarifyInput(e.target.value)}
                  placeholder={t('clarification.placeholder') || '请输入您的意见...'}
                  className="w-full h-20 px-3 py-2 text-sm border border-blue-300 rounded-lg bg-loop-input-bg focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSubmitClarification}
                    disabled={!clarifyInput.trim()}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                    </svg>
                    {t('clarification.submit') || '提交'}
                  </button>
                  <button
                    onClick={handleCancelClarification}
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-loop-bg text-loop-text-secondary border border-loop-border rounded-lg hover:bg-loop-hover-bg transition-colors text-sm font-medium"
                  >
                    {t('clarification.cancel') || '跳过'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={handleApprove}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                  {t('permission.approve')}
                </button>
                <button
                  onClick={handleReject}
                  className="flex items-center justify-center gap-2 px-4 py-2 bg-red-50 text-red-600 border border-red-200 rounded-lg hover:bg-red-100 transition-colors text-sm font-medium"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  {t('permission.deny')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* 消息列表 */}
      <div 
        ref={chatContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto loop-scrollbar p-4 space-y-4"
      >
        {allMessages.length === 0 ? (
          <div className="text-center py-8 text-sm text-loop-text-secondary">
            {isDirector ? (
              <div>
                <svg className="w-8 h-8 mx-auto mb-2 text-gray-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M7.5 8.25h9m-9 3H12m-9.75 6.375h10.5M6.75 21v-6.375C6.75 13.5 8.25 12 10.125 12h3.75C15.75 12 17.25 13.5 17.25 15.375V21m-3.75-15a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0z" />
                </svg>
                <p>{t('chat.directorHint')}</p>
              </div>
            ) : isAgentActive ? (
              <div>
                <svg className="w-8 h-8 mx-auto mb-2 text-green-400 animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
                </svg>
                <p className="text-green-600 font-medium">{t('chat.working')}</p>
              </div>
            ) : (
              <p>{t('chat.waiting')}</p>
            )}
          </div>
        ) : (
          allMessages.map((msg) => {
            const isExpanded = expandedMessages.has(msg.id)
            const isCurrent = isCurrentAgentMessage(msg)
            const senderName = getSenderName(msg)
            
            // 思考消息
            if (msg.thinking !== undefined) {
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm border ${
                    isCurrent ? 'bg-blue-50 text-blue-900 border-blue-300' : 'bg-blue-50/50 text-blue-700 border-blue-100'
                  }`}>
                    {!isCurrent && (
                      <div className="text-xs font-medium mb-1 opacity-70">{senderName}</div>
                    )}
                    <button
                      onClick={() => toggleExpand(msg.id)}
                      className="flex items-center gap-1.5 text-xs font-medium"
                    >
                      {/* 思考图标 SVG（替代 💭） */}
                      <svg className="w-4 h-4 text-blue-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="3" />
                        <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                      </svg>
                      <span>{t('chat.thinking')}</span>
                      <span className="opacity-60">({msg.thinking.length > 0 ? msg.thinking.slice(0, 30).replace(/\n/g, ' ') + '...' : '...'})</span>
                      <svg className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {isExpanded && (
                      <div className="mt-2 p-2 bg-loop-bg rounded text-xs whitespace-pre-wrap font-mono leading-relaxed">
                        {msg.thinking || t('chat.noThinking')}
                      </div>
                    )}
                  </div>
                </div>
              )
            }
            
            // 工具调用消息
            if (msg.toolCallInfo) {
              const tc = msg.toolCallInfo
              const statusIcon = tc.status === 'running' ? '⏳' : tc.status === 'error' ? '❌' : '✅'
              const statusText = tc.status === 'running' ? '运行中' : tc.status === 'error' ? '失败' : '已完成'
              return (
                <div key={msg.id} className="flex justify-start">
                  <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm border ${
                    isCurrent ? 'bg-blue-50 text-blue-900 border-blue-300' : 'bg-blue-50/50 text-blue-700 border-blue-100'
                  }`}>
                    {!isCurrent && (
                      <div className="text-xs font-medium mb-1 opacity-70">{senderName}</div>
                    )}
                    <button
                      onClick={() => toggleExpand(msg.id)}
                      className="flex items-center gap-1.5 text-xs font-medium"
                    >
                      {/* 工具图标 SVG（替代 🔧） */}
                      <svg className="w-4 h-4 text-blue-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
                      </svg>
                      <span>{t('chat.toolCall')}: {tc.toolName}</span>
                      <span className="opacity-60">{statusIcon} {statusText}</span>
                      <svg className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    {isExpanded && (
                      <div className="mt-2 space-y-2 text-xs">
                        {tc.input && (
                          <div>
                            <div className="font-medium text-blue-800 mb-1">参数:</div>
                            <pre className="p-2 bg-loop-bg rounded font-mono leading-relaxed whitespace-pre-wrap">{tc.input}</pre>
                          </div>
                        )}
                        {tc.result && (
                          <div>
                            <div className="font-medium text-blue-800 mb-1">结果:</div>
                            <pre className="p-2 bg-loop-bg rounded font-mono leading-relaxed whitespace-pre-wrap">{tc.result}</pre>
                          </div>
                        )}
                        {tc.error && (
                          <div>
                            <div className="font-medium text-red-700 mb-1">错误:</div>
                            <pre className="p-2 bg-red-50 rounded font-mono leading-relaxed whitespace-pre-wrap">{tc.error}</pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            }
            
            // 普通消息
            const expandable = msg.role !== 'user' && isExpandable(msg.content)
            const shouldCollapse = expandable && !isExpanded
            const isSystem = isSystemMessage(msg)
            
            return (
              <div 
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                  msg.role === 'user' 
                    ? 'bg-loop-primary text-white' 
                    : isCurrent
                      ? 'bg-blue-50 text-blue-900 border border-blue-200'
                      : isSystem
                        ? 'bg-loop-bg text-loop-text'
                        : 'bg-loop-bg text-loop-text-secondary border border-loop-border'
                }`}>
                  {/* 发送者名称（非当前 Agent 的消息显示） */}
                  {!isCurrent && msg.role !== 'user' && (
                    <div className="text-xs font-medium mb-1 opacity-70">
                      {senderName}
                    </div>
                  )}
                  {shouldCollapse ? (
                    <div>
                      <p className="whitespace-pre-wrap">{getPreviewText(msg.content)}</p>
                      <button
                        onClick={() => toggleExpand(msg.id)}
                        className="mt-1 text-xs text-blue-500 hover:text-blue-600 flex items-center gap-1"
                      >
                        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M19 9l-7 7-7-7" />
                        </svg>
                        展开查看完整内容
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                      {expandable && (
                        <button
                          onClick={() => toggleExpand(msg.id)}
                          className="mt-1 text-xs text-blue-500 hover:text-blue-600 flex items-center gap-1"
                        >
                          <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M5 15l7-7 7 7" />
                          </svg>
                          收起
                        </button>
                      )}
                    </div>
                  )}
                  <span className="text-xs opacity-60 mt-1 block">
                    {new Date(msg.timestamp).toLocaleTimeString()}
                    {msg.tokenCount ? ` · ${msg.tokenCount} tokens` : ''}
                  </span>
                </div>
              </div>
            )
          })
        )}
        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-loop-bg rounded-lg px-3 py-2 text-sm flex items-center gap-2">
              <svg className="w-4 h-4 animate-spin text-loop-text-secondary" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span className="text-loop-text-secondary">{agent ? `${agent.name}正在思考...` : t('chat.loading')}</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      
      {/* 输入框 */}
      {isDirector && (
        <div className="p-3 border-t bg-loop-panel">
          <div className="flex gap-2">
            <textarea
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="和总监对话..."
              className="flex-1 px-3 py-2 border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-loop-primary min-h-[40px] max-h-[120px]"
              rows={1}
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
              className="px-3 py-2 bg-loop-primary text-white rounded-lg hover:bg-loop-primary-hover transition-colors disabled:opacity-50"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
              </svg>
            </button>
          </div>
        </div>
      )}
      
      {!isDirector && (
        <div className="p-3 border-t bg-loop-bg text-center text-xs text-loop-text-secondary">
          此角色不可直接对话，可通过总监传达指令
        </div>
      )}
    </div>
  )
}

export default ChatPanel
