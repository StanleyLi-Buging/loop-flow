import { useCallback } from 'react'
import { useStore } from '../store'
import { DEFAULT_SYSTEM_PROMPTS, getSystemPrompt } from '../data/ai-prompts'
import type { AgentConfig, FlowEdge } from '@loop-types'

export function useProject() {
  const { currentProject, setCurrentProject, agents, edges, acceptanceCriteria, designConversation } = useStore()

  const saveCurrentConfig = useCallback(async () => {
    if (!currentProject) return
    try {
      await window.electronAPI.saveProjectConfig(currentProject.path, {
        agents,
        edges,
        acceptanceCriteria,
        designConversation,
        controlMode: useStore.getState().settings.controlMode,
        failThreshold: useStore.getState().settings.failThreshold,
        upgradeMode: useStore.getState().settings.upgradeMode
      })
    } catch (err) {
      console.error('保存项目配置失败:', err)
    }
  }, [currentProject, agents, edges, acceptanceCriteria, designConversation])

  const addDefaultLoop = useCallback(() => {
    const { settings } = useStore.getState()
    const lang = settings.language || 'zh-CN'
    const director: AgentConfig = {
      id: 'director-1',
      name: lang === 'en-US' ? 'Director' : '总监',
      role: 'director',
      systemPrompt: getSystemPrompt('director', lang),
      description: lang === 'en-US' 
        ? 'Responsible for interfacing with users, defining goals and acceptance criteria, managing the team.'
        : '负责对接用户，确定目标与验收标准，管理团队',
      apiKeyId: null,
      position: { x: 250, y: 50 }
    }

    const worker: AgentConfig = {
      id: 'worker-1',
      name: lang === 'en-US' ? 'Worker' : '工作员',
      role: 'worker',
      systemPrompt: getSystemPrompt('worker', lang),
      description: lang === 'en-US'
        ? 'Executes specific tasks (coding, writing, design, etc.)'
        : '执行具体工作（编码、写作、设计等）',
      apiKeyId: null,
      position: { x: 100, y: 200 }
    }

    const reviewer: AgentConfig = {
      id: 'reviewer-1',
      name: lang === 'en-US' ? 'Reviewer' : '审核员',
      role: 'reviewer',
      systemPrompt: getSystemPrompt('reviewer', lang),
      description: lang === 'en-US'
        ? 'Accepts deliverables, runs actual tests or quality checks.'
        : '验收产出，实际运行测试或质量检查',
      apiKeyId: null,
      position: { x: 400, y: 200 }
    }

    const edge1: FlowEdge = { id: 'e1', source: 'director-1', target: 'worker-1', animated: false }
    const edge2: FlowEdge = { id: 'e2', source: 'worker-1', target: 'reviewer-1', animated: false }
    const edge3: FlowEdge = { id: 'e3', source: 'reviewer-1', target: 'director-1', animated: false }

    useStore.setState({
      agents: [director, worker, reviewer],
      edges: [edge1, edge2, edge3]
    })

    saveCurrentConfig()
  }, [saveCurrentConfig])

  return { saveCurrentConfig, addDefaultLoop }
}
