import React from 'react'
import { useStore } from '../store'
import { useI18n } from '../i18n'

const ManualTaskModal: React.FC = () => {
  const { t } = useI18n()
  const { manualTasks, toggleManualTask, setManualTasks } = useStore()
  const allCompleted = manualTasks.every(t => t.completed)

  const handleComplete = () => {
    if (!allCompleted) {
      alert(t('manualTask.completeAll'))
      return
    }
    setManualTasks([])
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-loop-panel rounded-xl shadow-xl w-full max-w-lg p-6 max-h-[80vh] flex flex-col">
        <div className="text-center mb-4">
          <svg className="w-10 h-10 mx-auto mb-2 text-yellow-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 004.32-2.218 4.502 4.502 0 00-4.32-2.218c-.58.048-1.193.024-1.743-.14M6.75 6.75l-2.495 3.03c-.317.384-.74.626-1.208.766M6.75 6.75l4.655-5.653a2.548 2.548 0 013.586 3.586l-6.837 5.63m-5.108.233c-.55.164-1.163.188-1.743.14a4.5 4.5 0 00-4.32 2.218 4.502 4.502 0 004.32 2.218c.58-.048 1.193-.024 1.743.14" />
          </svg>
          <h2 className="text-lg font-semibold text-loop-text">{t('manualTask.title')}</h2>
          <p className="text-sm text-loop-text-secondary mt-1">{t('manualTask.desc')}</p>
        </div>

        <div className="flex-1 overflow-y-auto loop-scrollbar space-y-3">
          {manualTasks.map((task) => (
            <div
              key={task.id}
              className={`border rounded-lg p-4 transition-colors ${task.completed ? 'bg-green-50 border-green-200' : 'bg-loop-bg'}`}
            >
              <div className="flex items-start gap-3">
                <button
                  onClick={() => toggleManualTask(task.id)}
                  className={`mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                    task.completed
                      ? 'bg-green-500 border-green-500'
                      : 'border-gray-300 hover:border-loop-primary'
                  }`}
                >
                  {task.completed && (
                    <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </button>
                <div className="flex-1">
                  <p className={`text-sm font-medium ${task.completed ? 'text-green-700 line-through' : 'text-loop-text'}`}>
                    {task.description}
                  </p>
                  <div className="mt-2 p-2 bg-loop-panel rounded border text-xs text-loop-text-secondary">
                    <p className="font-medium text-loop-text-secondary mb-1">{t('manualTask.solution')}:</p>
                    {task.solution}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-4 border-t mt-4">
          <button
            onClick={handleComplete}
            className={`w-full py-2.5 rounded-lg text-sm font-medium transition-colors ${
              allCompleted
                ? 'bg-green-500 text-white hover:bg-green-600'
                : 'bg-loop-hover-bg text-loop-text-secondary cursor-not-allowed'
            }`}
          >
            {allCompleted ? t('manualTask.completed') : t('manualTask.remaining', { count: manualTasks.filter(t => !t.completed).length })}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ManualTaskModal
