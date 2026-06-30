import { create } from 'zustand'
import type {
  Project, AgentConfig, FlowEdge, AcceptanceCriterion,
  LoopState, AgentMessage, PermissionSettings, AIProviderConfig,
  ControlMode, UpgradeMode, Skill, SkillGroup, ReferenceCase
} from '@loop-types'

// 自动保存聊天记录的 debounce（单例，避免频繁 I/O）
let _chatSaveTimer: ReturnType<typeof setTimeout> | null = null
const _debouncedSaveChat = (projectPath: string, messages: AgentMessage[]) => {
  if (_chatSaveTimer) clearTimeout(_chatSaveTimer)
  _chatSaveTimer = setTimeout(() => {
    window.electronAPI.saveChatHistory(projectPath, messages).catch(() => {})
    _chatSaveTimer = null
  }, 1000)
}

interface AppState {
  // 项目
  currentProject: Project | null
  projects: { id: string; name: string; path: string }[]
  setCurrentProject: (project: Project | null) => void
  addProject: (project: { id: string; name: string; path: string }) => void
  
  // Loop 架构
  agents: AgentConfig[]
  edges: FlowEdge[]
  setAgents: (agents: AgentConfig[]) => void
  setEdges: (edges: FlowEdge[]) => void
  addAgent: (agent: AgentConfig) => void
  updateAgent: (id: string, updates: Partial<AgentConfig>) => void
  removeAgent: (id: string) => void
  addEdge: (edge: FlowEdge) => void
  removeEdge: (id: string) => void
  
  // 验收标准
  acceptanceCriteria: AcceptanceCriterion[]
  setAcceptanceCriteria: (criteria: AcceptanceCriterion[]) => void
  toggleCriterion: (id: string) => void
  
  // 设计对话（AI 设计助手的完整对话，供 Loop 执行时参考）
  designConversation: AgentMessage[]
  setDesignConversation: (msgs: AgentMessage[]) => void

  // 执行状态
  isRunning: boolean
  isPaused: boolean
  activeAgentIds: string[]
  iteration: number
  failCount: number
  messages: AgentMessage[]
  setRunning: (running: boolean) => void
  setPaused: (paused: boolean) => void
  addActiveAgent: (id: string) => void
  removeActiveAgent: (id: string) => void
  clearActiveAgents: () => void
  addMessage: (message: AgentMessage) => void
  appendToMessage: (agentId: string, content: string) => void
  // 新增：思考过程消息管理
  appendThinking: (agentId: string, content: string) => void
  // 新增：工具调用消息管理
  addToolCallMessage: (agentId: string, toolId: string, toolName: string) => void
  appendToolCallInput: (toolId: string, input: string) => void
  completeToolCall: (toolId: string, result: any, error?: string) => void
  setMessages: (messages: AgentMessage[]) => void
  clearMessages: () => void
  incrementIteration: () => void
  incrementFailCount: () => void
  resetFailCount: () => void
  
  // 执行日志
  logs: import('@loop-types').ExecutionLog[]
  addLog: (log: import('@loop-types').ExecutionLog) => void
  clearLogs: () => void
  
  // UI
  selectedAgent: string | null
  rightPanelOpen: boolean
  theme: 'light' | 'dark' | 'system'
  setSelectedAgent: (id: string | null) => void
  setRightPanelOpen: (open: boolean) => void
  setTheme: (theme: 'light' | 'dark' | 'system') => void
  toggleRightPanel: () => void
  
  // 设置
  settings: {
    hasPassword: boolean
    providers: AIProviderConfig[]
    defaultProvider: string | null
    permissions: PermissionSettings
    controlMode: ControlMode
    upgradeMode: UpgradeMode
    failThreshold: number
    language: 'zh-CN' | 'en-US'
    githubRepo?: string
    dockerSandbox?: {
      enabled: boolean
      image: string
    }
  }
  updateSettings: (settings: Partial<AppState['settings']>) => void
  
  // 权限弹窗
  showPermissionModal: boolean
  pendingPermission: { type: string; description: string; operation: string; resolve?: (value: boolean) => void } | null
  setPermissionModal: (show: boolean, pending?: AppState['pendingPermission']) => void
  
