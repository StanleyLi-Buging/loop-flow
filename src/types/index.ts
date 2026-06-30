// ===== 数据库类型定义 =====

export type SkillScope = 'global' | 'project';

export interface Skill {
  id: string;
  name: string;
  description: string;
  content: string; // SKILL.md 的内容（运行时缓存，不持久化）
  contentFilePath: string; // 内容文件存储路径（在 ~/.loop-app/skills/ 下）
  scope: SkillScope;
  projectIds: string[]; // scope 为 project 时生效
  groupId: string | null; // 所属分组
  createdAt: string;
  updatedAt: string;
  source: 'import' | 'review_export'; // 来源：导入或项目复盘导出
}

export interface SkillGroup {
  id: string;
  name: string;
  createdAt: string;
}

export interface ReferenceCase {
  id: string;
  name: string; // 文件名或文件夹名
  filePath: string; // 文件路径或文件夹路径
  type: 'file' | 'directory'; // 案例类型
  fileEntries?: string[]; // 文件夹内的文件列表（仅 directory 类型）
  skillId: string; // 所属 Skill
  summary: string; // AI 生成的技术摘要
  scope: SkillScope;
  projectIds: string[];
  createdAt: string;
}

// ===== 核心类型定义 =====

// AI 流式事件
export interface StreamChunk {
  type: 'content' | 'thinking' | 'tool_call' | 'tool_input' | 'usage' | 'done' | 'error';
  content?: string;
  thinking?: string;
  toolName?: string;
  toolId?: string;
  toolInput?: string;
  usage?: { inputTokens: number; outputTokens: number };
  error?: string;
}

export interface StreamRequest {
  providerId: string;
  messages: { role: string; content: string }[];
  tools?: ToolDefinition[];
  stream: true;
  temperature?: number;
  maxTokens?: number;
}

export interface Project {
  id: string;
  name: string;
  path: string;
  createdAt: string;
  updatedAt: string;
  config: LoopConfig;
  state: LoopState;
}

export interface LoopConfig {
  agents: AgentConfig[];
  edges: FlowEdge[];
  acceptanceCriteria: AcceptanceCriterion[];
  controlMode: ControlMode;
  failThreshold: number;
  upgradeMode: UpgradeMode;
  designConversation?: AgentMessage[];
}

export interface AgentConfig {
  id: string;
  name: string;
  role: 'director' | 'worker' | 'reviewer' | 'custom';
  systemPrompt: string;
  description: string;
  apiKeyId: string | null; // null = use global default
  position: { x: number; y: number };
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  animated: boolean;
}

export interface AcceptanceCriterion {
  id: string;
  description: string;
  checked: boolean;
}

export interface LoopState {
  status: 'idle' | 'planning' | 'working' | 'reviewing' | 'upgrading' | 'completed' | 'paused';
  currentAgentId: string | null;
  iteration: number;
  failCount: number;
  previousPlan: string;
  messages: AgentMessage[];
  logs: ExecutionLog[];
}

export interface AgentMessage {
  id: string;
  agentId: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  imageData?: string; // base64 编码的截图数据（用于 CUA computer 工具）
  timestamp: string;
  tokenCount?: number;
  toolCallId?: string; // 工具调用结果关联 ID
  toolCalls?: Array<{ id: string; name: string; input: any }>; // 助手消息中的工具调用
  // 新增：AI 思考过程（可展开查看，默认收起）
  thinking?: string;
  // 新增：工具调用实时信息（可展开查看，默认收起）
  toolCallInfo?: {
    toolId: string;
    toolName: string;
    input: string;
    result?: string;
    error?: string;
    status: 'running' | 'completed' | 'error';
  };
}

export interface ExecutionLog {
  id: string;
  agentId: string;
  type: 'info' | 'warning' | 'error' | 'success';
  message: string;
  timestamp: string;
}

export type ControlMode = 'manual' | 'semi-auto' | 'full-auto';
export type UpgradeMode = 'semi-auto' | 'full-auto';

