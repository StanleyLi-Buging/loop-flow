import React, { useState, useEffect, useCallback } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { Globe, Box, Download, ExternalLink, RefreshCw, CheckCircle, XCircle, AlertCircle, ChevronRight } from 'lucide-react'

interface SystemStatus {
  docker: boolean
  webbridge: boolean
  dockerImage: boolean
}

/**
 * OnboardingGuide - 环境引导安装组件
 * 检测 Docker 和 Kimi WebBridge 是否安装，未安装时弹出引导
 */
const OnboardingGuide: React.FC = () => {
  const { settings } = useStore()
  const { t } = useI18n()
  const [status, setStatus] = useState<SystemStatus | null>(null)
  const [checking, setChecking] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [buildingImage, setBuildingImage] = useState(false)
  const [buildResult, setBuildResult] = useState<{ success: boolean; message: string } | null>(null)
  const [dismissed, setDismissed] = useState(false)

  const checkSystem = useCallback(async () => {
    setChecking(true)
    setBuildResult(null)
    try {
      const result = await window.electronAPI.systemCheck()
      setStatus(result)
      // 如果有缺失组件且未被用户关闭，则显示引导
      const hasMissing = !result.docker || !result.webbridge
      if (hasMissing && !dismissed) {
        setShowGuide(true)
      }
    } catch (err) {
      console.error('系统检测失败:', err)
    } finally {
      setChecking(false)
    }
  }, [dismissed])

  useEffect(() => {
    // 首次启动 2 秒后检查
    const timer = setTimeout(() => {
      checkSystem()
    }, 2000)
    return () => clearTimeout(timer)
  }, [checkSystem])

  const handleBuildImage = async () => {
    if (!status?.docker) return
    setBuildingImage(true)
    setBuildResult(null)
    try {
      const result = await window.electronAPI.dockerBuildImage()
      setBuildResult(result)
      if (result.success) {
        // 重新检测状态
        const newStatus = await window.electronAPI.systemCheck()
        setStatus(newStatus)
      }
    } catch (err: any) {
      setBuildResult({ success: false, message: err.message || '构建失败' })
    } finally {
      setBuildingImage(false)
    }
  }

  const handleDismiss = () => {
    setShowGuide(false)
    setDismissed(true)
  }

  const openWebBridgeDocs = () => {
    if (window.electronAPI.openExternal) {
      window.electronAPI.openExternal('https://www.kimi.com/zh-cn/features/webbridge')
    } else {
      window.open('https://www.kimi.com/zh-cn/features/webbridge', '_blank')
    }
  }

  const openDockerDownload = () => {
    if (window.electronAPI.openExternal) {
      window.electronAPI.openExternal('https://www.docker.com/products/docker-desktop/')
    } else {
      window.open('https://www.docker.com/products/docker-desktop/', '_blank')
    }
  }

  if (!showGuide || !status) return null

  const allReady = status.docker && status.webbridge && status.dockerImage

  // 如果全部就绪，自动关闭引导
  if (allReady) {
    return null
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-loop-panel rounded-xl shadow-2xl w-[560px] max-w-[90vw] max-h-[85vh] overflow-hidden flex flex-col">
        {/* 标题 */}
        <div className="px-6 py-4 border-b border-loop-border flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">{t('onboarding.title')}</h2>
            <p className="text-xs text-loop-text-secondary mt-0.5">{t('onboarding.subtitle')}</p>
          </div>
          <button
            onClick={handleDismiss}
            className="p-1 hover:bg-loop-hover-bg rounded-lg transition-colors"
          >
            <XCircle className="w-5 h-5 text-loop-text-secondary" />
          </button>
        </div>

        {/* 内容 */}
        <div className="px-6 py-4 overflow-y-auto">
          {/* Docker 状态 */}
          <div className="mb-4 p-4 rounded-lg bg-loop-bg border border-loop-border">
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                {status.docker ? (
                  <CheckCircle className="w-5 h-5 text-green-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-500" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-neutral-900 dark:text-white">Docker 沙箱</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${status.docker ? 'bg-green-100 text-green-700 dark:bg-green-900/30' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30'}`}>
                    {status.docker ? '已安装' : '未安装'}
                  </span>
                </div>
                <p className="text-xs text-loop-text-secondary mt-1">
                  {status.docker
                    ? 'Docker 已就绪。用于安全隔离 AI 代码执行环境。'
                    : '安装 Docker Desktop 后，AI 代码将在隔离容器中运行，更安全。'}
                </p>
                {!status.docker && (
                  <button
                    onClick={openDockerDownload}
                    className="mt-2 flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    下载 Docker Desktop
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
                {status.docker && !status.dockerImage && (
                  <div className="mt-2">
                    <button
                      onClick={handleBuildImage}
                      disabled={buildingImage}
                      className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-md transition-colors"
                    >
                      {buildingImage ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Box className="w-3.5 h-3.5" />
                      )}
                      {buildingImage ? '构建中...' : '一键构建沙箱镜像'}
                    </button>
                    {buildResult && (
                      <p className={`text-xs mt-1.5 ${buildResult.success ? 'text-green-600' : 'text-red-500'}`}>
                        {buildResult.message}
                      </p>
                    )}
                  </div>
                )}
                {status.docker && status.dockerImage && (
                  <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1">
                    <CheckCircle className="w-3 h-3" />
                    沙箱镜像已就绪
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* WebBridge 状态 */}
          <div className="mb-4 p-4 rounded-lg bg-loop-bg border border-loop-border">
            <div className="flex items-start gap-3">
              <div className="mt-0.5">
                {status.webbridge ? (
                  <CheckCircle className="w-5 h-5 text-green-500" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-amber-500" />
                )}
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium text-neutral-900 dark:text-white">Kimi WebBridge</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${status.webbridge ? 'bg-green-100 text-green-700 dark:bg-green-900/30' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30'}`}>
                    {status.webbridge ? '已就绪' : '未安装'}
                  </span>
                </div>
                <p className="text-xs text-loop-text-secondary mt-1">
                  {status.webbridge
                    ? '浏览器自动化已就绪。AI 可以控制浏览器查阅文档、下载依赖。'
                    : '安装后，AI 可以控制浏览器自动查阅文档、搜索问题、下载依赖。'}
                </p>
                {!status.webbridge && (
                  <button
                    onClick={openWebBridgeDocs}
                    className="mt-2 flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    查看安装指南
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 说明 */}
          <div className="text-xs text-loop-text-secondary bg-loop-bg p-3 rounded-lg">
            <p className="flex items-center gap-1.5">
              <ChevronRight className="w-3 h-3" />
              以上组件均为可选安装，不安装不会影响软件基本功能
            </p>
            <p className="flex items-center gap-1.5 mt-1">
              <ChevronRight className="w-3 h-3" />
              安装后可在 设置 → 高级 中随时开启或关闭
            </p>
          </div>
        </div>

        {/* 底部按钮 */}
        <div className="px-6 py-3 border-t border-loop-border flex items-center justify-between bg-loop-bg">
          <button
            onClick={checkSystem}
            disabled={checking}
            className="flex items-center gap-1.5 text-xs text-loop-text-secondary hover:text-loop-text transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            重新检测
          </button>
          <button
            onClick={handleDismiss}
            className="px-4 py-2 text-xs bg-loop-hover-bg hover:bg-loop-border text-loop-text rounded-lg transition-colors"
          >
            稍后再说
          </button>
        </div>
      </div>
    </div>
  )
}

export default OnboardingGuide
