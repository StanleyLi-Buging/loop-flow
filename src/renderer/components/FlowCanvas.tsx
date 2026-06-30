import React, { useCallback, useEffect, useRef } from 'react'
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Node,
  Edge,
  Connection,
  MarkerType
} from 'reactflow'
import 'reactflow/dist/style.css'
import { useStore } from '../store'
import { useProject } from '../hooks/useProject'
import { useI18n } from '../i18n'
import AgentNode from './AgentNode'

const nodeTypes = {
  agent: AgentNode
}

interface FlowCanvasProps {
  onDesignTeam?: () => void
  showFileTree?: boolean
}

const FlowCanvas: React.FC<FlowCanvasProps> = ({ onDesignTeam, showFileTree = false }) => {
  const { t } = useI18n()
  const { agents, edges, setAgents, setEdges, selectedAgent, setSelectedAgent, setRightPanelOpen, updateAgent } = useStore()
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [flowEdges, setFlowEdges, onEdgesChange] = useEdgesState([])

  // 将 store 中的 agents 转换为 ReactFlow nodes
  useEffect(() => {
    const flowNodes: Node[] = agents.map((agent) => ({
      id: agent.id,
      type: 'agent',
      position: agent.position,
      data: { ...agent }
    }))
    setNodes(flowNodes)
  }, [agents, setNodes])

  // 将 store 中的 edges 转换为 ReactFlow edges
  useEffect(() => {
    const flowEdgesData: Edge[] = edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      animated: edge.animated,
      style: { stroke: '#2563eb', strokeWidth: 2 },
      markerEnd: { type: MarkerType.ArrowClosed, color: '#2563eb' }
    }))
    setFlowEdges(flowEdgesData)
  }, [edges, setFlowEdges])

  // 节点拖拽结束时同步位置到 store（300ms 防抖）
  const dragTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      const agent = agents.find(a => a.id === node.id)
      if (agent && (agent.position.x !== node.position.x || agent.position.y !== node.position.y)) {
        if (dragTimerRef.current) clearTimeout(dragTimerRef.current)
        dragTimerRef.current = setTimeout(() => {
          updateAgent(node.id, { position: node.position })
        }, 300)
      }
    },
    [agents, updateAgent]
  )

  const onConnect = useCallback(
    (connection: Connection) => {
      const newEdge = {
        id: `e-${connection.source}-${connection.target}`,
        source: connection.source!,
        target: connection.target!,
        animated: false
      }
      setEdges([...edges, newEdge])
      setFlowEdges((eds) => addEdge({ ...connection, animated: true }, eds))
    },
    [edges, setEdges, setFlowEdges]
  )

  const onNodeClick = useCallback(
    (event: React.MouseEvent, node: Node) => {
      const target = event.target as HTMLElement
      // 如果点击的是节点右上角的操作按钮（编辑、删除），不打开右侧面板
      if (target.closest('button')) return
      setSelectedAgent(node.id)
      setRightPanelOpen(true)
    },
    [setSelectedAgent, setRightPanelOpen]
  )

  const onPaneClick = useCallback(() => {
    setSelectedAgent(null)
    setRightPanelOpen(false)
  }, [setSelectedAgent, setRightPanelOpen])

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={flowEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onNodeDragStop={onNodeDragStop}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        fitView
        attributionPosition="bottom-right"
        className="bg-loop-bg"
      >
        <Background color="#e5e7eb" gap={20} />
        <Controls />
        <MiniMap
          nodeColor={(node) => {
            switch (node.data?.role) {
              case 'director': return '#2563eb'
              case 'worker': return '#10b981'
              case 'reviewer': return '#f59e0b'
              default: return '#6b7280'
            }
          }}
          maskColor="rgba(255, 255, 255, 0.8)"
        />
      </ReactFlow>

      {/* 工具栏 */}
      <div className={`absolute top-4 flex gap-2 transition-all duration-300 ${showFileTree ? 'left-[240px]' : 'left-4'}`}>
        {agents.length === 0 && (
          <button
            onClick={() => {
              const { settings } = useStore.getState()
              const providers = settings.providers || []
              const defaultProvider = settings.defaultProvider
              const lang = settings.language || 'zh-CN'
              const isEn = lang === 'en-US'
              // 智能分配 Provider：优先选择适合角色的模型
              const selectProvider = (role: string) => {
                if (providers.length === 0) return null
                if (providers.length === 1) return providers[0].id
                if (defaultProvider) return defaultProvider
                return providers[0].id
              }
              useStore.getState().addAgent({
                id: 'director-1',
                name: isEn ? 'Director' : '总监',
                role: 'director',
                systemPrompt: isEn
                  ? 'You are the Project Director, responsible for understanding user requirements, setting project goals and acceptance criteria, and coordinating team members. You are the sole communication bridge between the user and the team.'
                  : '你是项目总监，负责理解用户需求，制定项目目标和验收标准，协调团队成员。你是用户和团队之间的唯一沟通桥梁。',
                description: isEn
                  ? 'Responsible for interfacing with users, defining goals and acceptance criteria, managing the team.'
                  : '负责对接用户，确定目标与验收标准，管理团队',
                apiKeyId: selectProvider('director'),
                position: { x: 250, y: 50 }
              })
              useStore.getState().addAgent({
                id: 'worker-1',
                name: isEn ? 'Worker' : '工作员',
                role: 'worker',
                systemPrompt: isEn
                  ? 'You are the Worker, responsible for executing specific tasks assigned by the Director. You need to produce high-quality code or content according to acceptance criteria. You only receive instructions from the Director.'
                  : '你是工作员，负责执行总监分配的具体任务。你需要根据验收标准产出高质量的代码或内容。你只接收来自总监的指令。',
                description: isEn
                  ? 'Executes specific tasks (coding, writing, design, etc.)'
                  : '执行具体工作（编码、写作、设计等）',
                apiKeyId: selectProvider('worker'),
                position: { x: 100, y: 200 }
              })
              useStore.getState().addAgent({
                id: 'reviewer-1',
                name: isEn ? 'Reviewer' : '审核员',
                role: 'reviewer',
                systemPrompt: isEn
                  ? 'You are the Reviewer, responsible for reviewing the Worker\'s output against acceptance criteria. You need to actually run tests (for code) or carefully check quality (for text). If problems are found, explain in detail and return to the Worker.'
                  : '你是审核员，负责按照验收标准验收工作员的产出。你需要实际运行测试（代码类）或仔细检查质量（文本类）。如果发现问题，详细说明并退回给工作员。',
                description: isEn
                  ? 'Accepts deliverables, runs actual tests or quality checks.'
                  : '验收产出，实际运行测试或质量检查',
                apiKeyId: selectProvider('reviewer'),
                position: { x: 400, y: 200 }
              })
              useStore.getState().addEdge({ id: 'e1', source: 'director-1', target: 'worker-1', animated: false })
              useStore.getState().addEdge({ id: 'e2', source: 'worker-1', target: 'reviewer-1', animated: false })
              useStore.getState().addEdge({ id: 'e3', source: 'reviewer-1', target: 'director-1', animated: false })
            }}
            className="px-3 py-2 bg-loop-panel border rounded-lg shadow-sm text-sm hover:shadow-md transition-shadow flex items-center gap-2"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 4v16m8-8H4" />
            </svg>
            {t('flow.useDefaultArchitecture')}
          </button>
        )}
        <button
          onClick={() => {
            const { settings } = useStore.getState()
            const providers = settings.providers || []
            const defaultProvider = settings.defaultProvider
            const newAgent = {
              id: `agent-${Date.now()}`,
              name: t('flow.newRole'),
              role: 'custom' as const,
              systemPrompt: '',
              description: '',
              apiKeyId: providers.length > 0 ? (defaultProvider || providers[0].id) : null,
              position: { x: Math.random() * 300 + 50, y: Math.random() * 300 + 50 }
            }
            useStore.getState().addAgent(newAgent)
          }}
          className="px-3 py-2 bg-loop-panel border rounded-lg shadow-sm text-sm hover:shadow-md transition-shadow flex items-center gap-2"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 4v16m8-8H4" />
          </svg>
          {t('flow.addRole')}
        </button>
        <button
          onClick={() => {
            onDesignTeam?.()
          }}
          className="px-3 py-2 bg-loop-primary text-white border border-loop-primary rounded-lg shadow-sm text-sm hover:bg-loop-primary-hover transition-colors flex items-center gap-2"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
          </svg>
          {t('flow.aiDesign')}
        </button>
        <button
          onClick={() => {
            if (agents.length > 0) {
              const director = agents.find(a => a.role === 'director')
              if (director) {
                useStore.setState({ selectedAgent: director.id, rightPanelOpen: true })
                useStore.getState().addMessage({
                  id: `msg-${Date.now()}`,
                  agentId: director.id,
                  role: 'user',
                  content: '请对这个项目进行复盘。总结以下几点：\n1. 项目完成了哪些目标？\n2. 哪些验收标准通过了，哪些没有？\n3. 过程中遇到了什么问题，是如何解决的？\n4. 对类似项目有什么经验教训？\n\n请将复盘总结保存到 docs/经验总结.md',
                  timestamp: new Date().toISOString()
                })
              }
            }
          }}
          className="px-3 py-2 bg-loop-panel border rounded-lg shadow-sm text-sm hover:shadow-md transition-shadow flex items-center gap-2"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
          </svg>
          {t('flow.projectReview')}
        </button>
      </div>

      {/* 状态指示 */}
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <div className="flex items-center gap-1.5 px-2 py-1 bg-loop-panel border rounded-lg text-xs">
          <span className="w-2 h-2 rounded-full bg-blue-500"></span>
          <span className="text-loop-text-secondary">{t('agent.director')}</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1 bg-loop-panel border rounded-lg text-xs">
          <span className="w-2 h-2 rounded-full bg-green-500"></span>
          <span className="text-loop-text-secondary">{t('agent.worker')}</span>
        </div>
        <div className="flex items-center gap-1.5 px-2 py-1 bg-loop-panel border rounded-lg text-xs">
          <span className="w-2 h-2 rounded-full bg-yellow-500"></span>
          <span className="text-loop-text-secondary">{t('agent.reviewer')}</span>
        </div>
      </div>
    </div>
  )
}

export default FlowCanvas