export interface PermissionSettings {
  readFile: PermissionLevel;
  writeFile: PermissionLevel;
  executeCode: PermissionLevel;
  installDependency: PermissionLevel;
  networkAccess: PermissionLevel;
  systemPathAccess: PermissionLevel;
  dangerousOperation: PermissionLevel;
}

export type PermissionLevel = 'allow' | 'ask' | 'deny';

export interface PendingPermission {
  id: string;
  type: keyof PermissionSettings;
  description: string;
  operation: string;
  resolve: (value: boolean) => void;
}

// 检查点（用于崩溃恢复）
export interface Checkpoint {
  version: string;
  timestamp: string;
  currentRound: number;
  previousPlan: string | null;
  designConversation: AgentMessage[];
  acceptanceCriteria: AcceptanceCriterion[];
  failCount: number;
  maxRounds: number;
  messages: AgentMessage[];
  isRunning: boolean;
  lastPhase: 'director' | 'worker' | 'reviewer' | 'merge' | null;
  workerOutputs?: { workerId: string; workerName: string; output: string }[];
  reviewResults?: { workerId: string; workerName: string; reviewText: string; passed: boolean }[];
}

export interface AIProviderConfig {
  id: string;
  name: string;
  provider: 'kimi' | 'kimi-code' | 'deepseek' | 'zai' | 'openai' | 'anthropic' | 'siliconflow' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  isDefault: boolean;
}

export interface AppSettings {
  passwordHash: string | null;
  hasPassword: boolean;
  providers: AIProviderConfig[];
  defaultProvider: string | null;
  permissions: PermissionSettings;
  theme: 'light' | 'dark';
  language: 'zh-CN' | 'en-US';
  githubRepo?: string;
  recentProjects?: { id: string; name: string; path: string }[];
  dockerSandbox?: {
    enabled: boolean;
    image: string;
  };
}

export interface ManualTask {
  id: string;
  description: string;
  solution: string;
  completed: boolean;
}

// Tool 定义（OpenAI 函数 calling 格式）
export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, any>;
      required?: string[];
    };
  };
}

// Engine 事件（CodeWhale 风格）
export type EngineEvent =
  | { type: 'turn_start'; agentId: string; turn: number }
  | { type: 'message_delta'; agentId: string; content: string }
  | { type: 'thinking_delta'; agentId: string; content: string }
  | { type: 'tool_call_start'; agentId: string; toolId: string; toolName: string; input: any }
  | { type: 'tool_input_delta'; agentId: string; toolId: string; content: string }
  | { type: 'tool_call_complete'; agentId: string; toolId: string; result: any; error?: string }
  | { type: 'message_complete'; agentId: string; content: string }
  | { type: 'turn_complete'; agentId: string; status: 'success' | 'error' | 'interrupted' }
  | { type: 'status'; agentId: string; message: string }
  | { type: 'error'; agentId: string; error: string }
  | { type: 'approval_request'; agentId: string; toolName: string; description: string; resolve: (approved: boolean) => void }
  | { type: 'subagent_start'; parentId: string; childId: string; task: string }
  | { type: 'subagent_complete'; parentId: string; childId: string; result: string }
  | { type: 'context_compacted'; agentId: string; before: number; after: number }
  | { type: 'engine_stopped' }
  | { type: 'engine_paused' }
  | { type: 'engine_resumed' };

// IPC API 类型
export interface IPCAPI {
  // 项目
  createProject: (name: string, folderPath: string) => Promise<Project>;
  loadProject: (projectPath: string) => Promise<Project>;
  deleteProject: (projectPath: string) => Promise<{ success: boolean }>;
  saveProjectConfig: (projectPath: string, config: LoopConfig) => Promise<void>;
  saveProjectState: (projectPath: string, state: LoopState) => Promise<void>;
  listProjects: () => Promise<{ id: string; name: string; path: string }[]>;
  
