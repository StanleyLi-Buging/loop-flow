import React, { useState } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'


interface NewProjectModalProps {
  onClose: () => void
}

const NewProjectModal: React.FC<NewProjectModalProps> = ({ onClose }) => {
  const [name, setName] = useState('')
  const [folderPath, setFolderPath] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { t } = useI18n()
  const { addProject, setCurrentProject } = useStore()


  const handleCreate = async () => {
    if (!name.trim()) {
      setError(t('newProject.nameRequired'))
      return
    }

    setLoading(true)
    setError('')

    try {
      const project = await window.electronAPI.createProject(name.trim(), folderPath)
      
      addProject({
        id: project.id,
        name: project.name,
        path: project.path
      })
      
      setCurrentProject({
        ...project,
        name: project.name
      })
      
      // 清空所有项目相关状态，确保新项目从零开始
      useStore.setState({
        agents: [],
        edges: [],
        acceptanceCriteria: [],
        messages: [],
        iteration: 0,
        failCount: 0,
        isRunning: false,
        isPaused: false,
        activeAgentIds: [],
        logs: [],
        selectedAgent: null,
        rightPanelOpen: false
      })
      
      onClose()
    } catch (err: any) {
      setError(err.message || t('newProject.createFailed'))
    } finally {
      setLoading(false)
    }
  }

  const handleSelectFolder = async () => {
    try {
      const selected = await window.electronAPI.selectFolder()
      if (selected) {
        setFolderPath(selected)
      }
    } catch (err) {
      console.error(t('newProject.selectFolderFailed'), err)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-loop-panel rounded-xl shadow-xl w-full max-w-lg p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-loop-text">{t('newProject.title')}</h2>
          <button onClick={onClose} className="text-loop-text-secondary hover:text-loop-text">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-loop-text mb-1">{t('newProject.name')}</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('newProject.namePlaceholder')}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-loop-primary"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-loop-text mb-1">{t('newProject.saveLocation')}</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={folderPath || t('newProject.defaultDocDir')}
                readOnly
                className="flex-1 px-3 py-2 border rounded-lg text-sm bg-loop-bg text-loop-text-secondary"
              />
              <button 
                onClick={handleSelectFolder}
                className="px-3 py-2 border rounded-lg text-sm hover:bg-loop-bg"
              >
                {t('newProject.select')}
              </button>
            </div>
          </div>

          <div className="bg-blue-50 rounded-lg p-3 text-sm text-blue-700">
            <div className="flex items-center gap-2 mb-1">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              <span className="font-medium">{t('newProject.projectStructure')}</span>
            </div>
            <p className="text-blue-600 text-xs ml-6">
              {t('newProject.autoFolders')}
            </p>
          </div>

          {error && (
            <p className="text-sm text-red-500">{error}</p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              onClick={onClose}
              className="flex-1 py-2.5 border rounded-lg text-sm font-medium hover:bg-loop-bg"
            >
              {t('newProject.cancel')}
            </button>
            <button
              onClick={handleCreate}
              disabled={loading}
              className="flex-1 py-2.5 bg-loop-primary text-white rounded-lg text-sm font-medium hover:bg-loop-primary-hover transition-colors disabled:opacity-50"
            >
              {loading ? t('newProject.creating') : t('newProject.create')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default NewProjectModal