  // 审批弹窗（右侧面板模式）
  pendingApproval: {
    id: string
    title: string
    content: string
    fullContent?: string
    question: string
    type: 'approval' | 'clarification'
    resolve: (value: boolean | string) => void
  } | null
  setPendingApproval: (approval: AppState['pendingApproval'] | null) => void
  
  // 手动任务清单
  manualTasks: { id: string; description: string; solution: string; completed: boolean }[]
  setManualTasks: (tasks: AppState['manualTasks']) => void
  toggleManualTask: (id: string) => void
  
  // 密码验证
  showPasswordPrompt: boolean
  passwordPromptCallback: ((result: boolean) => void) | null
  setPasswordPrompt: (show: boolean, callback?: (result: boolean) => void) => void
  
  // 数据库 - Skills
  skills: Skill[]
  skillGroups: SkillGroup[]
  addSkill: (skill: Skill) => void
  updateSkill: (id: string, updates: Partial<Skill>) => void
  removeSkill: (id: string) => void
  addSkillGroup: (group: SkillGroup) => void
  updateSkillGroup: (id: string, updates: Partial<SkillGroup>) => void
  removeSkillGroup: (id: string) => void
  
  // 数据库 - 参考案例
  referenceCases: ReferenceCase[]
  addReferenceCase: (caseItem: ReferenceCase) => void
  updateReferenceCase: (id: string, updates: Partial<ReferenceCase>) => void
  removeReferenceCase: (id: string) => void
  
  // 浏览器状态
  browserUrl: string
  browserScreenshot: string | null
  browserAvailable: boolean
  browserLoading: boolean
  setBrowserUrl: (url: string) => void
  setBrowserScreenshot: (screenshot: string | null) => void
  setBrowserAvailable: (available: boolean) => void
  setBrowserLoading: (loading: boolean) => void
}

