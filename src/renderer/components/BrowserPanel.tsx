import React, { useEffect, useState, useCallback } from 'react'
import { useStore } from '../store'
import { Globe, RefreshCw, MonitorX, Camera } from 'lucide-react'
import { useI18n } from '../i18n'

/**
 * BrowserPanel - 浏览器自动化面板
 * 显示当前浏览器页面截图、URL 等信息
 */
const BrowserPanel: React.FC = () => {
  const { t } = useI18n()
  const { browserUrl, browserScreenshot, browserAvailable, browserLoading, setBrowserUrl, setBrowserScreenshot, setBrowserAvailable, setBrowserLoading } = useStore()
  const [checkStatus, setCheckStatus] = useState<'unchecked' | 'checking' | 'available' | 'unavailable'>('unchecked')
  
  // 检查 WebBridge 可用性
  const checkAvailability = useCallback(async () => {
    setCheckStatus('checking')
    try {
      const available = await window.electronAPI.browserCheck()
      setBrowserAvailable(available)
      setCheckStatus(available ? 'available' : 'unavailable')
    } catch {
      setBrowserAvailable(false)
      setCheckStatus('unavailable')
    }
  }, [setBrowserAvailable])
  
  // 手动截图
  const takeScreenshot = useCallback(async () => {
    if (!browserAvailable) return
    setBrowserLoading(true)
    try {
      const result = await window.electronAPI.browserScreenshot()
      if (result.success && result.base64) {
        setBrowserScreenshot(result.base64)
      }
    } finally {
      setBrowserLoading(false)
    }
  }, [browserAvailable, setBrowserScreenshot, setBrowserLoading])
  
  // 组件挂载时检查 WebBridge
  useEffect(() => {
    checkAvailability()
  }, [checkAvailability])
  
  if (checkStatus === 'unchecked' || checkStatus === 'checking') {
    return (
      <div className="h-full flex flex-col items-center justify-center text-loop-text-secondary">
        <RefreshCw className="w-6 h-6 animate-spin mb-2" />
        <span className="text-sm">{t('browser.checking')}</span>
      </div>
    )
  }
  
  if (checkStatus === 'unavailable') {
    return (
      <div className="h-full flex flex-col items-center justify-center text-loop-text-secondary p-4">
        <MonitorX className="w-8 h-8 mb-3" />
        <span className="text-sm font-medium mb-1">{t('browser.unavailable')}</span>
        <span className="text-xs text-center mb-3">{t('browser.unavailableDesc')}</span>
        <button
          onClick={checkAvailability}
          className="px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors"
        >
          {t('browser.recheck')}
        </button>
      </div>
    )
  }
  
  return (
    <div className="h-full flex flex-col">
      {/* URL 栏 */}
      <div className="flex items-center gap-2 p-2 border-b border-loop-border bg-loop-bg">
        <Globe className="w-4 h-4 text-loop-text-secondary flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <span className="text-xs text-loop-text-secondary truncate block">
            {browserUrl || t('browser.notNavigated')}
          </span>
        </div>
        <button
          onClick={takeScreenshot}
          disabled={browserLoading}
          className="p-1 hover:bg-loop-hover-bg rounded transition-colors disabled:opacity-50"
          title={t('browser.screenshot')}
        >
          <Camera className="w-4 h-4 text-loop-text-secondary" />
        </button>
        <button
          onClick={checkAvailability}
          className="p-1 hover:bg-loop-hover-bg rounded transition-colors"
          title={t('browser.refresh')}
        >
          <RefreshCw className="w-4 h-4 text-loop-text-secondary" />
        </button>
      </div>
      
      {/* 截图区域 */}
      <div className="flex-1 overflow-auto p-2">
        {browserLoading ? (
          <div className="h-full flex items-center justify-center text-loop-text-secondary">
            <RefreshCw className="w-5 h-5 animate-spin" />
          </div>
        ) : browserScreenshot ? (
          <img
            src={`data:image/png;base64,${browserScreenshot}`}
            alt="浏览器截图"
            className="w-full rounded-lg border border-loop-border"
            style={{ objectFit: 'contain' }}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-loop-text-secondary">
            <Camera className="w-8 h-8 mb-2" />
            <span className="text-xs">暂无截图</span>
            <span className="text-xs text-loop-text-secondary mt-1">AI 使用 browser_screenshot 时会自动显示</span>
          </div>
        )}
      </div>
    </div>
  )
}

export default BrowserPanel
