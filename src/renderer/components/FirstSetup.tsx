import React, { useState } from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'

interface FirstSetupProps {
  onComplete: () => void
}

const FirstSetup: React.FC<FirstSetupProps> = ({ onComplete }) => {
  const { t } = useI18n()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    if (password.length < 6) {
      setError(t('password.minLength'))
      return
    }
    if (password !== confirmPassword) {
      setError(t('password.mismatch'))
      return
    }

    try {
      await window.electronAPI.setPassword(password)
      useStore.getState().updateSettings({ hasPassword: true })
      onComplete()
    } catch (err) {
      setError(t('password.setupFailed'))
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-loop-panel rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="text-center mb-6">
          <svg className="w-12 h-12 mx-auto mb-3 text-loop-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-3 0h15m-15 0v3.75a4.5 4.5 0 0011.25 0v-3.75m-3.75-3.75h7.5" />
          </svg>
          <h2 className="text-xl font-semibold text-loop-text">{t('password.setupTitle')}</h2>
          <p className="text-sm text-loop-text-secondary mt-1">{t('password.setupDesc')}</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-loop-text mb-1">{t('password.password')}</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('password.minLengthPlaceholder')}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-loop-primary"
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-loop-text mb-1">{t('password.confirmPassword')}</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t('password.confirmPlaceholder')}
              className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-loop-primary"
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
            />
          </div>
          {error && (
            <p className="text-sm text-red-500">{error}</p>
          )}
          <button
            onClick={handleSubmit}
            className="w-full py-2.5 bg-loop-primary text-white rounded-lg font-medium hover:bg-loop-primary-hover transition-colors"
          >
            确认设置
          </button>
        </div>
      </div>
    </div>
  )
}

export default FirstSetup
