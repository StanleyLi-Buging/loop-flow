import { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage } from 'electron'
import path from 'path'
import fs from 'fs/promises'
import fsSync from 'fs'
import { existsSync } from 'fs'
import { spawn } from 'child_process'
import axios from 'axios'
import crypto from 'crypto'
import os from 'os'

// ===== 配置存储路径 =====
const CONFIG_DIR = path.join(os.homedir(), '.loop-app')
const SETTINGS_FILE = path.join(CONFIG_DIR, 'settings.json')
const DATABASE_FILE = path.join(CONFIG_DIR, 'database.json')
const SKILLS_DIR = path.join(CONFIG_DIR, 'skills')

// 确保配置目录存在
async function ensureConfigDir() {
  if (!existsSync(CONFIG_DIR)) {
    await fs.mkdir(CONFIG_DIR, { recursive: true })
  }
  if (!existsSync(SKILLS_DIR)) {
    await fs.mkdir(SKILLS_DIR, { recursive: true })
  }
}

// ===== 密码管理 =====
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex')
  return `${salt}:${hash}`
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, hash] = storedHash.split(':')
  if (!salt || !hash) return false
  const derived = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex')
  return derived === hash
}

// ===== 设置加密（AES-256-GCM）=====
const ALGORITHM = 'aes-256-gcm'
const KEY_LENGTH = 32
const IV_LENGTH = 16

function getKey(): Buffer {
  return crypto.scryptSync('loop-flow-settings-key', 'loop-salt', KEY_LENGTH)
}

