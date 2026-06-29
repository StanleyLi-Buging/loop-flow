import React from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { loopOrchestrator } from '../hooks/useLoopEngine'

const PermissionModal: React.FC = () => {
  const { t } = useI18n()
  const { pendingPermission, setPermissionModal } = useStore()

  const handleAllow = () => {
    loopOrchestrator.approve(true)
    setPermissionModal(false)
  }

  const handleDeny = () => {
    loopOrchestrator.approve(false)
    setPermissionModal(false)
  }

  const getPermissionTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      readFile: '读取文件',
      writeFile: '写入文件',
      executeCode: '执行代码',
      installDependency: '安装依赖',
      networkAccess: '网络访问',
      systemPathAccess: '访问系统路径',
      dangerousOperation: '执行危险操作'
    }
    return labels[type] || type
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="text-center mb-4">
          <svg className="w-10 h-10 mx-auto mb-2 text-yellow-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
          </svg>
          <h2 className="text-lg font-semibold text-loop-text">{t('permission.title')}</h2>
        </div>

        <div className="bg-gray-50 rounded-lg p-4 mb-4">
          <div className="text-sm font-medium text-loop-text mb-1">
            {pendingPermission ? getPermissionTypeLabel(pendingPermission.type) : t('permission.unknown')}
          </div>
          <p className="text-sm text-loop-text-secondary">
            {pendingPermission?.description || t('permission.aiRequest')}
          </p>
          {pendingPermission?.operation && (
            <div className="mt-2 p-2 bg-white rounded border text-xs font-mono text-gray-600">
              {pendingPermission.operation}
            </div>
          )}
        </div>

        <div className="flex gap-3">
          <button
            onClick={handleDeny}
            className="flex-1 py-2 border rounded-lg text-sm hover:bg-gray-50"
          >
            {t('permission.deny')}
          </button>
          <button
            onClick={handleAllow}
            className="flex-1 py-2 bg-loop-primary text-white rounded-lg text-sm hover:bg-loop-primary-hover"
          >
            {t('permission.allow')}
          </button>
        </div>
      </div>
    </div>
  )
}

export default PermissionModal
