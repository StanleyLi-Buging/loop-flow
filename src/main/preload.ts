import { contextBridge, ipcRenderer } from 'electron'
import type { IPCAPI } from '../types'

const api: IPCAPI = {
  // 项目
  createProject: (name: string, folderPath: string) => 
    ipcRenderer.invoke('project:create', name, folderPath),
  loadProject: (projectPath: string) => 
    ipcRenderer.invoke('project:load', projectPath),
  deleteProject: (projectPath: string) => 
    ipcRenderer.invoke('project:delete', projectPath),
  saveProjectConfig: (projectPath: string, config: any) => 
    ipcRenderer.invoke('project:saveConfig', projectPath, config),
  saveProjectState: (projectPath: string, state: any) => 
    ipcRenderer.invoke('project:saveState', projectPath, state),
  listProjects: () => 
    ipcRenderer.invoke('project:list'),
  
  // 文件操作
  readFile: (projectPath: string, relativePath: string) => 
    ipcRenderer.invoke('file:read', projectPath, relativePath),
  writeFile: (projectPath: string, relativePath: string, content: string) => 
    ipcRenderer.invoke('file:write', projectPath, relativePath, content),
  listFiles: (projectPath: string, relativePath: string) => 
    ipcRenderer.invoke('file:list', projectPath, relativePath),
  executeCode: (projectPath: string, command: string, cwd?: string) => 
    ipcRenderer.invoke('code:execute', projectPath, command, cwd),
  selectFolder: () => 
    ipcRenderer.invoke('dialog:selectFolder'),
  selectFile: () =>
    ipcRenderer.invoke('dialog:selectFile'),
  readFileAbsolute: (filePath: string) =>
    ipcRenderer.invoke('file:readAbsolute', filePath),
  listDirectory: (dirPath: string) =>
    ipcRenderer.invoke('file:listDirectory', dirPath),
  
  // 数据库持久化
  dbLoad: () => ipcRenderer.invoke('db:load'),
  dbSave: (data: any) => ipcRenderer.invoke('db:save', data),
  skillSaveFile: (skillId: string, filePath: string, content: string) =>
    ipcRenderer.invoke('skill:saveFile', skillId, filePath, content),
  skillReadFile: (filePath: string) =>
    ipcRenderer.invoke('skill:readFile', filePath),
  skillFileExists: (filePath: string) =>
    ipcRenderer.invoke('skill:fileExists', filePath),
  
  // 配置
  getSettings: () => 
    ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: any) => 
    ipcRenderer.invoke('settings:save', settings),
  verifyPassword: (password: string) => 
    ipcRenderer.invoke('password:verify', password),
  setPassword: (password: string) => 
    ipcRenderer.invoke('password:set', password),
  resetPassword: (confirmText: string) => 
    ipcRenderer.invoke('password:reset', confirmText),
  
  // AI API
  chatWithAI: (providerId: string, messages: any[]) => 
    ipcRenderer.invoke('ai:chat', providerId, messages),
  testApiConnection: (providerId: string) => 
    ipcRenderer.invoke('ai:test', providerId),
  
  // AI 流式 SSE
  streamChat: (requestId: string, providerId: string, messages: any[], tools?: any[], temperature?: number, maxTokens?: number) => {
    ipcRenderer.send('ai:stream', requestId, providerId, messages, tools, temperature, maxTokens)
  },
  cancelStreamChat: (requestId: string) => {
    ipcRenderer.send('ai:stream:cancel', requestId)
  },
  onStreamChunk: (requestId: string, callback: (chunk: any) => void) => {
    const handler = (_event: any, chunk: any) => callback(chunk)
    ipcRenderer.on(`ai:stream:chunk:${requestId}`, handler)
  },
  offStreamChunk: (requestId: string) => {
    ipcRenderer.removeAllListeners(`ai:stream:chunk:${requestId}`)
  },
  
  // 聊天记录
  saveChatHistory: (projectPath: string, messages: any[]) =>
    ipcRenderer.invoke('chat:save', projectPath, messages),
  loadChatHistory: (projectPath: string) =>
    ipcRenderer.invoke('chat:load', projectPath),
  
  // 工作空间（传 projectPath + workerId，主进程用 path.join 拼接）
  createWorkspace: (projectPath: string, workerId: string) =>
    ipcRenderer.invoke('workspace:create', projectPath, workerId),
  mergeWorkspaces: (projectPath: string, workerIds: string[]) =>
    ipcRenderer.invoke('workspace:mergeAll', projectPath, workerIds),
  
  // CUA 计算机操作
  executeComputerAction: (action: any) =>
    ipcRenderer.invoke('cua:execute', action),
  
  // 浏览器自动化
  browserNavigate: (url: string) =>
    ipcRenderer.invoke('browser:navigate', url),
  browserScreenshot: () =>
    ipcRenderer.invoke('browser:screenshot'),
  browserClick: (selector: string) =>
    ipcRenderer.invoke('browser:click', selector),
  browserFill: (selector: string, value: string) =>
    ipcRenderer.invoke('browser:fill', selector, value),
  browserEvaluate: (code: string) =>
    ipcRenderer.invoke('browser:evaluate', code),
  browserSnapshot: () =>
    ipcRenderer.invoke('browser:snapshot'),
  browserCheck: () =>
    ipcRenderer.invoke('browser:check'),
  
  // 系统检测与引导
  systemCheck: () =>
    ipcRenderer.invoke('system:check'),
  dockerBuildImage: () =>
    ipcRenderer.invoke('docker:buildImage'),
  
  // 打开外部链接
  openExternal: (url: string) =>
    ipcRenderer.invoke('open:external', url),
  
  // 检查点
  checkpointSave: (projectPath: string, checkpoint: any) =>
    ipcRenderer.invoke('checkpoint:save', projectPath, checkpoint),
  checkpointLoad: (projectPath: string) =>
    ipcRenderer.invoke('checkpoint:load', projectPath),
  checkpointDelete: (projectPath: string) =>
    ipcRenderer.invoke('checkpoint:delete', projectPath),
  
  // 事件监听
  onExecutionLog: (callback: (log: any) => void) => {
    ipcRenderer.on('execution:log', (_event, log) => callback(log))
  },
  onPermissionRequest: (callback: (req: any) => void) => {
    ipcRenderer.on('permission:request', (_event, req) => callback(req))
  },
}

contextBridge.exposeInMainWorld('electronAPI', api)
