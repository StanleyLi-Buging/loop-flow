# LoopFlow

<p align="center">
  <strong>多 Agent 协作式软件开发工具</strong> / <strong>Multi-Agent Collaborative Software Development Tool</strong>
</p>

<p align="center">
  <a href="#快速开始">快速开始</a> •
  <a href="#功能特性">功能特性</a> •
  <a href="#使用指南">使用指南</a> •
  <a href="#技术栈">技术栈</a> •
  <a href="#路线图">路线图</a>
</p>

<p align="center">
  <a href="#quick-start">Quick Start</a> •
  <a href="#features">Features</a> •
  <a href="#usage-guide">Usage Guide</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#roadmap">Roadmap</a>
</p>

---

## 简介 / Introduction

**LoopFlow** 是一款基于多 Agent 协作的桌面软件开发工具。通过模拟真实软件开发团队的角色分工（总监、工作员、审核员），利用 AI 自动完成从需求分析到代码生成、验收测试的完整流程。

**LoopFlow** is a desktop software development tool based on multi-agent collaboration. It simulates real software development team roles (Director, Worker, Reviewer) and leverages AI to automate the complete workflow from requirement analysis to code generation and acceptance testing.

---

## 功能特性 / Features

| 功能 | Feature | 说明 | Description |
|------|---------|------|-------------|
| 🤖 AI 团队组建 | AI Team Assembly | AI 自动根据需求建议最优团队配置 | AI automatically suggests optimal team configuration based on requirements |
| 🧠 思维导图画布 | Mind Map Canvas | 拖拽式配置 Agent 角色与协作关系 | Drag-and-drop configuration of agent roles and collaboration relationships |
| 💬 实时协作讨论 | Real-time Collaboration | 团队讨论模式，支持点对点通信 | Team discussion mode with peer-to-peer communication support |
| 📁 工作空间隔离 | Workspace Isolation | 每个 Worker 独立工作目录，避免文件冲突 | Each worker has an independent workspace to avoid file conflicts |
| ✅ 智能验收 | Smart Review | 自动检查代码质量与验收标准 | Automatic code quality and acceptance criteria checking |
| ⏱️ 检查点恢复 | Checkpoint Recovery | 崩溃后从上次进度恢复，不丢失工作 | Resume from last checkpoint after crash without losing work |
| 🎨 多主题支持 | Multi-theme Support | 浅色/深色模式一键切换 | Light/dark mode toggle |
| 🌐 中英双语 | Bilingual | 完整的中英文界面支持 | Complete Chinese and English UI support |
| 🔐 密码保护 | Password Protection | AES-256 加密存储 API Key | AES-256 encrypted API Key storage |
| ⚡ 多模型支持 | Multi-model Support | 支持 Kimi、GPT、Claude、DeepSeek 等 | Supports Kimi, GPT, Claude, DeepSeek, etc. |

---

## 快速开始 / Quick Start

### 系统要求 / System Requirements

- **操作系统 / OS**: Windows 10/11 (macOS 和 Linux 支持正在开发中)
- **Node.js**: >= 18.0.0
- **npm**: >= 9.0.0

### 安装 / Installation

```bash
# 克隆仓库 / Clone the repository
git clone https://github.com/StanleyLi-Bugging/loop-flow.git
cd loop-flow

# 安装依赖 / Install dependencies
npm install

# 启动开发模式 / Start development mode
npm run dev
```

### 打包 / Build

```bash
# Windows 安装程序 / Windows installer
npm run build:win

# 输出目录 / Output directory
# release/LoopFlow Setup 1.0.0.exe
```

---

## 使用指南 / Usage Guide

### 1. 首次启动 / First Launch

1. 设置应用密码（用于加密 API Key）/ Set application password (for encrypting API Key)
2. 进入「设置」→「API Key 管理」添加 AI 服务商 / Go to "Settings" → "API Key Management" to add AI provider
3. 创建新项目或选择默认架构 / Create a new project or choose default architecture

### 2. 配置 AI 服务商 / Configure AI Provider

支持以下服务商 / Supported providers:

| 服务商 | Provider | 官网 | Website |
|--------|----------|------|---------|
| 月之暗面 (Kimi) | Moonshot AI | [platform.moonshot.cn](https://platform.moonshot.cn) | [platform.moonshot.cn](https://platform.moonshot.cn) |
| OpenAI | OpenAI | [openai.com](https://openai.com) | [openai.com](https://openai.com) |
| Anthropic | Anthropic | [anthropic.com](https://anthropic.com) | [anthropic.com](https://anthropic.com) |
| DeepSeek | DeepSeek | [platform.deepseek.com](https://platform.deepseek.com) | [platform.deepseek.com](https://platform.deepseek.com) |

### 3. 创建团队 / Create Team

**方式一：AI 自动设计 / Method 1: AI Auto-Design**
- 在新建项目时选择「AI 设计团队」/ Select "AI Design Team" when creating a new project
- AI 会根据需求自动推荐角色数量和类型 / AI will automatically recommend role count and types based on requirements
- 支持 3-10 人团队 / Supports teams of 3-10 members

**方式二：手动配置 / Method 2: Manual Configuration**
- 在画布上拖拽创建节点 / Drag and drop nodes on the canvas
- 双击节点编辑角色信息 / Double-click node to edit role information
- 支持自定义系统提示词 / Supports custom system prompts

### 4. 开始执行 / Start Execution

1. 点击顶部「开始运行」按钮 / Click the "Start" button at the top
2. 如果是首次运行，需要确认需求 / If first run, confirm requirements
3. 选择控制模式：手动 / 半自动 / 全自动 / Select control mode: Manual / Semi-auto / Full-auto
4. 观察右侧聊天面板中的实时执行日志 / Observe real-time execution logs in the right chat panel

### 5. 控制模式 / Control Modes

| 模式 | Mode | 说明 | Description |
|------|------|------|-------------|
| 手动 | Manual | 每一步都需用户确认 | User confirmation required at every step |
| 半自动 | Semi-auto | 失败升级时询问用户 | Ask user when failure upgrade is triggered |
| 全自动 | Full-auto | AI 自主执行 | AI executes autonomously |

---

## 技术栈 / Tech Stack

| 层级 | Layer | 技术 | Technology | 说明 | Description |
|------|-------|------|------------|------|-------------|
| 桌面框架 | Desktop | Electron 28 | Electron 28 | 跨平台桌面壳 | Cross-platform desktop shell |
| 前端框架 | Frontend | React 18 + TypeScript | React 18 + TypeScript | UI 渲染 | UI rendering |
| 状态管理 | State | Zustand | Zustand | 全局状态管理 | Global state management |
| 可视化 | Visualization | React Flow 11 | React Flow 11 | 节点/连线画布 | Node/edge canvas |
| 样式 | Styling | Tailwind CSS 3 | Tailwind CSS 3 | 原子化 CSS | Atomic CSS |
| 动画 | Animation | Framer Motion | Framer Motion | 交互动画 | Interaction animations |
| 编辑器 | Editor | Monaco Editor | Monaco Editor | 代码编辑器 | Code editor |
| 构建 | Build | Vite 5 | Vite 5 | 快速开发构建 | Fast development build |
| 打包 | Packaging | electron-builder | electron-builder | 生成安装程序 | Generate installer |
| 图标 | Icons | Lucide React | Lucide React | SVG 图标库 | SVG icon library |

---

## 核心架构 / Core Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Electron 主进程 / Main Process            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  IPC 处理器  │  │ 文件系统管理 │  │ 代码执行沙箱        │  │
│  │  IPC Handler│  │ File System │  │ Code Sandbox      │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ 配置管理     │  │ API Key 加密│  │ 检查点持久化       │  │
│  │ Config Mgmt │  │ AES-256     │  │ Checkpoint Save   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────┬─────────────────────────────────┘
                            │ IPC (Preload 安全桥接 / Secure Bridge)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│              React 渲染进程 / Renderer Process               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ 思维导图引擎 │  │ 聊天面板    │  │ 设置/权限管理       │  │
│  │ React Flow  │  │ Chat Panel  │  │ Settings/Permissions│  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Loop 引擎    │  │ AI 客户端   │  │ 项目文件树         │  │
│  │ Loop Engine │  │ AI Client   │  │ Project File Tree   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### 执行循环 / Execution Loop

```
Director 计划 → 团队讨论 (P2P) → Worker 执行 → 合并结果 → Reviewer 验收
     ↑                                                              │
     └────────────────────── 失败升级 / Upgrade ───────────────────┘
```

---

## 文件结构 / Project Structure

```
loop-flow/
├── src/
│   ├── main/                    # Electron 主进程 / Main Process
│   │   ├── index.ts             # 主进程入口 / Entry
│   │   └── preload.ts           # 安全桥接 / Preload Script
│   ├── renderer/
│   │   ├── components/          # UI 组件 / UI Components
│   │   │   ├── FlowCanvas.tsx   # 思维导图画布 / Mind Map Canvas
│   │   │   ├── ChatPanel.tsx    # 聊天面板 / Chat Panel
│   │   │   ├── AgentNode.tsx    # Agent 节点 / Agent Node
│   │   │   └── ...
│   │   ├── hooks/               # 自定义 Hooks
│   │   │   ├── useLoopEngine.ts # Loop 执行引擎 / Loop Engine
│   │   │   └── useProject.ts    # 项目管理 / Project Management
│   │   ├── engine/              # AI 执行引擎 / AI Engine
│   │   │   ├── engine.ts       # Agent 引擎 / Agent Engine
│   │   │   ├── context.ts       # 工具上下文 / Tool Context
│   │   │   └── tools.ts         # 工具定义 / Tool Definitions
│   │   ├── store/               # 状态管理 / State Management
│   │   ├── i18n/                # 国际化 / Internationalization
│   │   └── types/               # 类型定义 / Type Definitions
│   └── public/                  # 静态资源 / Static Assets
│       └── icon.ico             # 应用图标 / App Icon
├── release/                      # 构建输出 / Build Output
├── .gitignore
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

---

## 路线图 / Roadmap

### P0（已完成）/ Completed ✅

- [x] Worker 工作空间隔离 / Workspace isolation
- [x] 文件冲突检测 / File conflict detection
- [x] Worker 超时保护 / Worker timeout protection
- [x] 故障隔离 / Fault isolation
- [x] 多模型支持 / Multi-model support
- [x] 检查点恢复 / Checkpoint recovery
- [x] 点对点通信 / Peer-to-peer communication

### P1（已完成）/ Completed ✅

- [x] 任务结果合并 / Task result merging
- [x] 检查点持久化 / Checkpoint persistence
- [x] 点对点通信增强 / P2P communication enhancement
- [x] 合并冲突智能处理 / Smart merge conflict handling

### P2（进行中）/ In Progress 🚧

- [ ] 可视化依赖图 / Visual dependency graph
- [ ] 动态计划调整 / Dynamic plan adjustment
- [ ] 完整执行日志 / Complete execution logs

### P3（规划中）/ Planned 📋

- [ ] 故障注入测试 / Chaos engineering
- [ ] 输出质量评分 / Output quality scoring
- [ ] Token 消耗监控 / Token consumption monitoring
- [ ] 计划对比 A/B 测试 / Plan A/B testing

---

## 贡献指南 / Contributing

我们欢迎所有形式的贡献！/ We welcome all forms of contribution!

1. **Fork** 本仓库 / **Fork** this repository
2. 创建你的功能分支 / Create your feature branch: `git checkout -b feature/amazing-feature`
3. 提交改动 / Commit your changes: `git commit -m 'feat: add amazing feature'`
4. 推送到分支 / Push to the branch: `git push origin feature/amazing-feature`
5. 创建 **Pull Request** / Open a **Pull Request**

### 问题反馈 / Bug Report

如果你遇到问题，请前往 [Issues](https://github.com/StanleyLi-Bugging/loop-flow/issues) 页面提交。

If you encounter issues, please submit them at the [Issues](https://github.com/StanleyLi-Bugging/loop-flow/issues) page.

---

## 许可证 / License

本项目采用 [MIT License](LICENSE) 开源协议。

This project is licensed under the [MIT License](LICENSE).

---

<p align="center">
  Made with ❤️ by LoopFlow Team
</p>
