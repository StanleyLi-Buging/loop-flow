import type { IPCAPI } from './types'

declare global {
  interface Window {
    electronAPI: IPCAPI
  }
}

// Monaco Editor 模块声明（包未安装时避免编译错误）
declare module '@monaco-editor/react' {
  import React from 'react'
  
  interface EditorProps {
    value?: string
    defaultValue?: string
    language?: string
    theme?: string
    options?: Record<string, any>
    width?: string | number
    height?: string | number
    className?: string
    onChange?: (value: string | undefined) => void
    onMount?: (editor: any, monaco: any) => void
    loading?: React.ReactNode
  }
  
  const Editor: React.FC<EditorProps>
  export default Editor
}

export {}
