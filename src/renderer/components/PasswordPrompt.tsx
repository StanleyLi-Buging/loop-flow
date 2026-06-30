import React, { useState } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'

const PasswordPrompt: React.FC = () => {
  const { t } = useI18n()
  const { passwordPromptCallback, setPasswordPrompt } = useStore()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    if (!password.trim()) {
      setError(t('password.enterPassword'))
      return
    }

    try {
      const valid = await window.electronAPI.verifyPassword(password)
      if (valid) {
        passwordPromptCallback?.(true)
        setPasswordPrompt(false)
      } else {
        setError(t('password.wrongPassword'))
      }
    } catch (err) {
      setError(t('password.verifyFailed'))
    }
  }

  const handleCancel = () => {
    passwordPromptCallback?.(false)
    setPasswordPrompt(false)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-loop-panel rounded-xl shadow-xl w-full max-w-sm p-6">
        <div className="text-center mb-4">
          <svg className="w-10 h-10 mx-auto mb-2 text-loop-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-3 0h15m-15 0v3.75a4.5 4.5 0 0011.25 0v-3.75m-3.75-3.75h7.5" />
          </svg>
          <h2 className="text-lg font-semibold text-loop-text">{t('password.verify')}</h2>
          <p className="text-sm text-loop-text-secondary mt-1">{t('password.verifyDesc')}</p>
        </div>

        <div className="space-y-4">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('password.enterPasswordPlaceholder')}
            className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-loop-primary"
            onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
          />
          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex gap-3">
            <button
              onClick={handleCancel}
              className="flex-1 py-2 border rounded-lg text-sm hover:bg-loop-bg"
            >
              取消
            </button>
            <button
              onClick={handleSubmit}
              className="flex-1 py-2 bg-loop-primary text-white rounded-lg text-sm hover:bg-loop-primary-hover"
            >
              确认
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default PasswordPrompt
