import React, { useState, useEffect } from 'react'
import { useI18n } from '../i18n'

interface CodeEditorProps {
  filePath: string
  content: string
  readOnly?: boolean
  onContentChange?: (content: string) => void
}

/**
 * CodeEditor - 代码编辑器组件
 * 基于 Monaco Editor 的代码查看/编辑面板
 */
const CodeEditor: React.FC<CodeEditorProps> = ({ filePath, content, readOnly = true, onContentChange }) => {
  const { t } = useI18n()
  const [EditorComponent, setEditorComponent] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // 动态导入 Monaco Editor（避免 SSR 问题）
  useEffect(() => {
    let cancelled = false
    const loadEditor = async () => {
      try {
        // 尝试动态导入 @monaco-editor/react
        const module = await import('@monaco-editor/react')
        if (!cancelled) {
          setEditorComponent(() => module.default)
          setLoading(false)
        }
      } catch (err) {
        if (!cancelled) {
          console.error('加载 Monaco Editor 失败:', err)
          setError(t('codeEditor.monacoNotInstalled'))
          setLoading(false)
        }
      }
    }
    loadEditor()
    return () => { cancelled = true }
  }, [])

  // 从文件路径推断语言
  const getLanguage = (path: string): string => {
    const ext = path.split('.').pop()?.toLowerCase() || ''
    const langMap: Record<string, string> = {
      'js': 'javascript',
      'jsx': 'javascript',
      'ts': 'typescript',
      'tsx': 'typescript',
      'py': 'python',
      'html': 'html',
      'css': 'css',
      'scss': 'scss',
      'less': 'less',
      'json': 'json',
      'md': 'markdown',
      'mdx': 'markdown',
      'yml': 'yaml',
      'yaml': 'yaml',
      'xml': 'xml',
      'sh': 'shell',
      'bash': 'shell',
      'go': 'go',
      'rs': 'rust',
      'java': 'java',
      'c': 'c',
      'cpp': 'cpp',
      'h': 'c',
      'hpp': 'cpp',
      'php': 'php',
      'rb': 'ruby',
      'swift': 'swift',
      'kt': 'kotlin',
      'dart': 'dart',
      'vue': 'vue',
      'svelte': 'svelte',
      'sql': 'sql',
      'dockerfile': 'dockerfile',
    }
    return langMap[ext] || 'plaintext'
  }

  // 从文件路径获取文件名
  const getFileName = (path: string): string => {
    return path.split(/[\\/]/).pop() || path
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-neutral-400">
        <span className="text-xs">{t('codeEditor.loading')}</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-neutral-400 p-4">
        <span className="text-xs text-red-500 mb-2">{error}</span>
        <div className="w-full h-full border border-neutral-200 dark:border-neutral-700 rounded p-4 overflow-auto bg-white dark:bg-neutral-900">
          <pre className="text-xs text-neutral-600 dark:text-neutral-300 whitespace-pre-wrap">{content}</pre>
        </div>
      </div>
    )
  }

  if (!EditorComponent) {
    return (
      <div className="h-full flex items-center justify-center text-neutral-400">
        <span className="text-xs">编辑器加载失败</span>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-white dark:bg-neutral-900">
      {/* 文件标题栏 */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-neutral-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300 truncate">
            {getFileName(filePath)}
          </span>
          {readOnly && (
            <span className="text-[10px] text-neutral-400 bg-neutral-100 dark:bg-neutral-700 px-1.5 py-0.5 rounded">
              只读
            </span>
          )}
        </div>
      </div>
      {/* 编辑器区域 */}
      <div className="flex-1 overflow-hidden">
        <EditorComponent
          value={content}
          language={getLanguage(filePath)}
          theme="vs-dark"
          options={{
            readOnly,
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            fontSize: 13,
            lineNumbers: 'on',
            wordWrap: 'on',
            automaticLayout: true,
          }}
          onChange={onContentChange}
          loading={<span className="text-xs text-neutral-400">加载编辑器...</span>}
        />
      </div>
    </div>
  )
}

export default CodeEditor
