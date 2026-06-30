import React, { useEffect, useRef, useState } from 'react'
import { useStore } from './store'
import { useI18n } from './i18n'
import Layout from './components/Layout'
import FlowCanvas from './components/FlowCanvas'
import ChatPanel from './components/ChatPanel'
import BrowserPanel from './components/BrowserPanel'
import FileTree from './components/FileTree'
import CodeEditor from './components/CodeEditor'
import ProjectList from './components/ProjectList'
import SettingsPanel from './components/SettingsPanel'
import PasswordPrompt from './components/PasswordPrompt'
import PermissionModal from './components/PermissionModal'
import ManualTaskModal from './components/ManualTaskModal'
import OnboardingGuide from './components/OnboardingGuide'
import NewProjectModal from './components/NewProjectModal'
import FirstSetup from './components/FirstSetup'
import AIDesignAssistant from './components/AIDesignAssistant'
import { AcceptanceCriterion } from '@loop-types'
import './index.css'

function App() {
  const { 
    currentProject, 
    settings, 
    theme,
    showPasswordPrompt, 
    showPermissionModal, 
    manualTasks,
    rightPanelOpen,
    selectedAgent,
    isRunning
  } = useStore()
  
  const [showSettings, setShowSettings] = useState(false)
  const [showNewProject, setShowNewProject] = useState(false)
  const [showFirstSetup, setShowFirstSetup] = useState(false)
  const [showAIDesign, setShowAIDesign] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [showResumePrompt, setShowResumePrompt] = useState(false)
  const [pausedState, setPausedState] = useState<{iteration: number; previousPlan: string} | null>(null)
  const [rightPanelTab, setRightPanelTab] = useState<'chat' | 'browser'>('chat')
  const [openFile, setOpenFile] = useState<{path: string; content: string} | null>(null)
  const [showFileTree, setShowFileTree] = useState(true)
  
  const { t } = useI18n()
  
  useEffect(() => {
    // 初始化：检查是否首次启动，加载数据库
    const init = async () => {
      try {
        const savedSettings = await window.electronAPI.getSettings()
        useStore.getState().updateSettings(savedSettings)
        
        // 从 localStorage 读取主题偏好
        const savedTheme = localStorage.getItem('loop-theme') as 'light' | 'dark' | 'system' | null
        if (savedTheme && ['light', 'dark', 'system'].includes(savedTheme)) {
          useStore.getState().setTheme(savedTheme)
        }
        
        if (!savedSettings.hasPassword) {
          setShowFirstSetup(true)
        }
        
        // 加载最近项目列表
        const recentProjects = await window.electronAPI.listProjects()
        useStore.setState({ projects: recentProjects })
        
        // 加载数据库（Skills、案例、分组）
        try {
          const db = await window.electronAPI.dbLoad()
          // 加载 Skill 内容文件
          const loadedSkills = await Promise.all(
            (db.skills || []).map(async (s: any) => {
              try {
                const content = await window.electronAPI.skillReadFile(s.contentFilePath)
                return { ...s, content }
              } catch (e) {
                console.error(`读取 Skill 文件失败: ${s.contentFilePath}`, e)
                return { ...s, content: '（文件内容加载失败）' }
              }
            })
          )
          useStore.setState({
            skills: loadedSkills,
            skillGroups: db.skillGroups || [],
            referenceCases: db.referenceCases || []
          })
        } catch (dbErr) {
          console.log('无数据库或加载失败:', dbErr)
        }
      } catch (err) {
        console.error('Init error:', err)
      } finally {
        setIsLoading(false)
      }
    }
    
    init()
  }, [])
  
  // 主题管理：监听 theme 变化，动态添加/移除 dark 类
  useEffect(() => {
    const root = document.documentElement
    
    const applyTheme = () => {
      if (theme === 'dark') {
        root.classList.add('dark')
      } else if (theme === 'light') {
        root.classList.remove('dark')
      } else if (theme === 'system') {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
        if (prefersDark) {
          root.classList.add('dark')
        } else {
          root.classList.remove('dark')
        }
      }
      // 保存到 localStorage
      localStorage.setItem('loop-theme', theme)
    }
    
    applyTheme()
    
    // system 模式下监听系统主题变化
    if (theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const handler = (e: MediaQueryListEvent) => {
        if (e.matches) {
          root.classList.add('dark')
        } else {
          root.classList.remove('dark')
        }
      }
      mediaQuery.addEventListener('change', handler)
      return () => mediaQuery.removeEventListener('change', handler)
    }
  }, [theme])
  
  // 检测当前项目是否处于暂停状态
  useEffect(() => {
    const checkPausedState = async () => {
      if (!currentProject) {
        setShowResumePrompt(false)
        setPausedState(null)
        return
      }
      try {
        const projectData = await window.electronAPI.loadProject(currentProject.path)
        if (projectData.state?.status === 'paused' && projectData.state?.previousPlan) {
          setPausedState({
            iteration: projectData.state.iteration || 0,
            previousPlan: projectData.state.previousPlan
          })
          setShowResumePrompt(true)
        } else {
          setShowResumePrompt(false)
          setPausedState(null)
        }
      } catch (err) {
        console.log('检查暂停状态失败:', err)
        setShowResumePrompt(false)
        setPausedState(null)
      }
    }
    checkPausedState()
  }, [currentProject?.path])
  
  const handleResume = () => {
    setShowResumePrompt(false)
    // 触发 Loop 引擎开始执行
    import('./hooks/useLoopEngine').then(({ loopEngine }) => {
      loopEngine.start().catch(console.error)
    })
  }
  
  const handleRestart = async () => {
    setShowResumePrompt(false)
    setPausedState(null)
    // 重置状态为 idle
    if (currentProject) {
      await window.electronAPI.saveProjectState(currentProject.path, {
        status: 'idle',
        currentAgentId: null,
        iteration: 0,
        failCount: 0,
        previousPlan: '',
        messages: [],
        logs: []
      })
    }
    useStore.setState({ iteration: 0, failCount: 0 })
  }
  
  // 自动保存数据库（脏检查 + 5秒间隔）
  const lastSavedRef = useRef<string>('')

  useEffect(() => {
    const interval = setInterval(() => {
      const state = useStore.getState()
      // 保存时去掉 content（只保存元数据和文件路径）
      const skillsToSave = state.skills.map(s => {
        const { content, ...rest } = s as any
        return rest
      })
      const payload = JSON.stringify({
        skills: skillsToSave,
        skillGroups: state.skillGroups,
        referenceCases: state.referenceCases
      })
      if (payload !== lastSavedRef.current) {
        lastSavedRef.current = payload
        window.electronAPI.dbSave({
          skills: skillsToSave,
          skillGroups: state.skillGroups,
          referenceCases: state.referenceCases
        }).catch((err: any) => console.error('保存数据库失败:', err))
      }
    }, 5000)
    return () => clearInterval(interval)
  }, [])
  
  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-loop-bg">
        <div className="flex flex-col items-center gap-4">
          <svg className="animate-spin h-8 w-8 text-loop-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span className="text-loop-text-secondary text-sm">正在加载 Loop...</span>
        </div>
      </div>
    )
  }
  
  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-loop-bg">
      {/* 首次设置密码 */}
      {showFirstSetup && (
        <FirstSetup onComplete={() => setShowFirstSetup(false)} />
      )}
      
      {/* 密码验证弹窗 */}
      {showPasswordPrompt && <PasswordPrompt />}
      
      {/* 权限询问弹窗 */}
      {showPermissionModal && <PermissionModal />}
      
      {/* 手动任务清单 */}
      {manualTasks.length > 0 && <ManualTaskModal />}
      
      {/* 新建项目弹窗 */}
      {showNewProject && (
        <NewProjectModal onClose={() => setShowNewProject(false)} />
      )}
      
      {/* 设置面板 */}
      {showSettings && (
        <SettingsPanel onClose={() => setShowSettings(false)} />
      )}
      
      {/* AI 设计助手 */}
      {showAIDesign && currentProject && (
        <AIDesignAssistant
          onClose={() => setShowAIDesign(false)}
          onApplyDesign={(agents, edges, acceptanceCriteria) => {
            useStore.setState({ agents, edges })
            // 保存验收标准
            if (acceptanceCriteria) {
              const criteria: AcceptanceCriterion[] = acceptanceCriteria
                .split('\n')
                .map(s => s.trim())
                .filter(s => s.length > 0)
                .map((desc, i) => ({
                  id: `ac-${i + 1}`,
                  description: desc,
                  checked: false
                }))
              useStore.getState().setAcceptanceCriteria(criteria)
            }
            // 保存到项目配置
            if (currentProject) {
              window.electronAPI.saveProjectConfig(currentProject.path, {
                ...currentProject.config,
                agents,
                edges,
                acceptanceCriteria: useStore.getState().acceptanceCriteria,
                designConversation: useStore.getState().designConversation
              }).catch(console.error)
            }
          }}
        />
      )}
      
      {/* 暂停恢复提示 */}
      {showResumePrompt && pausedState && !isRunning && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-lg w-full mx-4">
          <div className="bg-loop-panel border border-blue-200 rounded-xl shadow-lg p-4 flex items-start gap-3">
            {/* 暂停图标 SVG */}
            <div className="shrink-0 mt-0.5">
              <svg className="w-5 h-5 text-blue-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="10" y1="15" x2="10" y2="9" />
                <line x1="14" y1="15" x2="14" y2="9" />
              </svg>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-blue-900">
                检测到未完成的执行
              </p>
              <p className="text-xs text-blue-700 mt-1">
                迭代 {pausedState.iteration} 已暂停，可以从上次位置继续执行
              </p>
              <div className="flex gap-2 mt-3">
                <button
                  onClick={handleResume}
                  className="px-3 py-1.5 bg-blue-600 text-white text-xs rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5"
                >
                  {/* 播放图标 SVG */}
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                  继续执行
                </button>
                <button
                  onClick={handleRestart}
                  className="px-3 py-1.5 border border-blue-200 text-blue-700 text-xs rounded-lg hover:bg-blue-50 transition-colors flex items-center gap-1.5"
                >
                  {/* 刷新图标 SVG */}
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
                    <path d="M21 3v5h-5" />
                    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
                    <path d="M8 16H3v5" />
                  </svg>
                  重新开始
                </button>
              </div>
            </div>
            <button
              onClick={() => setShowResumePrompt(false)}
              className="shrink-0 p-1 hover:bg-blue-50 rounded-lg text-blue-400 hover:text-blue-600"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}
      
      {/* 主界面 */}
      <Layout
        sidebar={<ProjectList onNewProject={() => setShowNewProject(true)} />}
        onSettings={() => setShowSettings(true)}
      >
        <div className="flex h-full relative">
          {/* 文件树面板 */}
          {showFileTree && currentProject && (
            <div className="w-56 border-r border-loop-border flex flex-col shrink-0 bg-loop-panel">
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-loop-border bg-loop-bg">
                <span className="text-xs font-medium text-loop-text-secondary">文件</span>
                <button
                  onClick={() => setShowFileTree(false)}
                  className="p-0.5 hover:bg-loop-hover-bg rounded text-loop-text-secondary"
                  title="隐藏文件树"
                >
                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
              </div>
              <div className="flex-1 overflow-hidden">
                <FileTree
                  projectPath={currentProject.path}
                  onFileSelect={(path, content) => setOpenFile({ path, content })}
                />
              </div>
            </div>
          )}

          {/* 展开文件树按钮 */}
          {!showFileTree && currentProject && (
            <button
              onClick={() => setShowFileTree(true)}
              className="absolute left-0 top-1/2 -translate-y-1/2 z-20 p-1.5 bg-white dark:bg-neutral-800 border border-loop-border rounded-r shadow-sm hover:bg-neutral-50 dark:hover:bg-neutral-700"
              title="显示文件树"
            >
              <svg className="w-4 h-4 text-loop-text-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          )}

          {/* 主区域（画布 + 编辑器） */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* 画布区域 */}
            <div className={`flex-1 transition-all duration-300 ${rightPanelOpen ? 'mr-[400px]' : ''}`}>
              {currentProject ? (
                <FlowCanvas onDesignTeam={() => setShowAIDesign(true)} showFileTree={showFileTree} />
              ) : (
                <div className="h-full flex items-center justify-center">
                  <div className="text-center">
                    <svg className="w-16 h-16 mx-auto mb-4 text-loop-text-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                      <path d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                    </svg>
                    <h2 className="text-lg font-medium text-loop-text mb-2">{t('app.welcome.title')}</h2>
                    <p className="text-sm text-loop-text-secondary mb-4">{t('app.welcome.desc')}</p>
                    <button 
                      onClick={() => setShowNewProject(true)}
                      className="px-4 py-2 bg-loop-primary text-white rounded-lg hover:bg-loop-primary-hover transition-colors"
                    >
                      {t('app.welcome.newProject')}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 编辑器面板（底部） */}
            {openFile && (
              <div className={`h-64 border-t border-loop-border bg-loop-panel transition-all duration-300 ${rightPanelOpen ? 'mr-[400px]' : ''}`}>
                <div className="flex items-center justify-between px-3 py-1 border-b border-loop-border bg-loop-bg">
                  <span className="text-xs font-medium text-loop-text-secondary truncate">
                    {openFile.path.split(/[\\/]/).pop()}
                  </span>
                  <button
                    onClick={() => setOpenFile(null)}
                    className="p-0.5 hover:bg-loop-hover-bg rounded text-loop-text-secondary"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
                <div className="h-[calc(100%-28px)]">
                  <CodeEditor
                    filePath={openFile.path}
                    content={openFile.content}
                    readOnly={true}
                  />
                </div>
              </div>
            )}
          </div>
          
          {/* 右侧面板 */}
          {rightPanelOpen && selectedAgent && currentProject && (
            <div className="fixed right-0 top-0 h-full w-[400px] border-l border-loop-border bg-loop-panel flex flex-col z-10">
              {/* 标签页切换 */}
              <div className="flex border-b border-loop-border">
                <button
                  onClick={() => setRightPanelTab('chat')}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${rightPanelTab === 'chat' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50 dark:bg-blue-900/20' : 'text-loop-text-secondary hover:text-neutral-700'}`}
                >
                  对话
                </button>
                <button
                  onClick={() => setRightPanelTab('browser')}
                  className={`flex-1 py-2 text-xs font-medium transition-colors ${rightPanelTab === 'browser' ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50 dark:bg-blue-900/20' : 'text-loop-text-secondary hover:text-neutral-700'}`}
                >
                  浏览器
                </button>
              </div>
              {/* 面板内容 */}
              <div className="flex-1 overflow-hidden">
                {rightPanelTab === 'chat' ? <ChatPanel /> : <BrowserPanel />}
              </div>
            </div>
          )}
        </div>
      </Layout>
      
      {/* 环境引导安装弹窗 */}
      <OnboardingGuide />
    </div>
  )
}

export default App