export const useStore = create<AppState>((set) => ({
  // 项目
  currentProject: null,
  projects: [],
  setCurrentProject: (project) => set({ currentProject: project }),
  addProject: (project) => set((state) => ({ 
    projects: [...state.projects, project] 
  })),
  
  // Loop 架构
  agents: [],
  edges: [],
  setAgents: (agents) => set({ agents }),
  setEdges: (edges) => set({ edges }),
  addAgent: (agent) => set((state) => ({ 
    agents: [...state.agents, agent] 
  })),
  updateAgent: (id, updates) => set((state) => ({
    agents: state.agents.map(a => a.id === id ? { ...a, ...updates } : a)
  })),
  removeAgent: (id) => set((state) => ({
    agents: state.agents.filter(a => a.id !== id),
    edges: state.edges.filter(e => e.source !== id && e.target !== id)
  })),
  addEdge: (edge) => set((state) => ({ 
    edges: [...state.edges, edge] 
  })),
  removeEdge: (id) => set((state) => ({ 
    edges: state.edges.filter(e => e.id !== id) 
  })),
  
  // 验收标准
  acceptanceCriteria: [],
  setAcceptanceCriteria: (criteria) => set({ acceptanceCriteria: criteria }),
  toggleCriterion: (id) => set((state) => ({
    acceptanceCriteria: state.acceptanceCriteria.map(c => 
      c.id === id ? { ...c, checked: !c.checked } : c
    )
  })),
  
  // 设计对话
  designConversation: [],
  setDesignConversation: (msgs) => set({ designConversation: msgs }),

  // 执行状态
  isRunning: false,
  isPaused: false,
  activeAgentIds: [],
  iteration: 0,
  failCount: 0,
  messages: [],
  setRunning: (running) => set({ isRunning: running }),
  setPaused: (paused) => set({ isPaused: paused }),
  addActiveAgent: (id) => set((state) => ({ 
    activeAgentIds: state.activeAgentIds.includes(id) 
      ? state.activeAgentIds 
      : [...state.activeAgentIds, id] 
  })),
  removeActiveAgent: (id) => set((state) => ({ 
    activeAgentIds: state.activeAgentIds.filter(aid => aid !== id) 
  })),
  clearActiveAgents: () => set({ activeAgentIds: [] }),
  addMessage: (message) => set((state) => {
    const newMessages = [...state.messages, message]
    if (state.currentProject) {
      _debouncedSaveChat(state.currentProject.path, newMessages)
    }
    return { messages: newMessages }
  }),
  appendToMessage: (agentId: string, content: string) => set((state) => {
    const lastIndex = state.messages.length - 1
    for (let i = lastIndex; i >= 0; i--) {
      const msg = state.messages[i]
      if (msg.agentId === agentId && msg.role === 'assistant' && !msg.thinking && !msg.toolCallInfo) {
        const updated = [...state.messages]
        updated[i] = { ...msg, content: msg.content + content }
        if (state.currentProject) {
          _debouncedSaveChat(state.currentProject.path, updated)
        }
        return { messages: updated }
      }
    }
    const newMessage: AgentMessage = {
      id: `msg-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      agentId,
      role: 'assistant',
      content,
      timestamp: new Date().toISOString()
    }
    const newMessages = [...state.messages, newMessage]
    if (state.currentProject) {
      _debouncedSaveChat(state.currentProject.path, newMessages)
    }
    return { messages: newMessages }
  }),
  // 新增：思考过程管理
  appendThinking: (agentId: string, content: string) => set((state) => {
    const lastIndex = state.messages.length - 1
    for (let i = lastIndex; i >= 0; i--) {
      const msg = state.messages[i]
      if (msg.agentId === agentId && msg.thinking !== undefined) {
        const updated = [...state.messages]
        updated[i] = { ...msg, thinking: msg.thinking + content }
        return { messages: updated }
      }
    }
    // 没有正在进行的思考消息，创建新的
    const newMessage: AgentMessage = {
      id: `msg-thinking-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      agentId,
      role: 'assistant',
      content: '（AI 正在思考...）',
      thinking: content,
      timestamp: new Date().toISOString()
    }
    return { messages: [...state.messages, newMessage] }
  }),
  // 新增：工具调用开始
  addToolCallMessage: (agentId: string, toolId: string, toolName: string) => set((state) => {
    const newMessage: AgentMessage = {
      id: `msg-tool-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
      agentId,
      role: 'assistant',
      content: '',
      toolCallInfo: {
        toolId,
        toolName,
        input: '',
        status: 'running'
      },
      timestamp: new Date().toISOString()
    }
    return { messages: [...state.messages, newMessage] }
  }),
  // 新增：工具参数输入更新
  appendToolCallInput: (toolId: string, input: string) => set((state) => {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      const msg = state.messages[i]
      if (msg.toolCallInfo?.toolId === toolId) {
        const updated = [...state.messages]
        updated[i] = { ...msg, toolCallInfo: { ...msg.toolCallInfo, input: msg.toolCallInfo.input + input } }
        return { messages: updated }
      }
    }
    return { messages: state.messages }
  }),
  // 新增：工具调用完成
  completeToolCall: (toolId: string, result: any, error?: string) => set((state) => {
    for (let i = state.messages.length - 1; i >= 0; i--) {
      const msg = state.messages[i]
      if (msg.toolCallInfo?.toolId === toolId) {
        const updated = [...state.messages]
        updated[i] = {
          ...msg,
          toolCallInfo: {
            ...msg.toolCallInfo,
            status: error ? 'error' : 'completed',
            result: error ? undefined : JSON.stringify(result, null, 2),
            error: error || undefined
          }
        }
        return { messages: updated }
      }
    }
    return { messages: state.messages }
  }),
  setMessages: (messages) => set({ messages }),
  clearMessages: () => set({ messages: [] }),
  incrementIteration: () => set((state) => ({ iteration: state.iteration + 1 })),
  incrementFailCount: () => set((state) => ({ failCount: state.failCount + 1 })),
  resetFailCount: () => set({ failCount: 0 }),
  
  // 执行日志
  logs: [],
  addLog: (log) => set((state) => ({ logs: [...state.logs, log] })),
  clearLogs: () => set({ logs: [] }),
  
  // UI
  selectedAgent: null,
  rightPanelOpen: false,
  theme: 'system' as 'light' | 'dark' | 'system',
  setSelectedAgent: (id) => set({ selectedAgent: id }),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  setTheme: (theme) => set({ theme }),
  toggleRightPanel: () => set((state) => ({ rightPanelOpen: !state.rightPanelOpen })),
  
  // 设置
  settings: {
    hasPassword: false,
    providers: [],
    defaultProvider: null,
    permissions: {
      readFile: 'allow',
      writeFile: 'ask',
      executeCode: 'ask',
      installDependency: 'ask',
      networkAccess: 'ask',
      systemPathAccess: 'deny',
      dangerousOperation: 'deny'
    },
    controlMode: 'manual',
    upgradeMode: 'semi-auto',
    failThreshold: 3,
    language: 'zh-CN',
    githubRepo: 'https://github.com/StanleyLi-Bugging/loop-flow',
    dockerSandbox: {
      enabled: false,
      image: 'loop-sandbox:latest'
    }
  },
  updateSettings: (newSettings) => set((state) => ({
    settings: { ...state.settings, ...newSettings }
  })),
  
  // 权限弹窗
  showPermissionModal: false,
  pendingPermission: null,
  setPermissionModal: (show, pending) => set({ 
    showPermissionModal: show, 
    pendingPermission: pending || null 
  }),
  
  // 手动任务
  manualTasks: [],
  setManualTasks: (tasks) => set({ manualTasks: tasks }),
  toggleManualTask: (id) => set((state) => ({
    manualTasks: state.manualTasks.map(t => 
      t.id === id ? { ...t, completed: !t.completed } : t
    )
  })),
  
  // 审批弹窗
  pendingApproval: null,
  setPendingApproval: (approval) => set({ pendingApproval: approval }),
  
  // 密码提示
  showPasswordPrompt: false,
  passwordPromptCallback: null,
  setPasswordPrompt: (show, callback) => set({ 
    showPasswordPrompt: show, 
    passwordPromptCallback: callback || null 
  }),
  
  // 数据库 - Skills
  skills: [],
  skillGroups: [],
  addSkill: (skill) => set((state) => ({ 
    skills: [...state.skills, skill] 
  })),
  updateSkill: (id, updates) => set((state) => ({
    skills: state.skills.map(s => s.id === id ? { ...s, ...updates } : s)
  })),
  removeSkill: (id) => set((state) => ({
    skills: state.skills.filter(s => s.id !== id),
    referenceCases: state.referenceCases.filter(c => c.skillId !== id)
  })),
  addSkillGroup: (group) => set((state) => ({ 
    skillGroups: [...state.skillGroups, group] 
  })),
  updateSkillGroup: (id, updates) => set((state) => ({
    skillGroups: state.skillGroups.map(g => g.id === id ? { ...g, ...updates } : g)
  })),
  removeSkillGroup: (id) => set((state) => ({
    skillGroups: state.skillGroups.filter(g => g.id !== id),
    skills: state.skills.map(s => s.groupId === id ? { ...s, groupId: null } : s)
  })),
  
  // 数据库 - 参考案例
  referenceCases: [],
  addReferenceCase: (caseItem) => set((state) => ({ 
    referenceCases: [...state.referenceCases, caseItem] 
  })),
  updateReferenceCase: (id, updates) => set((state) => ({
    referenceCases: state.referenceCases.map(c => c.id === id ? { ...c, ...updates } : c)
  })),
  removeReferenceCase: (id) => set((state) => ({
    referenceCases: state.referenceCases.filter(c => c.id !== id)
  })),
  
  // 浏览器状态
  browserUrl: '',
  browserScreenshot: null,
  browserAvailable: false,
  browserLoading: false,
  setBrowserUrl: (url) => set({ browserUrl: url }),
  setBrowserScreenshot: (screenshot) => set({ browserScreenshot: screenshot }),
  setBrowserAvailable: (available) => set({ browserAvailable: available }),
  setBrowserLoading: (loading) => set({ browserLoading: loading })
}))
