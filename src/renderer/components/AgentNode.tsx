import React, { useState } from 'react'
import { Handle, Position, NodeProps } from 'reactflow'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import type { AgentConfig } from '@loop-types'

const AgentNode: React.FC<NodeProps<AgentConfig>> = ({ data, selected }) => {
  const { t } = useI18n()
  const { isRunning, activeAgentIds, agents, removeAgent, updateAgent, settings } = useStore()
  const isActive = activeAgentIds.includes(data.id)
  const [showMenu, setShowMenu] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [editName, setEditName] = useState(data.name)
  const [editDesc, setEditDesc] = useState(data.description || '')
  const [editProviderId, setEditProviderId] = useState(data.apiKeyId || '')
  
  const availableProviders = settings.providers || []
  const currentProvider = availableProviders.find(p => p.id === data.apiKeyId)
  const currentProviderName = currentProvider?.name || t('agent.defaultModel')
  
  const getRoleColor = () => {
    switch (data.role) {
      case 'director': return 'border-blue-500 bg-blue-50'
      case 'worker': return 'border-green-500 bg-green-50'
      case 'reviewer': return 'border-yellow-500 bg-yellow-50'
      default: return 'border-gray-300 bg-white'
    }
  }
  
  const getRoleIcon = () => {
    switch (data.role) {
      case 'director':
        return (
          <svg className="w-5 h-5 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        )
      case 'worker':
        return (
          <svg className="w-5 h-5 text-green-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 17.25v1.007a3 3 0 01-.879-2.122 7.964 7.964 0 008.879 1.122 4.99 4.99 0 00-8.879-1.122 3 3 0 01-2.879 2.122v-1.007zM15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        )
      case 'reviewer':
        return (
          <svg className="w-5 h-5 text-yellow-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z" />
          </svg>
        )
      default:
        return (
          <svg className="w-5 h-5 text-loop-text-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z" />
          </svg>
        )
    }
  }
  
  const handleSave = () => {
    updateAgent(data.id, { name: editName, description: editDesc, apiKeyId: editProviderId || null })
    setIsEditing(false)
  }
  
  const handleDelete = () => {
    if (confirm(t('agent.deleteConfirm').replace('{name}', data.name))) {
      removeAgent(data.id)
    }
  }
  
  if (isEditing) {
    return (
      <div className="agent-node border-loop-primary bg-white ring-2 ring-loop-primary shadow-lg p-3 min-w-[200px]">
        <div className="space-y-2">
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="w-full px-2 py-1 text-sm border rounded"
            placeholder={t('agent.roleName')}
          />
          <textarea
            value={editDesc}
            onChange={(e) => setEditDesc(e.target.value)}
            className="w-full px-2 py-1 text-sm border rounded resize-none"
            rows={2}
            placeholder={t('agent.roleDesc')}
          />
          {/* 模型选择 */}
          <select
            value={editProviderId}
            onChange={(e) => setEditProviderId(e.target.value)}
            className="w-full px-2 py-1 text-sm border rounded bg-white"
          >
            <option value="">{t('agent.defaultModel')}</option>
            {availableProviders.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
          <div className="flex gap-2">
            <button onClick={handleSave} className="flex-1 px-2 py-1 bg-loop-primary text-white rounded text-xs">{t('agent.save')}</button>
            <button onClick={() => setIsEditing(false)} className="flex-1 px-2 py-1 border rounded text-xs">{t('agent.cancel')}</button>
          </div>
        </div>
      </div>
    )
  }
  
  return (
    <div 
      className={`agent-node ${getRoleColor()} ${selected ? 'ring-2 ring-loop-primary shadow-lg' : ''} ${isActive ? 'animate-pulse-slow' : ''} relative`}
      onMouseEnter={() => setShowMenu(true)}
      onMouseLeave={() => setShowMenu(false)}
    >
      <Handle type="target" position={Position.Top} className="!w-3 !h-3 !bg-gray-400" />
      
      {/* 操作菜单 */}
      {showMenu && !isRunning && (
        <div className="absolute -top-7 right-0 flex gap-1 bg-loop-panel shadow-md rounded-lg border p-0.5 z-20">
          <button 
            onClick={(e) => { e.stopPropagation(); setIsEditing(true) }}
            className="p-1 hover:bg-loop-bg rounded text-loop-text-secondary"
            title={t('agent.edit')}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
            </svg>
          </button>
          <button 
            onClick={(e) => { e.stopPropagation(); handleDelete() }}
            className="p-1 hover:bg-red-50 rounded text-red-500"
            title={t('agent.delete')}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.018-.621-1.985-1.587-2.35a32.97 32.97 0 00-8.381 0C8.587 3.813 8 4.78 8 5.796v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
            </svg>
          </button>
        </div>
      )}
      
      <div className="p-3 min-w-[160px]">
        <div className="flex items-center gap-2 mb-1">
          {getRoleIcon()}
          <span className="font-medium text-sm text-loop-text">{data.name}</span>
          {isActive && isRunning && (
            <svg className="w-4 h-4 text-loop-primary animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          )}
        </div>
        <p className="text-xs text-loop-text-secondary line-clamp-2">{data.description || data.role}</p>
        {/* 显示当前使用的模型 */}
        <p className="text-[10px] text-loop-text-secondary mt-1 truncate relative z-10" title={currentProviderName}>
          {currentProviderName}
        </p>
      </div>
      
      <Handle type="source" position={Position.Bottom} className="!w-3 !h-3 !bg-gray-400 z-0" />
    </div>
  )
}

export default AgentNode