function encryptData(data: string): string {
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv)
  const encrypted = Buffer.concat([cipher.update(data, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`
}

function decryptData(encryptedData: string): string {
  const [ivBase64, authTagBase64, encryptedBase64] = encryptedData.split(':')
  if (!ivBase64 || !authTagBase64 || !encryptedBase64) {
    throw new Error('Invalid encrypted data format')
  }
  const iv = Buffer.from(ivBase64, 'base64')
  const authTag = Buffer.from(authTagBase64, 'base64')
  const encrypted = Buffer.from(encryptedBase64, 'base64')
  const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])
  return decrypted.toString('utf8')
}

// ===== 设置管理 =====
async function loadSettings() {
  await ensureConfigDir()
  try {
    const data = await fs.readFile(SETTINGS_FILE, 'utf-8')
    try {
      const decrypted = decryptData(data)
      return JSON.parse(decrypted)
    } catch {
      // 兼容旧版明文存储
      return JSON.parse(data)
    }
  } catch {
    return {
      passwordHash: null,
      hasPassword: false,
      providers: [],
      defaultProvider: null,
      permissions: {
        readFile: 'allow',
        writeFile: 'ask',
        executeCode: 'ask',
        installDependency: 'ask',
        networkAccess: 'ask',
        systemPathAccess: 'deny',
        dangerousOperation: 'deny'
      },
      theme: 'light',
      language: 'zh-CN',
      dockerSandbox: {
        enabled: false,
        image: 'loop-sandbox:latest'
      }
    }
  }
}

async function saveSettings(settings: any) {
  await ensureConfigDir()
  const encrypted = encryptData(JSON.stringify(settings))
  await fs.writeFile(SETTINGS_FILE, encrypted)
}

// 将 recentProjects 保存到数据库（作为 settings.json 的备份）
async function saveRecentProjectsToDB(recentProjects: any[]) {
  const existing = await loadDatabase()
  const merged = {
    ...existing,
    recentProjects,
    version: DB_VERSION
  }
  await fs.writeFile(DATABASE_FILE, JSON.stringify(merged, null, 2))
}

// 从数据库加载 recentProjects（settings.json 损坏时的 fallback）
async function loadRecentProjectsFromDB(): Promise<any[]> {
  try {
    const data = await fs.readFile(DATABASE_FILE, 'utf-8')
    const db = JSON.parse(data)
    return db.recentProjects || []
  } catch {
    return []
  }
}

// ===== 数据库持久化 =====

interface SkillDB {
  id: string
  name: string
  description: string
  scope: 'global' | 'project'
  projectIds: string[]
  groupId: string | null
  createdAt: string
  updatedAt: string
  source: 'import' | 'review_export'
  contentFilePath: string  // 实际内容文件存储路径
}

interface ReferenceCaseDB {
  id: string
  name: string
  filePath: string  // 原始文件路径（引用）
  skillId: string
  summary: string
  scope: 'global' | 'project'
  projectIds: string[]
  createdAt: string
}

interface SkillGroupDB {
  id: string
  name: string
  createdAt: string
}

interface DatabaseData {
  skills: SkillDB[]
  skillGroups: SkillGroupDB[]
  referenceCases: ReferenceCaseDB[]
  recentProjects?: any[]
  version: number
}

const DB_VERSION = 1

async function loadDatabase(): Promise<DatabaseData> {
  try {
    const data = await fs.readFile(DATABASE_FILE, 'utf-8')
    const db = JSON.parse(data) as DatabaseData
    // 验证版本
    if (!db.version || db.version < DB_VERSION) {
      // 迁移逻辑（未来需要时添加）
    }
    return {
      skills: db.skills || [],
      skillGroups: db.skillGroups || [],
      referenceCases: db.referenceCases || [],
      recentProjects: db.recentProjects || [],
      version: DB_VERSION
    }
  } catch {
    return {
      skills: [],
      skillGroups: [],
      referenceCases: [],
      recentProjects: [],
      version: DB_VERSION
    }
  }
}

async function saveDatabase(data: Partial<DatabaseData>) {
  await ensureConfigDir()
  const existing = await loadDatabase()
  const merged: DatabaseData = {
    ...existing,
    ...data,
    version: DB_VERSION
  }
  await fs.writeFile(DATABASE_FILE, JSON.stringify(merged, null, 2))
}

// 保存 Skill 文件到应用目录，返回保存后的文件路径
async function saveSkillFile(skillId: string, filePath: string, content: string): Promise<string> {
  await ensureConfigDir()
  const skillDir = path.join(SKILLS_DIR, skillId)
  if (!existsSync(skillDir)) {
    await fs.mkdir(skillDir, { recursive: true })
  }
  const destPath = path.join(skillDir, path.basename(filePath) || 'SKILL.md')
  await fs.writeFile(destPath, content, 'utf-8')
  return destPath
}

// 读取 Skill 内容
async function readSkillFile(filePath: string): Promise<string> {
  return fs.readFile(filePath, 'utf-8')
}

// 检查文件是否存在
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  } catch {
    return false
  }
}

// ===== 项目创建 =====
async function createProject(name: string, folderPath: string) {
  if (!name || name.trim() === '') {
    throw new Error('项目名称不能为空')
  }
  // 安全校验：防止路径遍历和无效字符
  const trimmedName = name.trim()
  if (/[\\/:*?"<>|]/.test(trimmedName) || trimmedName.includes('..')) {
    throw new Error('项目名称包含非法字符')
  }
  const projectPath = path.join(folderPath || os.homedir(), trimmedName)
  
  // 创建项目结构
  await fs.mkdir(projectPath, { recursive: true })
  await fs.mkdir(path.join(projectPath, '.loop', 'chat_logs'), { recursive: true })
  await fs.mkdir(path.join(projectPath, '.loop', 'workspace'), { recursive: true })
  await fs.mkdir(path.join(projectPath, 'docs'), { recursive: true })
  await fs.mkdir(path.join(projectPath, 'src'), { recursive: true })
  
  const config = {
    agents: [],
    edges: [],
    acceptanceCriteria: [],
    controlMode: 'manual',
    failThreshold: 3,
    upgradeMode: 'semi-auto'
  }
  
  const state = {
    status: 'idle',
    currentAgentId: null,
    iteration: 0,
    failCount: 0,
    previousPlan: '',
    messages: [],
    logs: []
  }
  
  await fs.writeFile(
    path.join(projectPath, '.loop', 'config.json'),
    JSON.stringify(config, null, 2)
  )
  await fs.writeFile(
    path.join(projectPath, '.loop', 'state.json'),
    JSON.stringify(state, null, 2)
  )
  
  // 保存到最近项目列表（去重）
  const settings = await loadSettings()
  settings.recentProjects = settings.recentProjects || []
  // 如果路径已存在，先移除旧条目
  settings.recentProjects = settings.recentProjects.filter(
    (p: any) => p.path !== projectPath
  )
  const newProjectEntry = {
    id: crypto.randomUUID(),
    name,
    path: projectPath
  }
  settings.recentProjects.unshift(newProjectEntry)
  await saveSettings(settings)
  // 同时保存到数据库作为备份
  await saveRecentProjectsToDB(settings.recentProjects)
  
  return {
    id: newProjectEntry.id,
    name,
    path: projectPath,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    config,
    state
  }
}

async function loadProject(projectPath: string) {
  const configPath = path.join(projectPath, '.loop', 'config.json')
  const statePath = path.join(projectPath, '.loop', 'state.json')
  
  const [configData, stateData] = await Promise.all([
    fs.readFile(configPath, 'utf-8'),
    fs.readFile(statePath, 'utf-8')
  ])
  
  return {
    path: projectPath,
    config: JSON.parse(configData),
    state: JSON.parse(stateData)
  }
}

async function deleteProject(projectPath: string) {
  // 从最近项目列表中移除
  const settings = await loadSettings()
  settings.recentProjects = (settings.recentProjects || []).filter(
    (p: any) => p.path !== projectPath
  )
  await saveSettings(settings)
  // 同时从数据库备份中移除
  await saveRecentProjectsToDB(settings.recentProjects)
  
  // 安全检查：确保要删除的目录包含 .loop 标记，防止误删非项目目录
  const loopDir = path.join(projectPath, '.loop')
  try {
    const stats = await fs.stat(loopDir)
    if (!stats.isDirectory()) {
      throw new Error('不是有效的项目目录，无法删除')
    }
  } catch {
    throw new Error('不是有效的项目目录，无法删除')
  }
  
  // 尝试删除项目文件夹
  try {
    await fs.rm(projectPath, { recursive: true, force: true })
  } catch (err) {
    console.error('删除项目文件夹失败:', err)
  }
  
  return { success: true }
}

// ===== AI 聊天 =====
async function chatWithAI(providerId: string, messages: any[]) {
  // 防御性过滤：移除 content 为空的 assistant 消息（避免 API 报错）
  const validMessages = messages.filter((m: any) => {
    if (m.role === 'assistant') {
      return m.content && String(m.content).trim().length > 0
    }
    return true
  })

  const settings = await loadSettings()
  const provider = settings.providers.find((p: any) => p.id === providerId)
  
  if (!provider) {
    throw new Error('API provider not found')
  }
  
  const isAnthropic = isAnthropicProvider(provider)
  
  try {
    if (isAnthropic) {
      // Anthropic API 格式
      const { messages: anthropicMessages, system } = convertOpenAIMessagesToAnthropic(validMessages)
      const body: any = {
        model: provider.model,
        max_tokens: 4096,
        messages: anthropicMessages
      }
      if (system) body.system = system
      
      const response = await axios.post(
        `${provider.baseUrl}/v1/messages`,
        body,
        {
          headers: {
            'x-api-key': provider.apiKey,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json'
          },
          timeout: 300000
        }
      )
      
      const content = response.data.content?.find((c: any) => c.type === 'text')?.text || ''
      const tokenCount = (response.data.usage?.input_tokens || 0) + (response.data.usage?.output_tokens || 0)
      
      return { content, tokenCount }
    }
    
    // OpenAI 兼容格式
    const body: any = {
      model: provider.model,
      messages: validMessages,
    }
    // 部分 reasoning 模型 temperature 限制
    const fixedTempModels = ['kimi-k2.5', 'kimi-for-coding']
    const noTempModels = ['deepseek-reasoner']
    if (fixedTempModels.includes(provider.model)) {
      body.temperature = 1
    } else if (!noTempModels.includes(provider.model)) {
      body.temperature = 0.7
    }
    
    // kimi-code 使用 x-api-key，其他用 Bearer
    const headers: any = {
      'Content-Type': 'application/json'
    }
    if (provider.baseUrl?.includes('kimi.com') && provider.baseUrl?.includes('coding')) {
      headers['x-api-key'] = provider.apiKey
    } else {
      headers['Authorization'] = `Bearer ${provider.apiKey}`
    }
    
    const response = await axios.post(
      `${provider.baseUrl}/chat/completions`,
      body,
      {
        headers,
        timeout: 300000
      }
    )
    
    const content = response.data.choices[0].message.content
    const tokenCount = response.data.usage?.total_tokens || 0
    
    return { content, tokenCount }
  } catch (err: any) {
    // 详细错误处理
    if (err.response) {
      const status = err.response.status
      const errorData = err.response.data?.error
      
      if (isAnthropic) {
        // Anthropic 错误格式
        const anthropicError = err.response.data?.error?.message || err.response.data?.message
        if (anthropicError) {
          throw new Error(`API 错误：${anthropicError}`)
        }
      }
      
      if (status === 401) {
        throw new Error('API Key 无效或已过期，请检查设置中的 API Key 是否正确')
      } else if (status === 404) {
        throw new Error(`API 端点不存在：${provider.baseUrl}，请检查 Base URL 是否正确`)
      } else if (status === 429) {
        throw new Error('请求过于频繁，请稍后再试')
      } else if (status === 400) {
        const msg = errorData?.message || err.response.data?.message || '请求参数错误'
        throw new Error(`API 错误：${msg}`)
      } else {
        const msg = errorData?.message || err.response.data?.message || `HTTP ${status}`
        throw new Error(`API 请求失败：${msg}`)
      }
    } else if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      throw new Error(`无法连接到 API 服务器：${provider.baseUrl}，请检查网络连接`)
    } else if (err.code === 'ETIMEDOUT') {
      throw new Error('API 请求超时，请检查网络连接')
    }
    
    throw new Error(`API 请求失败：${err.message || '未知错误'}`)
  }
}

// 测试 API 连接
async function testApiConnection(providerId: string) {
  try {
    const settings = await loadSettings()
    const provider = settings.providers.find((p: any) => p.id === providerId)
    if (!provider) throw new Error('API provider not found')
    
    if (isAnthropicProvider(provider)) {
      // Anthropic 格式测试
      await axios.post(
        `${provider.baseUrl}/v1/messages`,
        {
          model: provider.model,
          max_tokens: 1,
          messages: [{ role: 'user', content: 'test' }]
        },
        {
          headers: {
            'x-api-key': provider.apiKey,
            'anthropic-version': '2023-06-01',
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      )
      return { success: true, message: '连接成功' }
    }
    
    await chatWithAI(providerId, [
      { role: 'user', content: 'test' }
    ])
    return { success: true, message: '连接成功' }
  } catch (err: any) {
    return { success: false, message: err.message }
  }
}

// ===== Anthropic API 适配 helpers =====
function isAnthropicProvider(provider: any): boolean {
  return provider.provider === 'anthropic'
}

function convertToAnthropicTools(tools: any[]): any[] {
  return tools.map(t => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters
  }))
}

function convertOpenAIMessagesToAnthropic(messages: any[]): { messages: any[]; system?: string } {
  const systemMsg = messages.find(m => m.role === 'system')
  const chatMessages = messages.filter(m => m.role !== 'system').map(m => {
    if (m.role === 'assistant' && m.tool_calls) {
      const content: any[] = []
      if (m.content) {
        content.push({ type: 'text', text: m.content })
      }
      for (const tc of m.tool_calls) {
        content.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.function.name,
          input: JSON.parse(tc.function.arguments || '{}')
        })
      }
      return { role: 'assistant', content }
    }
    if (m.role === 'tool') {
      return {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: m.tool_call_id,
          content: m.content
        }]
      }
    }
    return { role: m.role, content: m.content }
  })
  
  return {
    messages: chatMessages,
    system: systemMsg?.content
  }
}

// ===== 代码执行 =====
// 项目路径到 Docker 容器 ID 的映射（用于复用容器）
const projectContainerMap: Map<string, string> = new Map()

async function executeCode(projectPath: string, command: string, cwd?: string) {
  // 检查是否启用 Docker 沙箱
  const settings = await loadSettings()
  if (settings.dockerSandbox?.enabled) {
    try {
      const { dockerSandbox } = await import('./docker-sandbox')
      const sandbox = dockerSandbox

      // 检查 Docker 可用性
      const dockerAvailable = await sandbox.checkDocker()
      if (dockerAvailable) {
        // 获取或创建容器
        let containerId = projectContainerMap.get(projectPath)
        if (!containerId) {
          containerId = await sandbox.create(projectPath)
          if (containerId) {
            projectContainerMap.set(projectPath, containerId)
          }
        }

        if (containerId) {
          // 在 Docker 容器中执行命令
          const result = await sandbox.execute(containerId, command, cwd)
          return result
        }
      }

      // Docker 不可用或容器创建失败，回退到本地执行（带警告）
      console.warn('[executeCode] Docker 沙箱不可用，回退到本地执行')
    } catch (err: any) {
      console.warn('[executeCode] Docker 沙箱执行失败，回退到本地执行:', err.message)
    }
  }

  // 本地执行（原有逻辑）
  const workDir = cwd ? path.join(projectPath, cwd) : path.join(projectPath, 'src')
  
  return new Promise((resolve, reject) => {
    const parts = command.split(' ')
    const cmd = parts[0]
    const args = parts.slice(1)
    
    const child = spawn(cmd, args, {
      cwd: workDir,
      shell: false,
      timeout: 60000
    })
    
    let stdout = ''
    let stderr = ''
    
    child.stdout.on('data', (data) => {
      stdout += data.toString()
    })
    
    child.stderr.on('data', (data) => {
      stderr += data.toString()
    })
    
    child.on('close', (exitCode, signal) => {
      resolve({ stdout, stderr, exitCode: exitCode ?? (signal ? -1 : 0) })
    })
    
    child.on('error', (err) => {
      reject(err)
    })
  })
}

// ===== IPC 处理器注册 =====
function registerIPCHandlers() {
  // 项目
  ipcMain.handle('project:create', async (_event, name: string, folderPath: string) => {
    return createProject(name, folderPath)
  })
  
  ipcMain.handle('project:load', async (_event, projectPath: string) => {
    return loadProject(projectPath)
  })
  
  ipcMain.handle('project:saveConfig', async (_event, projectPath: string, config: any) => {
    await fs.writeFile(
      path.join(projectPath, '.loop', 'config.json'),
      JSON.stringify(config, null, 2)
    )
  })
  
  ipcMain.handle('chat:save', async (_event, projectPath: string, messages: any[]) => {
    await fs.writeFile(
      path.join(projectPath, '.loop', 'chat_history.json'),
      JSON.stringify(messages, null, 2)
    )
  })
  
  ipcMain.handle('chat:load', async (_event, projectPath: string) => {
    const chatPath = path.join(projectPath, '.loop', 'chat_history.json')
    try {
      const data = await fs.readFile(chatPath, 'utf-8')
      return JSON.parse(data)
    } catch {
      return []
    }
  })
  
  ipcMain.handle('project:saveState', async (_event, projectPath: string, state: any) => {
    await fs.writeFile(
      path.join(projectPath, '.loop', 'state.json'),
      JSON.stringify(state, null, 2)
    )
  })
  
  ipcMain.handle('project:list', async () => {
    const settings = await loadSettings()
    let recentProjects = settings.recentProjects || []
    // 如果 settings.json 中没有 recentProjects，尝试从数据库加载
    if (!recentProjects || recentProjects.length === 0) {
      recentProjects = await loadRecentProjectsFromDB()
    }
    return recentProjects
  })
  
  ipcMain.handle('project:delete', async (_event, projectPath: string) => {
    return deleteProject(projectPath)
  })
  
  // 文件操作
  // 安全路径校验：确保路径在指定目录内
  function isPathInside(targetPath: string, parentPath: string): boolean {
    try {
      const resolvedTarget = fsSync.realpathSync(path.resolve(targetPath))
      const resolvedParent = path.resolve(parentPath)
      const parentWithSep = resolvedParent.endsWith(path.sep) ? resolvedParent : resolvedParent + path.sep
      const isWin = process.platform === 'win32'
      if (isWin) {
        const resolvedTargetLower = resolvedTarget.toLowerCase()
        const resolvedParentLower = resolvedParent.toLowerCase()
        const parentWithSepLower = parentWithSep.toLowerCase()
        return resolvedTargetLower === resolvedParentLower || resolvedTargetLower.startsWith(parentWithSepLower)
      }
      return resolvedTarget === resolvedParent || resolvedTarget.startsWith(parentWithSep)
    } catch (e) {
      return false
    }
  }

  ipcMain.handle('file:read', async (_event, projectPath: string, relativePath: string) => {
    if (!relativePath) {
      throw new Error('Invalid path: relativePath cannot be empty')
    }
    // 禁止绝对路径：如果以 / \ 或盘符开头，直接拒绝
    if (/^[/\\]/.test(relativePath) || /^[a-zA-Z]:/.test(relativePath)) {
      throw new Error('Access denied: absolute path not allowed, use relative path')
    }
    const fullPath = path.join(projectPath, relativePath)
    if (!isPathInside(fullPath, projectPath)) {
      throw new Error('Access denied: path outside project')
    }
    return fs.readFile(fullPath, 'utf-8')
  })

  ipcMain.handle('file:readAbsolute', async (_event, filePath: string) => {
    return fs.readFile(filePath, 'utf-8')
  })

  // 打开外部链接（使用系统默认浏览器）
  ipcMain.handle('open:external', async (_event, url: string) => {
    const shell = require('electron').shell
    await shell.openExternal(url)
  })

  // 检查点：保存
  ipcMain.handle('checkpoint:save', async (_event, projectPath: string, checkpoint: any) => {
    const checkpointPath = path.join(projectPath, '.loop', 'checkpoint.json')
    await fs.mkdir(path.dirname(checkpointPath), { recursive: true })
    await fs.writeFile(checkpointPath, JSON.stringify(checkpoint, null, 2))
  })

  // 检查点：加载
  ipcMain.handle('checkpoint:load', async (_event, projectPath: string) => {
    const checkpointPath = path.join(projectPath, '.loop', 'checkpoint.json')
    try {
      const data = await fs.readFile(checkpointPath, 'utf-8')
      return JSON.parse(data)
    } catch {
      return null
    }
  })

  // 检查点：删除
  ipcMain.handle('checkpoint:delete', async (_event, projectPath: string) => {
    const checkpointPath = path.join(projectPath, '.loop', 'checkpoint.json')
    try {
      await fs.unlink(checkpointPath)
    } catch {}
  })

  // 读取目录文件列表（返回完整路径）
  ipcMain.handle('file:listDirectory', async (_event, dirPath: string) => {
    try {
      const entries = await fs.readdir(dirPath)
      const files: string[] = []
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry)
        const stats = await fs.stat(fullPath)
        if (stats.isFile()) {
          files.push(fullPath)
        } else if (stats.isDirectory()) {
          files.push(fullPath + '/')
        }
      }
      return files
    } catch (err: any) {
      throw new Error(`读取目录失败: ${err.message}`)
    }
  })

  ipcMain.handle('file:write', async (_event, projectPath: string, relativePath: string, content: string) => {
    if (!relativePath) {
      throw new Error('Invalid path: relativePath cannot be empty')
    }
    // 禁止绝对路径：如果以 / \ 或盘符开头，直接拒绝
    if (/^[/\\]/.test(relativePath) || /^[a-zA-Z]:/.test(relativePath)) {
      throw new Error('Access denied: absolute path not allowed, use relative path')
    }
    const fullPath = path.join(projectPath, relativePath)
    if (!isPathInside(fullPath, projectPath)) {
      throw new Error('Access denied: path outside project')
    }
    await fs.mkdir(path.dirname(fullPath), { recursive: true })
    await fs.writeFile(fullPath, content)
  })
  
  ipcMain.handle('file:list', async (_event, projectPath: string, relativePath: string) => {
    // 禁止绝对路径
    if (/^[/\\]/.test(relativePath) || /^[a-zA-Z]:/.test(relativePath)) {
      throw new Error('Access denied: absolute path not allowed, use relative path')
    }
    const fullPath = path.join(projectPath, relativePath)
    if (!isPathInside(fullPath, projectPath)) {
      throw new Error('Access denied: path outside project')
    }
    const entries = await fs.readdir(fullPath, { withFileTypes: true })
    return entries.map(e => e.name)
  })
  
  ipcMain.handle('code:execute', async (_event, projectPath: string, command: string, cwd?: string) => {
    return executeCode(projectPath, command, cwd)
  })
  
  // 设置
  ipcMain.handle('settings:get', async () => {
    return loadSettings()
  })
  
  ipcMain.handle('settings:save', async (_event, settings: any) => {
    await saveSettings(settings)
  })
  
  // 数据库持久化
  ipcMain.handle('db:load', async () => {
    return loadDatabase()
  })
  
  ipcMain.handle('db:save', async (_event, data: Partial<DatabaseData>) => {
    await saveDatabase(data)
  })
  
  // Skill 文件管理
  ipcMain.handle('skill:saveFile', async (_event, skillId: string, filePath: string, content: string) => {
    return saveSkillFile(skillId, filePath, content)
  })
  
  ipcMain.handle('skill:readFile', async (_event, filePath: string) => {
    return readSkillFile(filePath)
  })
  
  ipcMain.handle('skill:fileExists', async (_event, filePath: string) => {
    return fileExists(filePath)
  })
  
  // 密码
  ipcMain.handle('password:verify', async (_event, password: string) => {
    const settings = await loadSettings()
    if (!settings.hasPassword) return true
    return verifyPassword(password, settings.passwordHash)
  })
  
  ipcMain.handle('password:set', async (_event, password: string) => {
    const settings = await loadSettings()
    settings.passwordHash = hashPassword(password)
    settings.hasPassword = true
    await saveSettings(settings)
  })
  
  ipcMain.handle('password:reset', async (_event, confirmText: string) => {
    if (confirmText !== 'RESET') {
      throw new Error('需要输入 "RESET" 确认重置操作')
    }
    const settings = await loadSettings()
    settings.passwordHash = null
    settings.hasPassword = false
    settings.providers = [] // 清空所有 API Key
    await saveSettings(settings)
  })
  
  // 选择文件夹
  ipcMain.handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openDirectory'],
      title: '选择项目保存位置'
    })
    return result.canceled ? null : result.filePaths[0]
  })
  
  // 选择文件
  ipcMain.handle('dialog:selectFile', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile'],
      title: '选择文件'
    })
    return result.canceled ? null : result.filePaths[0]
  })
  
  // AI
  ipcMain.handle('ai:chat', async (_event, providerId: string, messages: any[]) => {
    return chatWithAI(providerId, messages)
  })
  
  // 工作空间
  ipcMain.handle('workspace:create', async (_event, projectPath: string, workerId: string) => {
    if (!projectPath || !workerId) {
      throw new Error('Invalid workspace parameters')
    }
    // workerId 只能包含字母、数字、连字符和下划线，防止路径注入
    if (!/^[a-zA-Z0-9_-]+$/.test(workerId)) {
      throw new Error('Invalid workerId: must be alphanumeric with hyphens or underscores')
    }
    const workspacePath = path.join(projectPath, '.loop', 'workspace', workerId)
    if (!isPathInside(workspacePath, projectPath)) {
      throw new Error('Access denied: workspace path outside project')
    }
    await fs.mkdir(workspacePath, { recursive: true })
    return { success: true, workspacePath }
  })

  ipcMain.handle('workspace:mergeAll', async (_event, projectPath: string, workerIds: string[]) => {
    if (!projectPath || !Array.isArray(workerIds)) {
      throw new Error('Invalid merge parameters')
    }
    const workspaceRoot = path.join(projectPath, '.loop', 'workspace')
    if (!isPathInside(workspaceRoot, projectPath)) {
      throw new Error('Access denied: workspace root outside project')
    }
    const conflicts: { file: string; workers: string[] }[] = []
    const merged: string[] = []
    const MAX_DEPTH = 20 // 限制递归深度，防止恶意 Worker 创建极深目录

    // 收集所有 Worker 的文件
    const workerFiles = new Map<string, string[]>() // workerId -> filePaths

    for (const workerId of workerIds) {
      if (!/^[a-zA-Z0-9_-]+$/.test(workerId)) {
        throw new Error(`Invalid workerId: ${workerId}`)
      }
      const workerDir = path.join(workspaceRoot, workerId)
      if (!isPathInside(workerDir, workspaceRoot)) {
        throw new Error('Access denied: worker directory outside workspace')
      }
      const files: string[] = []

      async function collectFiles(dir: string, prefix: string = '', depth: number = 0) {
        if (depth > MAX_DEPTH) return
        const entries = await fs.readdir(dir, { withFileTypes: true })
        for (const entry of entries) {
          const relativePath = prefix ? path.posix.join(prefix, entry.name) : entry.name
          if (entry.isDirectory()) {
            await collectFiles(path.join(dir, entry.name), relativePath, depth + 1)
          } else {
            files.push(relativePath)
          }
        }
      }

      if (fsSync.existsSync(workerDir)) {
        await collectFiles(workerDir)
      }
      workerFiles.set(workerId, files)
    }

    // 检测冲突并合并
    const fileOwners = new Map<string, string[]>() // relativePath -> workerIds

    for (const [workerId, files] of workerFiles) {
      for (const filePath of files) {
        if (!fileOwners.has(filePath)) {
          fileOwners.set(filePath, [])
        }
        fileOwners.get(filePath)!.push(workerId)
      }
    }

    for (const [filePath, owners] of fileOwners) {
      if (owners.length > 1) {
        // 冲突：多个 Worker 创建同名文件
        // 先读取所有文件内容，检查是否相同
        const contents: string[] = []
        for (const workerId of owners) {
          const sourcePath = path.join(workspaceRoot, workerId, filePath)
          try {
            const content = await fs.readFile(sourcePath, 'utf-8')
            contents.push(content)
          } catch {
            contents.push('')
          }
        }
        
        const allSame = contents.every(c => c === contents[0])
        
        if (allSame) {
          // 内容相同，只复制一份
          const sourcePath = path.join(workspaceRoot, owners[0], filePath)
          const destPath = path.join(projectPath, filePath)
          if (!isPathInside(destPath, projectPath)) {
            conflicts.push({ file: filePath, workers: owners })
            continue
          }
          await fs.mkdir(path.dirname(destPath), { recursive: true })
          await fs.copyFile(sourcePath, destPath)
          merged.push(filePath)
        } else {
          // 内容不同，自动重命名
          for (const workerId of owners) {
            const sourcePath = path.join(workspaceRoot, workerId, filePath)
            const ext = path.extname(filePath)
            const base = path.basename(filePath, ext)
            const dir = path.dirname(filePath)
            const renamedFile = dir === '.' ? `${base}_${workerId}${ext}` : path.posix.join(dir, `${base}_${workerId}${ext}`)
            const destPath = path.join(projectPath, renamedFile)
            if (!isPathInside(destPath, projectPath)) {
              conflicts.push({ file: renamedFile, workers: [workerId] })
              continue
            }
            await fs.mkdir(path.dirname(destPath), { recursive: true })
            await fs.copyFile(sourcePath, destPath)
            merged.push(renamedFile)
          }
          conflicts.push({ file: filePath, workers: owners })
        }
      } else {
        // 无冲突，复制到主目录
        const sourcePath = path.join(workspaceRoot, owners[0], filePath)
        const destPath = path.join(projectPath, filePath)
        // 安全检查：确保目标路径在项目内
        if (!isPathInside(destPath, projectPath)) {
          conflicts.push({ file: filePath, workers: owners })
          continue
        }
        await fs.mkdir(path.dirname(destPath), { recursive: true })
        await fs.copyFile(sourcePath, destPath)
        merged.push(filePath)
      }
    }

    return { merged, conflicts }
  })
  
  ipcMain.handle('ai:test', async (_event, providerId: string) => {
    return testApiConnection(providerId)
  })
  
  // AI 流式 SSE
  const activeStreams = new Map<string, AbortController>()
  
  ipcMain.on('ai:stream', async (event, requestId: string, providerId: string, messages: any[], tools?: any[], temperature?: number, maxTokens?: number) => {
    // 防御性过滤：移除 content 为空的 assistant 消息（避免 API 报错）
    const validMessages = messages.filter((m: any) => {
      if (m.role === 'assistant') {
        return m.content && String(m.content).trim().length > 0
      }
      return true
    })

    // 如果之前有同名请求，先取消
    const oldController = activeStreams.get(requestId)
    if (oldController) {
      oldController.abort()
    }
    
    const abortController = new AbortController()
    activeStreams.set(requestId, abortController)
    
    const settings = await loadSettings()
    const provider = settings.providers.find((p: any) => p.id === providerId)
    if (!provider) {
      event.sender.send(`ai:stream:chunk:${requestId}`, { type: 'error', error: 'API provider not found' })
      activeStreams.delete(requestId)
      return
    }

    let sendChunk = (chunk: any) => {
      try {
        if (!event.sender.isDestroyed()) {
          event.sender.send(`ai:stream:chunk:${requestId}`, chunk)
        }
      } catch (err) {
        console.error('[SSE] 发送 chunk 失败:', err)
      }
    }

    try {
      const isAnthropic = isAnthropicProvider(provider)
      
      let body: any
      let apiUrl: string
      let headers: any = { 'Content-Type': 'application/json' }
      
      if (isAnthropic) {
        // Anthropic API 格式
        const { messages: anthropicMessages, system } = convertOpenAIMessagesToAnthropic(validMessages)
        body = {
          model: provider.model,
          max_tokens: maxTokens || 4096,
          messages: anthropicMessages,
          ...(system ? { system } : {}),
          ...(tools && tools.length > 0 ? { tools: convertToAnthropicTools(tools) } : {}),
          stream: true
        }
        apiUrl = `${provider.baseUrl}/v1/messages`
        headers['x-api-key'] = provider.apiKey
        headers['anthropic-version'] = '2023-06-01'
        headers['Accept'] = 'text/event-stream'
      } else {
        // OpenAI 兼容格式
        body = {
          model: provider.model,
          messages: validMessages,
          stream: true
        }
        // 测试：恢复 kimi-code 的 tools 参数，看是否能调用工具
        if (maxTokens) {
          body.max_tokens = maxTokens
        }
        if (tools && tools.length > 0) {
          body.tools = tools
        }
        // 部分 reasoning 模型 temperature 限制
        const fixedTempModels = ['kimi-k2.5', 'kimi-for-coding']
        const noTempModels = ['deepseek-reasoner']
        if (fixedTempModels.includes(provider.model)) {
          body.temperature = 1
        } else if (!noTempModels.includes(provider.model)) {
          body.temperature = temperature ?? 0.7
        }
        apiUrl = `${provider.baseUrl}/chat/completions`
        // kimi-code 使用 x-api-key，其他用 Bearer
        if (provider.baseUrl?.includes('kimi.com') && provider.baseUrl?.includes('coding')) {
          headers['x-api-key'] = provider.apiKey
        } else {
          headers['Authorization'] = `Bearer ${provider.apiKey}`
        }
        headers['Accept'] = 'text/event-stream'
      }
      
      const response = await axios.post(
        apiUrl,
        body,
        {
          headers,
          timeout: 300000,
          responseType: 'stream',
          signal: abortController.signal
        }
      )

      console.log(`[API] 流式响应状态: ${response.status}, content-type: ${response.headers['content-type'] || 'unknown'}`)

      if (isAnthropic) {
        // Anthropic SSE 解析
        const stream = response.data as import('stream').Readable
        let buffer = ''
        
        let anthropicDoneSent = false

        stream.on('data', (chunk: Buffer) => {
          if (abortController.signal.aborted) return
          buffer += chunk.toString()
          
          // Anthropic SSE 事件以 \n\n 分隔
          const events = buffer.split('\n\n')
          buffer = events.pop() || ''
          
          for (const eventStr of events) {
            if (!eventStr.trim()) continue
            
            const eventMatch = eventStr.match(/^event: (\w+)/m)
            const dataMatch = eventStr.match(/^data: (.+)/m)
            if (!dataMatch) continue
            
            const eventType = eventMatch?.[1] || ''
            const data = dataMatch[1]
            
            if (data === '[DONE]') {
              anthropicDoneSent = true
              sendChunk({ type: 'done' })
              continue
            }
            
            try {
              const parsed = JSON.parse(data)
              
              switch (eventType) {
                case 'message_start':
                  if (parsed.message?.usage?.input_tokens) {
                    sendChunk({
                      type: 'usage',
                      usage: {
                        inputTokens: parsed.message.usage.input_tokens,
                        outputTokens: 0
                      }
                    })
                  }
                  break
                case 'content_block_delta':
                  if (parsed.delta?.text) {
                    sendChunk({ type: 'content', content: parsed.delta.text })
                  }
                  if (parsed.delta?.thinking) {
                    sendChunk({ type: 'thinking', thinking: parsed.delta.thinking })
                  }
                  break
                case 'message_delta':
                  if (parsed.usage?.output_tokens) {
                    sendChunk({
                      type: 'usage',
                      usage: {
                        inputTokens: 0,
                        outputTokens: parsed.usage.output_tokens
                      }
                    })
                  }
                  break
                case 'message_stop':
                  anthropicDoneSent = true
                  sendChunk({ type: 'done' })
                  break
                case 'error':
                  sendChunk({ type: 'error', error: parsed.error?.message || 'Anthropic API 错误' })
                  break
              }
            } catch {
              // ignore parse errors
            }
          }
        })

        stream.on('end', () => {
          activeStreams.delete(requestId)
          if (!anthropicDoneSent) {
            sendChunk({ type: 'done' })
          }
        })

        stream.on('error', (err: Error) => {
          activeStreams.delete(requestId)
          sendChunk({ type: 'error', error: err.message })
        })
      } else {
        // OpenAI 兼容 SSE 解析
        const stream = response.data as import('stream').Readable
        let buffer = ''
        // 支持并行工具调用：按 index 存储多个工具调用
        const toolCallsByIndex = new Map<number, { id: string; name: string; input: string }>()

        stream.on('data', (chunk: Buffer) => {
          if (abortController.signal.aborted) return
          const chunkStr = chunk.toString()
          buffer += chunkStr
          
          // 方案2：打印原始 SSE 数据（前200字符，避免刷屏）
          console.log('[SSE Raw]', chunkStr.slice(0, 200).replace(/\n/g, '\\n'))
          
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed) continue
            if (!trimmed.startsWith('data:')) {
              // 非 data: 行可能是错误或注释，打印出来
              console.log('[SSE Non-data]', trimmed.slice(0, 100))
              continue
            }
            const data = trimmed.slice(5).trim()
            if (data === '[DONE]') {
              sendChunk({ type: 'done' })
              continue
            }
            try {
              const parsed = JSON.parse(data)
              
              // 如果 parsed 包含 error 字段，直接发送错误
              if (parsed.error) {
                console.error('[SSE Error]', parsed.error)
                sendChunk({ type: 'error', error: parsed.error.message || JSON.stringify(parsed.error) })
                continue
              }
              
              // 调试日志：打印完整 parsed（用于诊断）
              console.log('[SSE Debug] full parsed:', JSON.stringify(parsed).slice(0, 300))
              
              const delta = parsed.choices?.[0]?.delta
              const message = parsed.choices?.[0]?.message
              
              // 方案4：兜底内容提取——尝试更多字段
              let content = delta?.content || delta?.text || message?.content || message?.text || parsed.content || parsed.text || parsed.choices?.[0]?.text || ''
              let reasoning = delta?.reasoning_content || delta?.reasoning || delta?.thinking || message?.reasoning_content || message?.reasoning || message?.thinking || parsed.reasoning_content || parsed.reasoning || parsed.thinking || ''
              
              // 如果 content 还是空的，尝试 kimi 特有的字段
              if (!content) {
                content = delta?.result || parsed.result || delta?.output || parsed.output || ''
              }
              
              console.log('[SSE Debug] extracted content:', content?.slice(0, 50), 'reasoning:', reasoning?.slice(0, 50))
              
              // 如果 content 是空字符串但 reasoning 有内容，将 reasoning 作为 content 显示
              // 注意：现在 UI 有专门的 thinking 模块展示推理过程，不再将 reasoning 混入 content
              if (content) {
                sendChunk({ type: 'content', content })
              }
              if (reasoning) {
                sendChunk({ type: 'thinking', thinking: reasoning })
              }
              
              // 工具调用提取（兼容 delta 和 message 两种格式，以及 kimi-code 格式）
              const toolCalls = delta?.tool_calls || message?.tool_calls || parsed.tool_calls
              if (toolCalls) {
                for (const tc of toolCalls) {
                  const index = tc.index ?? 0
                  // kimi-code 可能返回 arguments 为对象而非 JSON 字符串，统一转为字符串
                  let argStr = ''
                  if (tc.function?.arguments) {
                    if (typeof tc.function.arguments === 'string') {
                      argStr = tc.function.arguments
                    } else {
                      argStr = JSON.stringify(tc.function.arguments)
                    }
                  }
                  if (tc.id && tc.function?.name) {
                    // 新工具调用的开始
                    toolCallsByIndex.set(index, { id: tc.id, name: tc.function.name, input: '' })
                    sendChunk({ type: 'tool_call', toolId: tc.id, toolName: tc.function.name, toolInput: '' })
                    // 如果同一 chunk 中也包含参数，立即累积
                    if (argStr) {
                      const existing = toolCallsByIndex.get(index)
                      if (existing) {
                        existing.input += argStr
                        sendChunk({ type: 'tool_input', toolId: existing.id, toolInput: argStr })
                      }
                    }
                  } else if (argStr) {
                    // 累积工具参数
                    const existing = toolCallsByIndex.get(index)
                    if (existing) {
                      existing.input += argStr
                      sendChunk({ type: 'tool_input', toolId: existing.id, toolInput: argStr })
                    }
                  }
                }
              }
              if (parsed.usage) {
                sendChunk({
                  type: 'usage',
                  usage: {
                    inputTokens: parsed.usage.prompt_tokens || 0,
                    outputTokens: parsed.usage.completion_tokens || 0
                  }
                })
              }
            } catch (err) {
              // 解析 JSON 失败，打印出来看看
              console.log('[SSE Parse Error] data:', data.slice(0, 100))
            }
          }
        })

        // 方案3：空响应检测——记录是否发送过任何内容
        let hasSentAnyContent = false
        let openAIDoneSent = false
        const originalSendChunk = sendChunk
        sendChunk = (chunk: any) => {
          if (chunk.type === 'content' || chunk.type === 'thinking') {
            hasSentAnyContent = true
          }
          if (chunk.type === 'done') {
            openAIDoneSent = true
          }
          originalSendChunk(chunk)
        }

        stream.on('end', () => {
          activeStreams.delete(requestId)
          // 方案3：如果整个流没有任何内容，发送错误
          if (!hasSentAnyContent) {
            console.error('[SSE] 流结束但没有任何内容返回')
            sendChunk({ type: 'error', error: 'API 返回了空响应，没有内容或推理数据' })
          }
          if (!openAIDoneSent) {
            sendChunk({ type: 'done' })
          }
        })

        stream.on('error', (err: Error) => {
          activeStreams.delete(requestId)
          sendChunk({ type: 'error', error: err.message })
        })
      }
    } catch (err: any) {
      activeStreams.delete(requestId)
      if (err.name === 'AbortError' || err.code === 'ECONNABORTED') {
        sendChunk({ type: 'error', error: '请求已取消' })
        return
      }
      let msg = err.message || '未知错误'
      if (err.response) {
        const status = err.response.status
        if (isAnthropicProvider(provider)) {
          const anthropicError = err.response.data?.error?.message || err.response.data?.message
          if (anthropicError) {
            msg = `API 错误：${anthropicError}`
          }
        } else {
          const errorData = err.response.data?.error
          if (status === 401) msg = 'API Key 无效或已过期'
          else if (status === 429) msg = '请求过于频繁'
          else if (status === 400) msg = errorData?.message || '请求参数错误'
          else msg = errorData?.message || `HTTP ${status}`
        }
      } else if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
        msg = `无法连接到 API 服务器：${provider.baseUrl}`
      }
      sendChunk({ type: 'error', error: msg })
    }
  })
  
  ipcMain.on('ai:stream:cancel', (_event, requestId: string) => {
    const controller = activeStreams.get(requestId)
    if (controller) {
      controller.abort()
      activeStreams.delete(requestId)
    }
  })
  
  // CUA 计算机操作
  ipcMain.handle('cua:execute', async (_event, action: any) => {
    const { CUAHandler } = await import('./cua-handler')
    const handler = new CUAHandler()
    return handler.executeAction(action)
  })
  
  // 浏览器自动化（Kimi WebBridge）
  ipcMain.handle('browser:navigate', async (_event, url: string) => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.navigate(url)
  })
  ipcMain.handle('browser:screenshot', async () => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.screenshot()
  })
  ipcMain.handle('browser:click', async (_event, selector: string) => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.click(selector)
  })
  ipcMain.handle('browser:fill', async (_event, selector: string, value: string) => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.fill(selector, value)
  })
  ipcMain.handle('browser:evaluate', async (_event, code: string) => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.evaluate(code)
  })
  ipcMain.handle('browser:snapshot', async () => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.snapshot()
  })
  ipcMain.handle('browser:check', async () => {
    const { browserHandler } = await import('./browser-handler')
    return browserHandler.checkWebBridge()
  })
  
  // 系统检测与引导
  ipcMain.handle('system:check', async () => {
    const { dockerSandbox } = await import('./docker-sandbox')
    const { browserHandler } = await import('./browser-handler')
    const [docker, webbridge, dockerImage] = await Promise.all([
      dockerSandbox.checkDocker(),
      browserHandler.checkWebBridge(),
      dockerSandbox.checkImageExists()
    ])
    return { docker, webbridge, dockerImage }
  })
  ipcMain.handle('docker:buildImage', async () => {
    const { dockerSandbox } = await import('./docker-sandbox')
    const success = await dockerSandbox.buildImage()
    return {
      success,
      message: success ? 'Docker 镜像构建成功' : '构建失败，请检查 Docker 是否已安装并运行'
    }
  })
}

// ===== 系统托盘 =====
let tray: Tray | null = null

function createTray() {
  if (tray) return

  // 尝试加载项目图标，找不到则使用空图标（Electron 会在打包时自动处理图标）
  let trayIcon: Electron.NativeImage
  const iconPath = path.join(app.getAppPath(), 'public', 'icon.ico')
  if (existsSync(iconPath)) {
    trayIcon = nativeImage.createFromPath(iconPath)
  } else {
    // 创建一个 16x16 的空白图标作为占位（打包时替换为真实图标）
    const emptyIcon = nativeImage.createEmpty()
    trayIcon = emptyIcon
  }

  tray = new Tray(trayIcon)
  tray.setToolTip('Loop')

  // 右键菜单
  const contextMenu = Menu.buildFromTemplate([
    {
      label: '打开 Loop',
      click: () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore()
          mainWindow.show()
          mainWindow.focus()
        } else {
          createWindow()
        }
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        // 标记为真正退出，不再拦截 close 事件
        isQuitting = true
        app.quit()
      }
    }
  ])
  tray.setContextMenu(contextMenu)

  // 单击托盘图标恢复窗口
  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        if (mainWindow.isMinimized()) {
          mainWindow.restore()
          mainWindow.focus()
        } else {
          mainWindow.hide()
        }
      } else {
        mainWindow.show()
        mainWindow.focus()
      }
    } else {
      createWindow()
    }
  })
}

// 标记是否真正退出（用于区分用户点击「退出」和点击关闭按钮）
let isQuitting = false

// ===== 窗口创建 =====
let mainWindow: BrowserWindow | null

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    titleBarStyle: 'hiddenInset',
    show: false, // 先隐藏，等加载完成后再显示，避免闪烁
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  // 加载完成后再显示窗口
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  // 拦截关闭按钮：用户点击 × 时不退出，而是隐藏到托盘
  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // 初始化系统托盘
  createTray()
}

// ===== 应用生命周期 =====
app.whenReady().then(() => {
  registerIPCHandlers()
  createWindow()

  // 设置进程优先级为高，避免 Windows 效率模式限制资源
  try {
    if (process.platform === 'win32') {
      os.setPriority(process.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL)
      console.log('[Priority] 进程优先级已设置为 Above Normal，避免 Windows 效率模式限制')
    }
  } catch (err) {
    console.log('[Priority] 设置进程优先级失败:', err)
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    } else if (mainWindow) {
      // 从 Dock（macOS）或任务栏（Windows）点击图标恢复窗口
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  })
})

// 在真正退出前清理托盘图标
app.on('before-quit', () => {
  isQuitting = true
})

app.on('will-quit', () => {
  if (tray) {
    tray.destroy()
    tray = null
  }
})

app.on('window-all-closed', () => {
  // 不再直接退出，保留托盘
  // macOS 上保持默认行为（Dock 图标还在），Windows 上也不退出
  if (process.platform === 'darwin') {
    // macOS 上即使没有窗口也保持应用运行
  } else {
    // Windows/Linux：不退出，保留托盘
  }
})