  // 文件操作
  readFile: (projectPath: string, relativePath: string) => Promise<string>;
  writeFile: (projectPath: string, relativePath: string, content: string) => Promise<void>;
  listFiles: (projectPath: string, relativePath: string) => Promise<string[]>;
  executeCode: (projectPath: string, command: string, cwd?: string) => Promise<{ stdout: string; stderr: string; exitCode: number }>;
  selectFolder: () => Promise<string | null>;
  selectFile: () => Promise<string | null>;
  readFileAbsolute: (filePath: string) => Promise<string>;
  listDirectory: (dirPath: string) => Promise<string[]>;
  
  // 数据库持久化
  dbLoad: () => Promise<{ skills: any[]; skillGroups: any[]; referenceCases: any[] }>;
  dbSave: (data: { skills?: any[]; skillGroups?: any[]; referenceCases?: any[] }) => Promise<void>;
  skillSaveFile: (skillId: string, filePath: string, content: string) => Promise<string>;
  skillReadFile: (filePath: string) => Promise<string>;
  skillFileExists: (filePath: string) => Promise<boolean>;
  
  // 配置
  getSettings: () => Promise<AppSettings>;
  saveSettings: (settings: AppSettings) => Promise<void>;
  verifyPassword: (password: string) => Promise<boolean>;
  setPassword: (password: string) => Promise<void>;
  resetPassword: (confirmText: string) => Promise<void>;
  
  // AI API（通过主进程代理，避免 CORS）
  chatWithAI: (providerId: string, messages: { role: string; content: string }[]) => Promise<{ content: string; tokenCount: number }>;
  testApiConnection: (providerId: string) => Promise<{ success: boolean; message: string }>;
  
  // AI 流式（SSE 实时推送）
  streamChat: (requestId: string, providerId: string, messages: any[], tools?: ToolDefinition[], temperature?: number, maxTokens?: number) => void;
  cancelStreamChat: (requestId: string) => void;
  onStreamChunk: (requestId: string, callback: (chunk: StreamChunk) => void) => void;
  offStreamChunk: (requestId: string) => void;
  
  // 聊天记录
  saveChatHistory: (projectPath: string, messages: AgentMessage[]) => Promise<void>;
  loadChatHistory: (projectPath: string) => Promise<AgentMessage[]>;
  
  // 工作空间
  createWorkspace: (projectPath: string, workerId: string) => Promise<{ success: boolean; workspacePath: string }>;
  mergeWorkspaces: (projectPath: string, workerIds: string[]) => Promise<{ merged: string[]; conflicts: { file: string; workers: string[] }[] }>;
  
  // CUA 计算机操作
  executeComputerAction: (action: any) => Promise<{ base64: string; width: number; height: number }>;
  
  // 浏览器自动化
  browserNavigate: (url: string) => Promise<{ success: boolean; url: string; error?: string }>;
  browserScreenshot: () => Promise<{ success: boolean; base64?: string; error?: string }>;
  browserClick: (selector: string) => Promise<{ success: boolean; error?: string }>;
  browserFill: (selector: string, value: string) => Promise<{ success: boolean; error?: string }>;
  browserEvaluate: (code: string) => Promise<{ success: boolean; result?: any; error?: string }>;
  browserSnapshot: () => Promise<{ success: boolean; content?: string; error?: string }>;
  browserCheck: () => Promise<boolean>;
  
  // 系统检测与引导
  systemCheck: () => Promise<{ docker: boolean; webbridge: boolean; dockerImage: boolean }>;
  dockerBuildImage: () => Promise<{ success: boolean; message: string }>;
  
  // 打开外部链接
  openExternal: (url: string) => Promise<void>;
  
  // 检查点
  checkpointSave: (projectPath: string, checkpoint: Checkpoint) => Promise<void>;
  checkpointLoad: (projectPath: string) => Promise<Checkpoint | null>;
  checkpointDelete: (projectPath: string) => Promise<void>;
  
  // 事件监听
  onExecutionLog: (callback: (log: ExecutionLog) => void) => void;
  onPermissionRequest: (callback: (req: PendingPermission) => void) => void;
}

// 浏览器状态（用于 store）
export interface BrowserState {
  url: string;
  screenshot: string | null;
  available: boolean;
  loading: boolean;
}
