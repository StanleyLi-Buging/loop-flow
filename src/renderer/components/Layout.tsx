import React from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { loopEngine } from '../hooks/useLoopEngine'
import DatabasePanel from './DatabasePanel'

interface LayoutProps {
  children: React.ReactNode
  sidebar: React.ReactNode
  onSettings: () => void
}

const Layout: React.FC<LayoutProps> = ({ children, sidebar, onSettings }) => {
  const { currentProject, isRunning, isPaused, setPaused, agents, pendingApproval, setSelectedAgent, setRightPanelOpen, settings, designConversation, acceptanceCriteria, setAcceptanceCriteria, setPendingApproval } = useStore()
  const { t } = useI18n()

  const waitForRequirement = (): Promise<string> => {
    return new Promise((resolve) => {
      const director = agents.find(a => a.role === 'director')
      setPendingApproval({
        id: `requirement-${Date.now()}`,
        title: t('layout.requirementTitle') || '确认需求',
        content: t('layout.requirementContent') || '在开始前，请描述您的需求或目标。',
        question: t('layout.requirementPrompt'),
        type: 'clarification',
        resolve: (value: boolean | string) => {
          setPendingApproval(null)
          resolve(typeof value === 'string' ? value : '')
        }
      })
      if (director) {
        setSelectedAgent(director.id)
      }
      setRightPanelOpen(true)
    })
  }

  const handleToggleRun = async () => {
    if (!isRunning) {
      if (agents.length === 0) {
        alert(t('layout.noAgents'))
        return
      }
      // 如果没有验收标准，先确认需求（无论是否通过AI设计助手创建团队）
      if (acceptanceCriteria.length === 0) {
        const requirement = await waitForRequirement()
        if (!requirement || !requirement.trim()) {
          return
        }
        setAcceptanceCriteria([{
          id: `req-${Date.now()}`,
          description: requirement.trim(),
          checked: false
        }])
        // 保存项目配置（包含需求）
        if (currentProject) {
          try {
            await window.electronAPI.saveProjectConfig(currentProject.path, {
              agents: useStore.getState().agents,
              edges: useStore.getState().edges,
              acceptanceCriteria: [{
                id: `req-${Date.now()}`,
                description: requirement.trim(),
                checked: false
              }],
              designConversation: useStore.getState().designConversation,
              controlMode: settings.controlMode,
              failThreshold: settings.failThreshold,
              upgradeMode: settings.upgradeMode
            })
          } catch (err) {
            console.error('保存项目需求失败:', err)
          }
        }
      }
      loopEngine.start()
    } else {
      loopEngine.stop()
    }
  }

  const handlePauseToggle = () => {
    if (isPaused) {
      loopEngine.resume()
    } else {
      loopEngine.pause()
    }
  }

  const handleApprovalBadgeClick = () => {
    if (pendingApproval) {
      // 确保选中有待审批的总监
      const director = agents.find(a => a.role === 'director')
      if (director) {
        setSelectedAgent(director.id)
      }
      setRightPanelOpen(true)
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* 顶部栏 */}
      <header className="h-12 bg-loop-panel border-b flex items-center px-4 justify-between shrink-0">
        <div className="flex items-center gap-3">
          <svg className="w-6 h-6 text-loop-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
          </svg>
          <h1 className="font-semibold text-sm text-loop-text">LoopFlow</h1>
          {currentProject && (
            <>
              <span className="text-loop-border">/</span>
              <span className="text-sm text-loop-text-secondary">{currentProject.name}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-2">
          {currentProject && (
            <>
              {/* 审批徽章 - 待审批时显示 */}
              {pendingApproval && (
                <button
                  onClick={handleApprovalBadgeClick}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 text-red-600 border border-red-200 animate-pulse hover:bg-red-100 transition-colors"
                >
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                  </svg>
                  <span>{t('layout.pendingApproval')}</span>
                </button>
              )}
              {/* 暂停/继续按钮（运行中显示） */}
              {isRunning && (
                <button
                  onClick={handlePauseToggle}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-loop-panel border border-loop-border hover:bg-loop-hover-bg"
                >
                  {isPaused ? (
                    <>
                      <svg className="w-3.5 h-3.5 text-green-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                      <span className="text-green-600">{t('layout.resume')}</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-3.5 h-3.5 text-yellow-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="6" y="4" width="4" height="16" />
                        <rect x="14" y="4" width="4" height="16" />
                      </svg>
                      <span className="text-yellow-600">{t('layout.pause')}</span>
                    </>
                  )}
                </button>
              )}
              {/* 开始运行按钮（未运行时显示） */}
              {!isRunning && (
                <button
                  onClick={handleToggleRun}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors bg-loop-primary text-white hover:bg-loop-primary-hover"
                >
                  {t('layout.start')}
                </button>
              )}
              <span className="text-xs text-loop-text-secondary px-2 py-1 bg-loop-bg rounded">
                {isRunning ? (isPaused ? t('layout.paused') : t('layout.running')) : t('layout.ready')}
              </span>
            </>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* 左侧边栏 */}
        <aside className="w-64 bg-loop-panel border-r flex flex-col shrink-0">
          {/* 导航区域 */}
          <div className="p-3 border-b">
            <div className="flex gap-2">
              <button className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-loop-bg text-sm font-medium text-loop-text">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5" />
                </svg>
                Work
              </button>
            </div>
          </div>
          
          {/* 整体可滚动区域：项目列表 + 数据库 */}
          <div className="flex-1 overflow-y-auto loop-scrollbar">
            {sidebar}

            {/* 数据库分区 */}
            <div className="border-t">
              <div className="px-3 py-2 bg-loop-bg border-b">
                <span className="text-xs font-medium text-loop-text-secondary">{t('layout.database')}</span>
              </div>
              <div>
                <DatabasePanel />
              </div>
            </div>
          </div>
          
          {/* 左下角控制：只保留设置按钮 */}
          <div className="p-3 border-t bg-loop-bg shrink-0">
            <div className="flex gap-2">
              <button
                onClick={onSettings}
                className="flex items-center justify-center p-2 rounded-lg hover:bg-loop-hover-bg text-loop-text-secondary"
                title={t('layout.settings')}
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="3" />
                  <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z" />
                </svg>
              </button>
            </div>
          </div>
        </aside>

        {/* 主内容区 */}
        <main className="flex-1 overflow-hidden">
          {children}
        </main>
      </div>
    </div>
  )
}

export default Layout
