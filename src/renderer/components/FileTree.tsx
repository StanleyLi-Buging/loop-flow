import React, { useState, useEffect, useCallback } from 'react'
import { FileIcon, FolderIcon, FolderOpenIcon, ChevronRight, ChevronDown } from 'lucide-react'
import { useI18n } from '../i18n'

interface FileNode {
  name: string
  path: string
  isDirectory: boolean
  children?: FileNode[]
  expanded?: boolean
}

interface FileTreeProps {
  projectPath: string
  onFileSelect?: (path: string, content: string) => void
}

/**
 * FileTree - 文件树组件
 * 递归渲染项目目录结构，支持展开/折叠和文件选择
 */
const FileTree: React.FC<FileTreeProps> = ({ projectPath, onFileSelect }) => {
  const [rootNode, setRootNode] = useState<FileNode | null>(null)
  const [loading, setLoading] = useState(false)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)

  const { t } = useI18n()

  // 加载文件列表
  const loadFiles = useCallback(async () => {
    if (!projectPath) return
    setLoading(true)
    try {
      const entries = await window.electronAPI.listDirectory(projectPath)
      const node = buildFileTree(entries, projectPath)
      setRootNode(node)
    } catch (err) {
      console.error(t('filetree.loadError'), err)
    } finally {
      setLoading(false)
    }
  }, [projectPath])

  useEffect(() => {
    loadFiles()
  }, [loadFiles])

  // 构建文件树（排除 .loop 和 node_modules）
  const buildFileTree = (entries: string[], basePath: string): FileNode => {
    const root: FileNode = {
      name: basePath.split(/[\\/]/).pop() || 'project',
      path: basePath,
      isDirectory: true,
      expanded: true,
      children: []
    }

    const excludeDirs = ['node_modules', 'dist', 'build', '.next', '.cache', 'coverage']
    const excludeFiles = ['.DS_Store', 'Thumbs.db', 'desktop.ini']

    for (const entry of entries) {
      const isDir = entry.endsWith('/') || entry.endsWith('\\')
      const cleanName = entry.replace(/[\\/]$/, '')
      const name = cleanName.split(/[\\/]/).pop() || cleanName
      if (excludeDirs.includes(name) || excludeFiles.includes(name)) continue
      if (name.startsWith('.') && name !== '.loop') continue

      root.children!.push({
        name,
        path: entry,
        isDirectory: isDir,
        expanded: false
      })
    }

    return root
  }

  // 切换文件夹展开/折叠
  const toggleExpand = async (node: FileNode) => {
    if (!node.isDirectory) return

    if (!node.children || node.children.length === 0) {
      // 加载子目录
      try {
        const entries = await window.electronAPI.listDirectory(node.path)
        const excludeDirs = ['node_modules', 'dist', 'build', '.next', '.cache', 'coverage']
        const excludeFiles = ['.DS_Store', 'Thumbs.db', 'desktop.ini']
        const children: FileNode[] = []

        for (const entry of entries) {
          const isDir = entry.endsWith('/') || entry.endsWith('\\')
          const cleanName = entry.replace(/[\\/]$/, '')
          const name = cleanName.split(/[\\/]/).pop() || cleanName
          if (excludeDirs.includes(name) || excludeFiles.includes(name)) continue
          if (name.startsWith('.') && name !== '.loop') continue

          children.push({
            name,
            path: entry,
            isDirectory: isDir,
            expanded: false
          })
        }
        node.children = children
      } catch (err) {
        console.error('加载子目录失败:', err)
      }
    }

    node.expanded = !node.expanded
    setRootNode(prev => prev ? { ...prev } : prev)
  }

  // 点击文件
  const handleFileClick = async (node: FileNode) => {
    if (node.isDirectory) {
      toggleExpand(node)
      return
    }

    setSelectedPath(node.path)

    if (onFileSelect) {
      try {
        const content = await window.electronAPI.readFileAbsolute(node.path)
        onFileSelect(node.path, content)
      } catch (err) {
        console.error('读取文件失败:', err)
      }
    }
  }

  // 递归渲染节点
  const renderNode = (node: FileNode, depth: number = 0) => {
    const isSelected = selectedPath === node.path
    const indent = depth * 16 + 8

    return (
      <div key={node.path}>
        <div
          className={`flex items-center gap-1.5 py-1 px-2 cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors ${
            isSelected ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-600' : 'text-neutral-700 dark:text-neutral-300'
          }`}
          style={{ paddingLeft: `${indent}px` }}
          onClick={() => handleFileClick(node)}
        >
          {node.isDirectory ? (
            <>
              {node.expanded ? (
                <ChevronDown className="w-3.5 h-3.5 text-neutral-400" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
              )}
              {node.expanded ? (
                <FolderOpenIcon className="w-4 h-4 text-yellow-500" />
              ) : (
                <FolderIcon className="w-4 h-4 text-yellow-500" />
              )}
            </>
          ) : (
            <>
              <span className="w-3.5" />
              <FileIcon className="w-4 h-4 text-neutral-400" />
            </>
          )}
          <span className="text-xs truncate">{node.name}</span>
        </div>

        {node.isDirectory && node.expanded && node.children && (
          <div>
            {node.children.map(child => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center text-neutral-400">
        <span className="text-xs">{t('filetree.loading')}</span>
      </div>
    )
  }

  if (!rootNode) {
    return (
      <div className="h-full flex items-center justify-center text-neutral-400 p-4">
        <span className="text-xs text-center">{t('filetree.error')}</span>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-white dark:bg-neutral-900">
      <div className="px-3 py-2 border-b border-neutral-200 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800">
        <span className="text-xs font-medium text-neutral-500">{t('filetree.title')}</span>
      </div>
      <div className="flex-1 overflow-y-auto loop-scrollbar">
        {renderNode(rootNode)}
      </div>
    </div>
  )
}

export default FileTree
