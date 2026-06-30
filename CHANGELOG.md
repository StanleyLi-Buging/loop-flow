# 更新日志

## [v1.0.1] - 2025-07-01

### 🔴 致命级修复（P0）— 修复完全不可用的功能

- **权限弹窗修复**：`PermissionModal` 按钮调用不存在的 `approve()` 方法导致 100% 崩溃。改为通过 Store 的 `pendingPermission.resolve` 直接回调，审批功能恢复正常。
- **审批回调链修复**：`LoopOrchestrator` 的 `resolve` 回调存于私有属性，UI 层无法访问。改为将 `resolve` 存入 Store 的 `pendingPermission`，UI 可直接调用，实现完整的双向交互。
- **团队讨论闭环修复**：`runDirectorQA` 方法已定义但从未被调用。在团队讨论未达成共识时，先调用总监 QA 回答成员问题，再弹窗问用户，实现“成员提问 → 总监回答 → 用户决策”的完整闭环。
- **验收标准修复**：AI 设计助手返回的 `acceptanceCriteria` 被完全丢弃。现已解析并保存到 Store 和项目配置，Reviewer 可正常按标准验收。

### ⚡ 执行效率优化（A+B+D 方案）— 解决简单任务执行缓慢的问题

- **方案 A：强制工具调用（Worker Prompt）**：在 `buildWorkerPrompt` 中增加硬性规则——**绝对禁止在对话中直接输出代码块**，代码必须通过 `write_file` 工具写入文件。AI 之前只是在聊天中输出代码，没有实际调用工具，导致“文件夹没建好、文件没开始写”。
- **方案 B：快速执行模式（Director 智能检测）**：Director 在制定计划时检测任务复杂度，简单任务（如只创建 1-2 个文件）标记 `[FAST_EXEC: true]`。快速执行模式下：**跳过团队讨论、跳过手动审批弹窗、跳过 Reviewer 验收、迭代完成后直接结束**。减少不必要的 API 调用和等待时间。
- **方案 D：write_file 权限优化（autoApprove）**：将 `write_file` 从 `HIGH_RISK_TOOLS` 白名单中移除。在 `full-auto` 模式下，写入文件不再触发审批弹窗，只有 `execute_shell`、`execute_code`、`computer` 仍保留审批。写入文件是核心功能，不应被阻塞。

### 🟠 严重级修复（P1）— 修复功能异常或体验极差的问题

- **审批弹窗内容摘要化**：`waitForUserApproval` 和 `waitForUserClarification` 不再塞入 3000-5000 字的完整计划文本，改为自动摘要到 200 字（保留句子完整性）。`ChatPanel` 支持“展开查看完整内容”按钮。
- **需求确认逻辑修复**：AI 设计助手创建团队后，不再跳过需求确认。只要没有验收标准，无论是否通过 AI 设计助手创建团队，都会弹出需求确认。
- **FileTree 不可变更新**：`toggleExpand` 不再直接修改 `node` 对象，改为递归创建新的 `FileNode` 树，修复 React 不可变性违规导致的 UI 不刷新问题。
- **引擎缓冲竞争条件修复**：`executeTurn` 每轮开始时重置 `contentBuffer` 和 `currentAgentId`，避免上一轮残留的 buffer 被错误刷新到 UI。
- **验收关键词误触发修复**：`checkReviewPassed` 新增 `VERDICT: PASS/FAIL` 显式标记优先解析；中文“通过”改为统计次数避免“不通过”误触发；无明确结论时默认保守视为不通过。
- **项目加载恢复设计对话**：`designConversation` 持久化到项目配置，加载项目时恢复，Director 可参考最初设计对话制定计划。

### 🟡 中等级修复（P2）— 修复边界条件与逻辑缺陷

