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
