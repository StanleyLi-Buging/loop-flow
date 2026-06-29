# Loop 技术架构设计

## 1. 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                      Electron 主进程                          │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  IPC 处理器  │  │ 文件系统管理 │  │ 代码执行沙箱        │  │
│  │             │  │             │  │ (child_process)    │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ 配置管理     │  │ API Key 加密│  │ 项目生命周期管理    │  │
│  │             │  │ (AES-256)   │  │                   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────┬─────────────────────────────────┘
                            │ IPC (Preload 安全桥接)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                     React 渲染进程                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ 思维导图引擎 │  │ 聊天面板    │  │ 设置/权限管理       │  │
│  │ React Flow  │  │             │  │                     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Loop 状态机  │  │ AI 客户端   │  │ 项目文件树         │  │
│  │ Zustand     │  │ Axios       │  │                     │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## 2. 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 桌面框架 | Electron 28 | 跨平台桌面应用壳 |
| 前端框架 | React 18 + TypeScript | UI 渲染 |
| 状态管理 | Zustand | 全局状态 |
| 思维导图 | React Flow 11 | 节点/连线可视化 |
| 样式 | Tailwind CSS 3 | 原子化 CSS |
| 动画 | Framer Motion | 交互动画 |
| 图标 | Lucide React | SVG 图标（无 emoji） |
| 构建 | Vite 5 | 快速开发构建 |
| 打包 | electron-builder | 生成 .exe / 安装包 |

## 3. 核心模块设计

### 3.1 Electron 主进程 (src/main/)

```typescript
// 核心职责：
// 1. 窗口管理
// 2. 文件系统操作（安全沙箱）
// 3. 代码执行（child_process）
// 4. 配置存储（加密）
// 5. IPC 安全桥接

ipcMain.handle('project:create', (folderPath) => ...)
ipcMain.handle('project:read', (projectPath) => ...)
ipcMain.handle('project:write', (projectPath, content) => ...)
ipcMain.handle('code:execute', (command, cwd) => ...)
ipcMain.handle('api:fetch', (config) => ...)
ipcMain.handle('config:save', (key, value) => ...)
ipcMain.handle('config:load', (key) => ...)
ipcMain.handle('password:verify', (password) => ...)
ipcMain.handle('password:reset', () => ...)
```

### 3.2 渲染进程 (src/renderer/)

```
pages/
  ├── App.tsx                 # 根组件，路由/布局
  ├── Layout.tsx              # Kimi Work 风格布局
  ├── FlowCanvas.tsx          # 思维导图画布
  ├── ChatPanel.tsx           # 右侧面板
  ├── ProjectList.tsx         # 左侧项目列表
  ├── Settings.tsx            # 设置页
  └── PasswordPrompt.tsx      # 密码验证弹窗

components/
  ├── AgentNode.tsx           # 思维导图节点组件
  ├── AgentEdge.tsx           # 连线动画组件
  ├── ChatMessage.tsx         # 聊天消息组件
  ├── Checklist.tsx           # 验收标准清单
  ├── PermissionModal.tsx     # 权限询问弹窗
  ├── ManualChecklist.tsx     # 手动操作清单
  └── svg/                    # 所有 SVG 图标

hooks/
  ├── useProject.ts           # 项目操作
  ├── useAgentFlow.ts         # Loop 执行逻辑
  ├── useAIChat.ts            # AI 对话
  └── usePermission.ts        # 权限检查

store/
  └── index.ts                # Zustand 全局状态
```

### 3.3 数据流

```
用户操作 → UI 事件 → Zustand Store → IPC 调用 → 主进程
                                              ↓
AI 响应 ← 状态更新 ← Store 更新 ← IPC 返回 ← Node.js
```

## 4. 状态设计 (Zustand)

```typescript
interface AppState {
  // 项目
  currentProject: Project | null;
  projects: Project[];
  
  // Loop 架构
  agents: Agent[];
  edges: Edge[];
  loopConfig: LoopConfig;
  
  // 执行状态
  isRunning: boolean;
  isPaused: boolean;
  currentAgent: string | null;
  executionQueue: Message[];
  
  // 权限
  permissions: PermissionSettings;
  pendingPermissions: PendingPermission[];
  
  // UI
  selectedAgent: string | null;
  rightPanelOpen: boolean;
  theme: 'light' | 'dark';
}
```

## 5. Loop 执行引擎

```typescript
class LoopEngine {
  // 状态机
  private state: 'idle' | 'planning' | 'working' | 'reviewing' | 'upgrading';
  
  // 执行循环
  async run() {
    while (this.shouldContinue()) {
      if (this.isPaused) await this.waitForResume();
      
      // 1. 总监制定计划
      await this.director.plan();
      if (this.controlMode === 'manual') await this.waitForApproval();
      
      // 2. 工作员执行
      await this.worker.execute();
      
      // 3. 审核员验收
      const passed = await this.reviewer.check();
      
      if (passed) {
        // 通过，进入下一轮
      } else {
        // 失败计数
        this.failCount++;
        if (this.failCount >= this.failThreshold) {
          // 升级处理
          await this.director.upgrade();
          await this.waitForUserApproval(); // 或全自动
        }
      }
    }
  }
}
```

## 6. AI 集成

### 6.1 API 接口

```typescript
interface AIProvider {
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  
  chat(messages: Message[]): Promise<Response>;
}

// Kimi Code API
class KimiProvider implements AIProvider {
  baseUrl = 'https://api.moonshot.cn/v1';
  // ...
}

// OpenAI 兼容
class OpenAIProvider implements AIProvider {
  baseUrl = 'https://api.openai.com/v1';
  // ...
}
```

### 6.2 角色提示词

每个角色有独立的 System Prompt + 对话历史：
- 总监：负责理解用户需求、协调团队、生成架构
- 工作员：根据任务要求产出代码/文本
- 审核员：根据验收标准逐项检查，执行代码测试

## 7. 安全设计

### 7.1 API Key 加密
- 使用 AES-256 加密存储
- 密钥派生自用户密码（PBKDF2）
- 明文仅在内存中，绝不写入文件

### 7.2 代码执行沙箱
- 使用 child_process.spawn
- 限制工作目录为项目 src/
- 禁止访问系统路径（权限控制）
- 超时限制（默认 60 秒）

### 7.3 权限系统
- 每项操作前检查权限设置
- "询问"模式弹出确认框
- 危险操作（删除、系统命令）默认拒绝

## 8. 文件系统规范

```
ProjectFolder/
├── .loop/
│   ├── chat_logs/
│   │   ├── director.json     # 总监对话历史
│   │   ├── worker.json       # 工作员对话历史
│   │   └── reviewer.json     # 审核员对话历史
│   ├── config.json           # Loop 配置
│   └── state.json            # 运行状态（可恢复）
├── docs/
│   ├── requirements.md       # 需求文档
│   ├── design.md             # 设计文档
│   └── notes/                # 其他笔记
└── src/
    └── [项目产出文件]         # 代码、文本等
```

## 9. 开发阶段

| 阶段 | 内容 | 交付物 |
|------|------|--------|
| Phase 1 | 基础框架 + 布局 + 思维导图 | 可运行的窗口 + 画布 |
| Phase 2 | API Key + 对话系统 + 角色系统 | 能和 AI 对话 + 设计 Loop |
| Phase 3 | 执行引擎 + 审核 + 权限 | Loop 能自动运行 |
| Phase 4 | 动画 + 主题 + 打包 | 完整的 .exe |
