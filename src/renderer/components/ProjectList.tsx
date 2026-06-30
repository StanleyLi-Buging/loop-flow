import React, { useState } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { AgentMessage } from '@loop-types'


interface ProjectListProps {
  onNewProject: () => void
}

const ProjectList: React.FC<ProjectListProps> = ({ onNewProject }) => {
  const { projects, currentProject, setCurrentProject, setAgents, setEdges, setAcceptanceCriteria } = useStore()
  const { t } = useI18n()
  const [hoveredId, setHoveredId] = useState<string | null>(null)


  const loadProject = async (projectPath: string) => {
    try {
      const project = await window.electronAPI.loadProject(projectPath)
      
      // 加载聊天记录
      let chatHistory: AgentMessage[] = []
      try {
        chatHistory = await window.electronAPI.loadChatHistory(projectPath)
      } catch (e) {
        console.log(t('project.noChatHistory'))
      }
      
      // 设置当前项目
      setCurrentProject({
        ...project,
        name: project.path.split(/[\\/]/).pop() || t('project.untitled')
      })
      
      // 完全替换所有项目相关状态，实现隔离
      useStore.setState({
        agents: project.config.agents || [],
        edges: project.config.edges || [],
        acceptanceCriteria: project.config.acceptanceCriteria || [],
        messages: chatHistory,
        designConversation: project.config.designConversation || [],
        pendingApproval: null,
        iteration: 0,
        failCount: 0,
        isRunning: false,
        isPaused: false,
        activeAgentIds: [],
        logs: [],
        selectedAgent: null,
        rightPanelOpen: false
      })
    } catch (err) {
      console.error(t('project.loadFailed'), err)
      alert(t('project.loadFailed'))
    }
  }

  const handleDelete = async (e: React.MouseEvent, projectPath: string) => {
    e.stopPropagation()
    const project = projects.find(p => p.path === projectPath)
    const projectName = project?.name || projectPath.split(/[\\/]/).pop() || 'Unknown'
    if (!window.confirm(t('project.deleteConfirm', { name: projectName }))) return
    try {
      await window.electronAPI.deleteProject(projectPath)
      // 如果删除的是当前项目，清空当前项目
      const state = useStore.getState()
      if (state.currentProject?.path === projectPath) {
        setCurrentProject(null)
        setAgents([])
        setEdges([])
        setAcceptanceCriteria([])
      }
      // 刷新项目列表
      const recentProjects = await window.electronAPI.listProjects()
      useStore.setState({ projects: recentProjects })
    } catch (err) {
      console.error(t('project.deleteFailed'), err)
      alert(t('project.deleteFailed'))
    }
  }

  return (
    <div>
      <div className="p-3">
        <button
          onClick={onNewProject}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-loop-primary text-white text-sm font-medium hover:bg-loop-primary-hover transition-colors"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 4v16m8-8H4" />
          </svg>
          {t('project.newProject')}
        </button>
      </div>

      <div className="px-3 pb-2">
        <div className="text-xs font-medium text-loop-text-secondary uppercase tracking-wider">{t('project.myProjects')}</div>
      </div>

      <div className="px-2">
        {projects.length === 0 ? (
          <div className="text-center py-8 text-sm text-loop-text-secondary">
            {t('project.empty')}
          </div>
        ) : (
          projects.map((project) => (
            <div
              key={project.id}
              onClick={() => loadProject(project.path)}
              onMouseEnter={() => setHoveredId(project.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={`sidebar-item ${currentProject?.path === project.path ? 'active' : ''}`}
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              <span className="loop-text-ellipsis flex-1">{project.name}</span>
              {(hoveredId === project.id || currentProject?.path === project.path) && (
                <button
                  onClick={(e) => handleDelete(e, project.path)}
                  className="p-1 hover:bg-red-50 rounded text-red-400 hover:text-red-600 transition-colors"
                  title={t('project.delete')}
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default ProjectList
