import React, { useState, useCallback, useEffect } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'
import { PermissionSettings } from '@loop-types'
import { PROVIDER_CONFIGS, PROVIDER_OPTIONS, getProviderConfig, getProviderModels } from '../data/ai-providers'

interface SettingsPanelProps {
  onClose: () => void
}

const SettingsPanel: React.FC<SettingsPanelProps> = ({ onClose }) => {
  const { settings, updateSettings, theme, setTheme } = useStore()
  const { t } = useI18n()
  const [activeTab, setActiveTab] = useState<'api' | 'permissions' | 'loop' | 'security' | 'advanced'>('api')
  const [showApiKey, setShowApiKey] = useState<Record<string, boolean>>({})
  const [passwordInput, setPasswordInput] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [testResults, setTestResults] = useState<Record<string, { status: 'idle' | 'testing' | 'success' | 'error'; message: string }>>({})
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  // 自动保存（防抖）
  const autoSave = useCallback(async (settingsToSave?: any) => {
    const data = settingsToSave || settings
    setSaveStatus('saving')
    try {
      await window.electronAPI.saveSettings(data)
      setSaveStatus('saved')
      setTimeout(() => setSaveStatus('idle'), 2000)
    } catch (err) {
      console.error('自动保存失败:', err)
      setSaveStatus('error')
    }
  }, [settings])

  // 当 settings 变化时自动保存
  useEffect(() => {
    const timer = setTimeout(() => {
      autoSave()
    }, 1000)
    return () => clearTimeout(timer)
  }, [settings, autoSave])

  const permissionLabels: Record<keyof PermissionSettings, string> = {
    readFile: t('permission.readFile'),
    writeFile: t('permission.writeFile'),
    executeCode: t('permission.executeCode'),
    installDependency: t('permission.installDependency'),
    networkAccess: t('permission.networkAccess'),
    systemPathAccess: t('permission.systemPathAccess'),
    dangerousOperation: t('permission.dangerousOperation')
  }

  const permissionDescriptions: Record<keyof PermissionSettings, string> = {
    readFile: t('permission.desc.readFile'),
    writeFile: t('permission.desc.writeFile'),
    executeCode: t('permission.desc.executeCode'),
    installDependency: t('permission.desc.installDependency'),
    networkAccess: t('permission.desc.networkAccess'),
    systemPathAccess: t('permission.desc.systemPathAccess'),
    dangerousOperation: t('permission.desc.dangerousOperation')
  }

  const handleSetDefaultProvider = (id: string) => {
    updateSettings({ defaultProvider: id })
    const updated = settings.providers.map(p => ({
      ...p,
      isDefault: p.id === id
    }))
    updateSettings({ providers: updated })
  }

  const handleAddProvider = (providerId: string = 'kimi') => {
    const config = getProviderConfig(providerId)
    if (!config) return
    const newProvider = {
      id: `provider-${Date.now()}`,
      name: config.nameCn,
      provider: config.id as any,
      baseUrl: config.baseUrl,
      apiKey: '',
      model: config.defaultModel,
      isDefault: settings.providers.length === 0
    }
    updateSettings({ providers: [...settings.providers, newProvider] })
  }

  const handleUpdateProvider = (id: string, updates: any) => {
    const updated = settings.providers.map(p => p.id === id ? { ...p, ...updates } : p)
    updateSettings({ providers: updated })
  }

  const handleProviderChange = (providerId: string, providerValue: string) => {
    const config = getProviderConfig(providerValue)
    if (!config) return
    handleUpdateProvider(providerId, {
      provider: config.id,
      baseUrl: config.baseUrl,
      model: config.defaultModel
    })
  }

  const handleRemoveProvider = (id: string) => {
    const updated = settings.providers.filter(p => p.id !== id)
    updateSettings({ providers: updated })
  }

  const handleToggleApiKeyVisibility = async (providerId: string) => {
    if (!showApiKey[providerId]) {
      if (!passwordInput) {
        setPasswordError(t('password.enterPassword'))
        return
      }
      const valid = await window.electronAPI.verifyPassword(passwordInput)
      if (!valid) {
        setPasswordError(t('password.wrongPassword'))
        return
      }
      setPasswordError('')
    }
    setShowApiKey(prev => ({ ...prev, [providerId]: !prev[providerId] }))
  }

  const handleTestConnection = async (providerId: string) => {
    setTestResults(prev => ({
      ...prev,
      [providerId]: { status: 'testing', message: t('settings.testing') }
    }))
    try {
      const result = await window.electronAPI.testApiConnection(providerId)
      setTestResults(prev => ({
        ...prev,
        [providerId]: { status: result.success ? 'success' : 'error', message: result.message }
      }))
    } catch (err: any) {
      setTestResults(prev => ({
        ...prev,
        [providerId]: { status: 'error', message: err.message || t('settings.testFailed') }
      }))
    }
  }

  const handleResetPassword = async () => {
    if (!confirm(t('settings.resetPasswordConfirm'))) return
    const confirmText = prompt('请输入 "RESET" 以确认重置操作（这将清空所有已保存的 API Key）：')
    if (confirmText !== 'RESET') return
    await window.electronAPI.resetPassword('RESET')
    updateSettings({ hasPassword: false, providers: [] })
    alert(t('settings.resetPasswordSuccess'))
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-loop-panel rounded-xl shadow-xl w-full max-w-2xl h-[80vh] flex flex-col overflow-hidden">
        {/* 头部 */}
        <div className="flex items-center justify-between px-6 py-4 border-b">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-loop-text">{t('settings.title')}</h2>
            {saveStatus === 'saving' && (
              <span className="text-xs text-loop-text-secondary">{t('settings.saving')}</span>
            )}
            {saveStatus === 'saved' && (
              <span className="text-xs text-green-600">{t('settings.saved')}</span>
            )}
            {saveStatus === 'error' && (
              <span className="text-xs text-red-500">{t('settings.saveError')}</span>
            )}
          </div>
          <button onClick={onClose} className="text-loop-text-secondary hover:text-loop-text">
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* 左侧标签 */}
          <div className="w-48 border-r bg-loop-sidebar p-2 space-y-1">
            <button
              onClick={() => setActiveTab('api')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm ${activeTab === 'api' ? 'bg-loop-panel shadow-sm font-medium text-loop-text' : 'text-loop-text-secondary hover:bg-loop-hover-bg'}`}
            >
              {t('settings.apiKeys')}
            </button>
            <button
              onClick={() => setActiveTab('permissions')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm ${activeTab === 'permissions' ? 'bg-loop-panel shadow-sm font-medium text-loop-text' : 'text-loop-text-secondary hover:bg-loop-hover-bg'}`}
            >
              {t('settings.permissions')}
            </button>
            <button
              onClick={() => setActiveTab('loop')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm ${activeTab === 'loop' ? 'bg-loop-panel shadow-sm font-medium text-loop-text' : 'text-loop-text-secondary hover:bg-loop-hover-bg'}`}
            >
              {t('settings.loop')}
            </button>
            <button
              onClick={() => setActiveTab('security')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm ${activeTab === 'security' ? 'bg-loop-panel shadow-sm font-medium text-loop-text' : 'text-loop-text-secondary hover:bg-loop-hover-bg'}`}
            >
              {t('settings.security')}
            </button>
            <button
              onClick={() => setActiveTab('advanced')}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm ${activeTab === 'advanced' ? 'bg-loop-panel shadow-sm font-medium text-loop-text' : 'text-loop-text-secondary hover:bg-loop-hover-bg'}`}
            >
              {t('settings.advanced')}
            </button>
          </div>

          {/* 右侧内容 */}
          <div className="flex-1 overflow-y-auto p-6 bg-loop-bg">
            {activeTab === 'api' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-medium text-loop-text">{t('settings.apiProvider')}</h3>
                  <div className="flex gap-2">
                    <select
                      onChange={(e) => { if (e.target.value) { handleAddProvider(e.target.value); e.target.value = '' } }}
                      className="px-2 py-1.5 border rounded text-sm"
                      defaultValue=""
                    >
                      <option value="" disabled>{t('settings.addProvider')}</option>
                      {PROVIDER_OPTIONS.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.description})</option>
                      ))}
                    </select>
                  </div>
                </div>

                {settings.providers.length === 0 && (
                  <div className="text-center py-8 text-sm text-loop-text-secondary">{t('settings.noApiKey')}</div>
                )}

                {settings.providers.map((provider) => {
                  const models = getProviderModels(provider.provider)
                  return (
                    <div key={provider.id} className="border rounded-lg p-4 space-y-3 bg-loop-panel">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={provider.name}
                          onChange={(e) => handleUpdateProvider(provider.id, { name: e.target.value })}
                          className="flex-1 px-2 py-1 border rounded text-sm font-medium bg-loop-input-bg text-loop-text"
                          placeholder={t('common.name')}
                        />
                        <button
                          onClick={() => handleSetDefaultProvider(provider.id)}
                          className={`text-xs px-2 py-1 rounded border ${
                            settings.defaultProvider === provider.id
                              ? 'bg-loop-primary text-white border-loop-primary'
                              : 'bg-loop-panel text-loop-text-secondary border-loop-border hover:border-loop-primary'
                          }`}
                        >
                          {settings.defaultProvider === provider.id ? t('settings.default') : t('settings.setDefault')}
                        </button>
                        <button
                          onClick={() => handleRemoveProvider(provider.id)}
                          className="text-red-500 hover:text-red-600 p-1"
                        >
                          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={provider.provider}
                          onChange={(e) => handleProviderChange(provider.id, e.target.value)}
                          className="px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                        >
                          {PROVIDER_OPTIONS.map(p => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                        <select
                          value={provider.model}
                          onChange={(e) => handleUpdateProvider(provider.id, { model: e.target.value })}
                          className="px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                        >
                          {models.length > 0 ? (
                            models.map(m => (
                              <option key={m.id} value={m.id}>{m.nameCn}</option>
                            ))
                          ) : (
                            <option value={provider.model}>{t('settings.customModel')}</option>
                          )}
                        </select>
                      </div>

                      <input
                        type="text"
                        value={provider.baseUrl}
                        onChange={(e) => handleUpdateProvider(provider.id, { baseUrl: e.target.value })}
                        className="w-full px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                        placeholder="Base URL"
                      />

                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <input
                            type={showApiKey[provider.id] ? 'text' : 'password'}
                            value={provider.apiKey}
                            onChange={(e) => handleUpdateProvider(provider.id, { apiKey: e.target.value })}
                            className="w-full px-2 py-1.5 border rounded text-sm pr-10 bg-loop-input-bg text-loop-text"
                            placeholder="API Key"
                          />
                          <button
                            onClick={() => handleToggleApiKeyVisibility(provider.id)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-loop-text-secondary hover:text-loop-text"
                          >
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              {showApiKey[provider.id] ? (
                                <path d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178zM15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              ) : (
                                <path d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                              )}
                            </svg>
                          </button>
                        </div>
                        <button
                          onClick={() => handleTestConnection(provider.id)}
                          disabled={testResults[provider.id]?.status === 'testing'}
                          className="px-3 py-1.5 border rounded text-sm hover:bg-loop-hover-bg disabled:opacity-50 flex items-center gap-1 text-loop-text"
                        >
                          {testResults[provider.id]?.status === 'testing' ? (
                            <>
                              <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                              </svg>
                              {t('settings.testing')}
                            </>
                          ) : testResults[provider.id]?.status === 'success' ? (
                            <span className="text-green-600">{t('settings.connectionSuccess')}</span>
                          ) : testResults[provider.id]?.status === 'error' ? (
                            <span className="text-red-600">{t('settings.connectionFailed')}</span>
                          ) : (
                            <span>{t('settings.testConnection')}</span>
                          )}
                        </button>
                      </div>
                      {testResults[provider.id]?.status === 'error' && (
                        <p className="text-xs text-red-500 mt-1">{testResults[provider.id]?.message}</p>
                      )}
                      {testResults[provider.id]?.status === 'success' && (
                        <p className="text-xs text-green-600 mt-1">{testResults[provider.id]?.message}</p>
                      )}
                    </div>
                  )
                })}

                {passwordError && (
                  <p className="text-sm text-red-500">{passwordError}</p>
                )}
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={t('password.enterPasswordPlaceholder')}
                  className="w-full px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                />
              </div>
            )}

            {activeTab === 'permissions' && (
              <div className="space-y-4">
                <h3 className="font-medium text-loop-text">{t('settings.permissionSettings')}</h3>
                <p className="text-sm text-loop-text-secondary">{t('settings.permissionDesc')}</p>

                {(Object.keys(settings.permissions) as Array<keyof PermissionSettings>).map((key) => (
                  <div key={String(key)} className="border rounded-lg p-4 bg-loop-panel">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium text-sm text-loop-text">{permissionLabels[key]}</span>
                      <div className="flex gap-1 bg-loop-bg rounded-lg p-0.5">
                        {(['allow', 'ask', 'deny'] as const).map((level) => (
                          <button
                            key={level}
                            onClick={() => {
                              const updated = { ...settings.permissions, [key]: level }
                              updateSettings({ permissions: updated })
                            }}
                            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                              settings.permissions[key] === level
                                ? 'bg-loop-panel shadow-sm text-loop-primary'
                                : 'text-loop-text-secondary hover:text-loop-text'
                            }`}
                          >
                            {level === 'allow' ? t('permission.allow') : level === 'ask' ? t('permission.ask') : t('permission.deny')}
                          </button>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-loop-text-secondary">{permissionDescriptions[key]}</p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'loop' && (
              <div className="space-y-4">
                <h3 className="font-medium text-loop-text">{t('settings.loopControl')}</h3>

                <div className="border rounded-lg p-4 space-y-3 bg-loop-panel">
                  <div>
                    <label className="block text-sm font-medium text-loop-text mb-1">{t('settings.controlMode')}</label>
                    <select
                      value={settings.controlMode}
                      onChange={(e) => updateSettings({ controlMode: e.target.value as any })}
                      className="w-full px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                    >
                      <option value="manual">{t('settings.controlMode.manual')}</option>
                      <option value="semi-auto">{t('settings.controlMode.semiAuto')}</option>
                      <option value="full-auto">{t('settings.controlMode.fullAuto')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-loop-text mb-1">{t('settings.upgradeMode')}</label>
                    <select
                      value={settings.upgradeMode}
                      onChange={(e) => updateSettings({ upgradeMode: e.target.value as any })}
                      className="w-full px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                    >
                      <option value="semi-auto">{t('settings.upgradeMode.semiAuto')}</option>
                      <option value="full-auto">{t('settings.controlMode.fullAuto')}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-loop-text mb-1">{t('settings.failThreshold')}</label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={settings.failThreshold}
                      onChange={(e) => updateSettings({ failThreshold: parseInt(e.target.value) || 3 })}
                      className="w-full px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                    />
                    <p className="text-xs text-loop-text-secondary mt-1">{t('settings.failThresholdDesc')}</p>
                  </div>
                </div>

                {/* 主题切换 */}
                <h3 className="font-medium text-loop-text">外观</h3>
                <div className="border rounded-lg p-4 space-y-3 bg-loop-panel">
                  <div>
                    <label className="block text-sm font-medium text-loop-text mb-1">主题</label>
                    <select
                      value={theme}
                      onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}
                      className="w-full px-2 py-1.5 border rounded text-sm bg-loop-input-bg text-loop-text"
                    >
                      <option value="light">浅色</option>
                      <option value="dark">深色</option>
                      <option value="system">跟随系统</option>
                    </select>
                    <p className="text-xs text-loop-text-secondary mt-1">选择应用界面主题，深色模式适合夜间使用</p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'security' && (
              <div className="space-y-4">
                <h3 className="font-medium text-loop-text">{t('settings.securitySettings')}</h3>

                <div className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-loop-text">{t('password.status')}</p>
                      <p className="text-xs text-loop-text-secondary">
                        {settings.hasPassword ? t('password.set') : t('password.notSet')}
                      </p>
                    </div>
                  </div>

                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                    <div className="flex items-center gap-2 text-yellow-800">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                      </svg>
                      <span className="text-sm font-medium">{t('settings.resetPasswordWarning')}</span>
                    </div>
                    <p className="text-xs text-yellow-700 mt-1 ml-6">{t('settings.resetPasswordDesc')}</p>
                  </div>

                  <button
                    onClick={handleResetPassword}
                    className="w-full py-2 border border-red-300 text-red-600 rounded-lg text-sm hover:bg-red-50 transition-colors"
                  >
                    {t('settings.resetPassword')}
                  </button>
                </div>
              </div>
            )}
            
            {activeTab === 'advanced' && (
              <div className="space-y-4">
                <h3 className="font-medium text-loop-text">{t('settings.advancedSettings')}</h3>
                
                {/* 语言切换 */}
                <div className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-loop-text">{t('settings.language')}</p>
                      <p className="text-xs text-loop-text-secondary">
                        {t('settings.language.desc')}
                      </p>
                    </div>
                    <select
                      value={settings.language || 'zh-CN'}
                      onChange={(e) => {
                        const newLang = e.target.value as 'zh-CN' | 'en-US'
                        const newSettings = { ...settings, language: newLang }
                        updateSettings({ language: newLang })
                        autoSave(newSettings)
                      }}
                      className="text-sm border border-loop-border rounded-md px-2 py-1 bg-loop-panel"
                    >
                      <option value="zh-CN">{t('settings.language.zh')}</option>
                      <option value="en-US">English</option>
                    </select>
                  </div>
                </div>

                {/* Docker 沙箱 */}
                <div className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-loop-text">{t('settings.docker')}</p>
                      <p className="text-xs text-loop-text-secondary">
                        {t('settings.docker.desc')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-loop-text-secondary">
                        {settings.dockerSandbox?.enabled ? (settings.language === 'en-US' ? 'Enabled' : '已开启') : (settings.language === 'en-US' ? 'Disabled' : '已关闭')}
                      </span>
                      <button
                        onClick={() => {
                          updateSettings({
                            dockerSandbox: {
                              enabled: !settings.dockerSandbox?.enabled,
                              image: settings.dockerSandbox?.image || 'loop-sandbox:latest'
                            }
                          })
                        }}
                        className={`relative w-11 h-6 rounded-full transition-colors ${settings.dockerSandbox?.enabled ? 'bg-blue-600' : 'bg-neutral-300'}`}
                      >
                        <span className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${settings.dockerSandbox?.enabled ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>
                  
                  {settings.dockerSandbox?.enabled && (
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <p className="text-xs text-blue-700">
                        {settings.language === 'en-US' 
                          ? 'When enabled, AI code will run in Docker containers first. Falls back to local execution if Docker is unavailable.'
                          : '开启后，AI 执行代码将优先在 Docker 容器中运行。如果 Docker 不可用，会自动回退到本地执行。'}
                      </p>
                      <button
                        onClick={async () => {
                          try {
                            const result = await window.electronAPI.dockerBuildImage()
                            alert(result.message)
                          } catch (err: any) {
                            alert(err.message || t('settings.buildFailed'))
                          }
                        }}
                        className="mt-2 text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-md transition-colors"
                      >
                        {t('settings.docker.build')}
                      </button>
                    </div>
                  )}
                </div>
                
                {/* WebBridge 状态 */}
                <div className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-loop-text">{t('settings.webbridge')}</p>
                      <p className="text-xs text-loop-text-secondary">
                        {t('settings.webbridge.desc')}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const available = await window.electronAPI.browserCheck()
                          alert(available ? 'WebBridge ready' : 'WebBridge not installed or not running')
                        } catch {
                          alert('Check failed')
                        }
                      }}
                      className="text-xs text-blue-600 hover:text-blue-700"
                    >
                      {t('settings.webbridge.check')}
                    </button>
                  </div>
                </div>

                {/* GitHub 反馈 */}
                <div className="border rounded-lg p-4 space-y-3">
                  <div>
                    <p className="text-sm font-medium text-loop-text">{t('settings.github')}</p>
                    <p className="text-xs text-loop-text-secondary">
                      {t('settings.github.desc')}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <div className="w-full text-sm border border-loop-border rounded-md px-3 py-2 bg-loop-bg text-loop-text-secondary truncate">
                      https://github.com/StanleyLi-Bugging/loop-flow
                    </div>
                    <button
                      onClick={() => {
                        const repo = 'https://github.com/StanleyLi-Bugging/loop-flow'
                        const title = encodeURIComponent('[Feedback] ')
                        const body = encodeURIComponent('## Description\n\n## Steps to Reproduce\n\n## Expected Result\n\n## Actual Result\n\n## Environment\n- LoopFlow version:\n- OS:\n- AI model:')
                        const url = `${repo}/issues/new?title=${title}&body=${body}`
                        window.electronAPI.openExternal(url)
                      }}
                      className="w-full text-xs bg-neutral-800 hover:bg-neutral-900 text-white px-3 py-2 rounded-md transition-colors"
                    >
                      {t('settings.github.open')}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default SettingsPanel