- **检查点文件大小优化**：保存检查点前将 `imageData`（base64 截图）替换为占位符，避免 100MB+ 的 JSON 文件。
- **跨平台路径分隔符**：`mergeWorkspaces` 中统一使用 `path.posix.join()`，确保 Windows 和 Linux 的冲突检测结果一致。
- **Windows 路径大小写敏感**：`isPathInside` 在 Windows 上比较前统一转小写，避免合法操作被错误拒绝。
- **团队讨论截断优化**：`buildFinalPlan` 等处的硬截断改为按段落边界（`\n`）截断，避免切断 `【讨论发言】` 标记。
- **Docker 守护进程检测**：`checkDocker` 在 `docker --version` 后增加 `docker info` 检查，确保守护进程实际运行。
- **命令注入风险消除**：`executeCode` 的 `shell: true` 改为 `shell: false`，使用参数数组模式，消除 AI 通过 shell 元字符执行任意命令的风险。
- **代码组织优化**：`DatabasePanel` 的 `useState` 声明全部移到组件顶部，消除函数使用在声明之前的反模式。
- **符号链接攻击防御**：`isPathInside` 使用 `fs.realpathSync` 解析符号链接后再比较，异常时返回 `false`，防止路径遍历绕过。
- **异步写入优化**：`saveSettings` 的 `writeFileSync` 改为 `fs.promises.writeFile`，避免主进程事件循环被阻塞。
- **ChatPanel 消息过滤**：`handleSend` 不再传入全局消息历史，只保留当前 Agent 相关的消息，避免 AI 困惑。

### 🟢 低等级修复（P3）— 安全与代码质量

- **密码安全升级**：`hashPassword` 从硬编码 salt 改为随机 salt（`crypto.randomBytes(16)`），格式为 `salt:hash`，新增 `verifyPassword` 函数。防范彩虹表攻击。
- **CSP 安全头**：`index.html` 添加 Content-Security-Policy meta 标签，限制 script/style/connect/img 来源，降低 XSS 风险。
- **重置二次确认**：`password:reset` 要求输入 `"RESET"` 确认文本才执行，防止误操作清空所有 API Key。
- **高频 I/O 优化**：Store 自动保存从每 3 秒固定保存改为**脏检查 + 5 秒间隔**，仅数据变化时才写入，降低磁盘压力和性能开销。
- **随机 ID 安全化**：所有 `Math.random()` 生成 ID 的场景（`stream.ts`、`store`、`useLoopEngine`）替换为 `crypto.randomUUID()`，消除 ID 冲突风险。
- **设置加密**：`settings.json` 从明文写入升级为 **AES-256-GCM 加密**，使用 `iv:authTag:encrypted` 格式存储，兼容旧版明文 JSON。
- **autoApprove 危险白名单**：`executeTool` 定义 `HIGH_RISK_TOOLS`（`write_file`、`execute_shell`、`execute_code`、`computer`），即使 `autoApprove` 为 true 仍保留审批，防止全自动模式下 AI 执行高危操作。
- **拖拽防抖**：`FlowCanvas` 节点拖拽增加 300ms 防抖，避免频繁触发 Store 更新和配置保存。
- **外部链接打开方式**：`OnboardingGuide` 的 `browserNavigate` 改为 `window.electronAPI.openExternal`，使用系统浏览器打开外部链接。
- **加载状态可读性**：`ChatPanel` 的 `isLoading` 提示从通用文本改为显示当前 Agent 名称（如“总监正在思考…”）。
- **错误提示可读性**：`DatabasePanel` 所有 `alert` 拼接字符串加空格，提升错误提示可读性。
- **版本兼容性**：`loadDatabase` 的 fallback 对象添加 `version: DB_VERSION`，确保首次运行时版本检查正常。

### 🏗 架构一致性修复

- **深色模式**：新增 light/dark/system 三档主题切换，CSS 变量统一，Monaco 编辑器主题同步。
- **类型定义扩展**：`LoopConfig` 新增 `designConversation` 字段，`pendingApproval` 新增 `fullContent` 字段支持展开/收起。

### 🛠 工具增强

- **一键打包脚本支持版本号输入**：`build.js` 和 `一键打包.bat` 升级至 v1.2，支持交互式输入版本号（回车保持当前版本），打包完成后自动恢复原始版本号。同时支持命令行参数 `--version x.x.x` 直接指定版本。

---

**兼容性说明**：
- 由于密码哈希格式从纯 hash 升级为 `salt:hash`，**旧版本已保存的密码将无法通过验证**。用户首次运行新版本时，如已设置过密码，需要重置密码并重新设置。
- 设置文件（`settings.json`）从明文升级为 AES-256-GCM 加密。首次保存时自动加密，加载时兼容旧版明文格式。

**本次修复共涉及 20+ 个文件，修改约 100+ 处代码，TypeScript 编译 0 错误通过。**
