import { useStore } from '../store'

// 翻译字典
const translations: Record<string, Record<string, string>> = {
  'zh-CN': {
    // App
    'app.title': 'LoopFlow',
    'app.welcome.title': '欢迎使用 LoopFlow',
    'app.welcome.desc': '创建一个新项目，或者让 AI 帮你设计团队架构',
    'app.welcome.newProject': '新建项目',

    // FlowCanvas
    'flow.addRole': '添加角色',
    'flow.aiDesign': '让AI设计团队',
    'flow.projectReview': '项目复盘',
    'flow.settings': '设置',

    // SettingsPanel
    'settings.title': '设置',
    'settings.apiKeys': 'API Key 管理',
    'settings.permissions': 'AI 权限',
    'settings.loop': 'Loop 控制',
    'settings.security': '安全设置',
    'settings.advanced': '高级',
    'settings.language': '界面语言',
    'settings.language.desc': '切换软件界面显示语言',
    'settings.github': 'GitHub 反馈',
    'settings.github.desc': '提交问题、建议或功能请求到 GitHub',
    'settings.github.open': '打开 GitHub Issue 反馈',
    'settings.docker': 'Docker 沙箱',
    'settings.docker.desc': '在 Docker 容器中隔离执行 AI 代码，更安全',
    'settings.docker.build': '一键构建沙箱镜像',
    'settings.webbridge': 'Kimi WebBridge',
    'settings.webbridge.desc': '浏览器自动化插件状态',
    'settings.webbridge.check': '检测状态',

    // Onboarding
    'onboarding.title': '环境配置向导',
    'onboarding.subtitle': '配置以下组件以解锁完整功能',
    'onboarding.docker.title': 'Docker 沙箱',
    'onboarding.docker.ready': 'Docker 已就绪',
    'onboarding.docker.notReady': '未安装',
    'onboarding.docker.download': '下载 Docker Desktop',
    'onboarding.docker.build': '一键构建沙箱镜像',
    'onboarding.webbridge.title': 'Kimi WebBridge',
    'onboarding.webbridge.ready': '已就绪',
    'onboarding.webbridge.notReady': '未安装',
    'onboarding.webbridge.guide': '查看安装指南',
    'onboarding.note1': '以上组件均为可选安装，不安装不会影响软件基本功能',
    'onboarding.note2': '安装后可在 设置 → 高级 中随时开启或关闭',
    'onboarding.recheck': '重新检测',
    'onboarding.dismiss': '稍后再说',

    // PermissionModal
    'permission.title': 'AI 请求执行操作',
    'permission.type': '操作类型',
    'permission.desc': '操作描述',
    'permission.allow': '允许',
    'permission.deny': '拒绝',

    // ChatPanel
    'chat.title': '对话',
    'chat.placeholder': '输入消息...',
    'chat.send': '发送',

    // BrowserPanel
    'browser.title': '浏览器',
    'browser.noScreenshot': '暂无截图',
    'browser.autoScreenshot': 'AI 使用 browser_screenshot 时会自动显示',

    // FileTree
    'filetree.title': '项目文件',
    'filetree.loading': '加载文件...',
    'filetree.error': '无法加载项目文件',

    // AgentNode
    'agent.edit': '编辑',
    'agent.delete': '删除',
    'agent.deleteConfirm': '确定删除角色「{name}」？',
    'agent.roleName': '角色名称',
    'agent.roleDesc': '角色描述',
    'agent.defaultModel': '使用默认模型',
    'agent.save': '保存',
    'agent.cancel': '取消',
    'agent.director': 'Director',
    'agent.worker': 'Worker',
    'agent.reviewer': 'Reviewer',

    // FlowCanvas (补充)
    'flow.start': '开始工作',
    'flow.pause': '暂停',
    'flow.stop': '停止',
    'flow.useDefaultArchitecture': '使用默认架构',
    'flow.newRole': '新角色',

    // ChatPanel (补充)
    'chat.loading': 'AI 正在思考...',
    'chat.thinking': '思考中',
    'chat.toolCall': '工具调用',

    // ProjectList
    'project.myProjects': '我的项目',
    'project.newProject': '新建项目',
    'project.delete': '删除',
    'project.deleteConfirm': '确定删除项目「{name}」？',
    'project.empty': '暂无项目',

    // NewProjectModal
    'newProject.title': '新建项目',
    'newProject.name': '项目名称',
    'newProject.namePlaceholder': '输入项目名称',
    'newProject.desc': '项目描述（可选）',
    'newProject.descPlaceholder': '描述这个项目要做什么...',
    'newProject.cancel': '取消',
    'newProject.create': '创建',
    'newProject.nameRequired': '请输入项目名称',
    'newProject.createFailed': '创建失败',
    'newProject.saveLocation': '保存位置',
    'newProject.defaultDocDir': '默认文档目录',
    'newProject.select': '选择...',
    'newProject.projectStructure': '项目结构',
    'newProject.autoFolders': '创建后将自动生成 .loop/ docs/ src/ 三个文件夹',
    'newProject.creating': '创建中...',
    'newProject.selectFolderFailed': '选择文件夹失败',

    // AIDesignAssistant
    'aiDesign.title': 'AI 设计团队',
    'aiDesign.desc': '描述你的需求，AI 会帮你设计最优的团队架构',
    'aiDesign.placeholder': '例如：我要开发一个电商网站，需要前端、后端和测试...',
    'aiDesign.cancel': '取消',
    'aiDesign.generate': '生成团队',
    'aiDesign.loading': 'AI 正在设计...',
    'aiDesign.complete': '团队架构已设计完成！',
    'aiDesign.agentCount': '包含 {count} 个角色',
    'aiDesign.apply': '应用此架构',
    'aiDesign.send': '发送',
    'aiDesign.errorNoApiKey': '错误：未配置 API Key。请先前往「设置」添加一个 API Key。',

    // Layout
    'layout.noAgents': '请先创建或设计 Loop 架构',
    'layout.pendingApproval': '需要审批',
    'layout.resume': '继续',
    'layout.pause': '暂停',
    'layout.start': '开始运行',
    'layout.paused': '已暂停',
    'layout.running': '运行中',
    'layout.ready': '已就绪',
    'layout.database': '数据库',
    'layout.settings': '设置',
    'layout.requirementPrompt': '请输入您的需求或目标（例如：帮我开发一个用户登录功能）：',
    'layout.requirementTitle': '确认需求',
    'layout.requirementContent': '在开始前，请描述您的需求或目标。',

    // Clarification
    'clarification.placeholder': '请输入您的意见...',
    'clarification.submit': '提交',
    'clarification.cancel': '跳过',

    // BrowserPanel (补充)
    'browser.checking': '检查浏览器服务...',
    'browser.unavailable': '浏览器自动化不可用',
    'browser.unavailableDesc': '需要安装 Kimi WebBridge 浏览器扩展并启动服务。',
    'browser.recheck': '重新检查',

    // SettingsPanel (补充)
    'settings.theme': '主题',
    'settings.theme.light': '浅色',
    'settings.theme.dark': '深色',
    'settings.password': '密码保护',
    'settings.password.desc': '设置密码保护，防止他人误操作',
    'settings.password.set': '设置密码',
    'settings.password.change': '修改密码',
    'settings.password.remove': '移除密码',

    // DatabasePanel
    'database.cases': '案例',
    'database.import': '导入',
    'database.newGroup': '新建分组',
    'database.uploadFile': '上传文件',
    'database.selectFolder': '选择文件夹',
    'database.generatingSummary': '正在生成技术摘要，请稍候...',
    'database.ungrouped': '未分组',
    'database.noSkills': '暂无 Skills',
    'database.clickImportToAdd': '点击上方导入按钮添加',
    'database.noCases': '暂无参考案例',
    'database.clickUploadToAdd': '点击上方上传按钮添加',
    'database.importSkill': '导入 Skill',
    'database.importFromFile': '从文件导入',
    'database.selectSkillFile': '选择单个 SKILL.md 文件',
    'database.importFromFolder': '从文件夹导入',
    'database.selectSkillFileWithRef': '选择 SKILL.md 文件（参考文件手动上传）',
    'database.editSkill': '编辑 Skill',
    'database.scope': '范围',
    'database.noProjects': '暂无项目',
    'database.globalAllProjects': '全局（所有项目可用）',
    'database.globalScopeHint': '当前为全局范围，所有项目都可用',
    'database.selectedProjects': '已选择 {count} 个项目',
    'database.global': '全局',
    'database.project': '项目',
    'database.folderNotExists': '文件夹不存在',
    'database.fileNotExists': '文件不存在',
    'database.folder': '文件夹',
    'database.file': '文件',
    'database.originalLocationNotFound': '原{type}位置找不到',
    'database.containsFiles': '包含文件',
    'database.noSummaryNoProvider': '（未生成摘要 - 未配置 AI Provider）',
    'database.systemPromptFile': '你是一个技术文档分析助手。请阅读以下文件内容，生成一份技术摘要。摘要应包含：1. 技术路线和核心思路；2. 关键实现点；3. 代码片段（如有）。请用中文回答。',
    'database.analyzeFile': '请分析以下文件内容并生成技术摘要：',
    'database.systemPromptDir': '你是一个技术项目分析助手。请根据以下文件夹结构生成技术摘要。摘要应包含：1. 项目技术路线和核心思路；2. 关键文件和它们的作用；3. 整体架构概览。请用中文回答。',
    'database.analyzeDir': '请分析以下文件夹结构并生成技术摘要：',
    'database.dirPath': '文件夹路径：',
    'database.untitledFile': '未命名文件',
    'database.untitledFolder': '未命名文件夹',
    'database.importedSkill': '导入的 Skill',
    'database.importedSkillDesc': '从外部导入的 Skill',
    'database.importedFolderSkillDesc': '从外部文件夹导入的 Skill',
    'database.importSuccess': 'Skill 已导入并保存到应用存储。如果原目录下有 reference 文件夹，请手动将文件作为案例上传并关联到该 Skill。',
    'database.generateSummaryFailed': '生成摘要失败：',
    'database.readDirFailed': '读取目录失败：',
    'database.importFailed': '导入失败：',
    'database.groupNamePrompt': '分组名称：',

    // ProjectList
    'project.untitled': '未命名项目',
    'project.noChatHistory': '无聊天记录或加载失败',
    'project.loadFailed': '加载项目失败',
    'project.deleteFailed': '删除项目失败',

    // PermissionModal
    'permission.readFile': '读取文件',
    'permission.writeFile': '写入文件',
    'permission.executeCode': '执行代码',
    'permission.installDependency': '安装依赖',
    'permission.networkAccess': '网络访问',
    'permission.systemPathAccess': '访问系统路径',
    'permission.dangerousOperation': '执行危险操作',
    'permission.unknown': '未知操作',
    'permission.aiRequest': 'AI 请求执行一个操作',

    // FileTree
    'filetree.loadError': '加载文件列表失败',

    // CodeEditor
    'codeEditor.monacoNotInstalled': 'Monaco Editor 未安装。请运行 npm install @monaco-editor/react monaco-editor',
    'codeEditor.loading': '加载编辑器...',

    // ManualTaskModal
    'manualTask.completeAll': '请先完成所有操作',
    'manualTask.title': '需要手动操作',
    'manualTask.desc': 'AI 自动修复失败，请按以下步骤操作',
    'manualTask.solution': '操作方法',
    'manualTask.completed': '已完成，继续工作',
    'manualTask.remaining': '还有 {count} 项未完成',

    // PasswordPrompt / FirstSetup
    'password.enterPassword': '请输入密码',
    'password.wrongPassword': '密码错误',
    'password.verifyFailed': '验证失败',
    'password.verify': '验证密码',
    'password.verifyDesc': '查看 API Key 需要先验证身份',
    'password.enterPasswordPlaceholder': '输入软件密码',
    'password.minLength': '密码至少 6 位',
    'password.mismatch': '两次密码不一致',
    'password.setupFailed': '设置失败，请重试',
    'password.setupTitle': '设置安全密码',
    'password.setupDesc': '这个密码用于保护你的 API Key 不会被轻易窃取。查看 API Key 时需要输入此密码。',
    'password.password': '密码',
    'password.minLengthPlaceholder': '至少 6 位',
    'password.confirmPassword': '确认密码',
    'password.confirmPlaceholder': '再次输入',
    'password.confirmSetup': '确认设置',

    // Common
    'common.confirm': '确认',
    'common.name': '名称',

    // SettingsPanel (更多)
    'settings.apiProvider': 'API 提供商',
    'settings.addProvider': '+ 添加厂商',
    'settings.noApiKey': '尚未配置 API Key，请从上方下拉框选择一个厂商添加',
    'settings.default': '默认',
    'settings.setDefault': '设为默认',
    'settings.customModel': '自定义模型',
    'settings.connectionSuccess': '连接成功',
    'settings.connectionFailed': '连接失败',
    'settings.testConnection': '测试连接',
    'settings.permissionSettings': 'AI 权限设置',
    'settings.permissionDesc': '控制 AI 可以执行的操作，每次询问时需要你确认',
    'settings.loopControl': 'Loop 控制模式',
    'settings.controlMode': '控制模式',
    'settings.controlMode.manual': '每轮人工确认',
    'settings.controlMode.semiAuto': '半自动',
    'settings.controlMode.fullAuto': '全自动',
    'settings.upgradeMode': '升级模式',
    'settings.upgradeMode.semiAuto': '半自动（需用户批准）',
    'settings.upgradeMode.fullAuto': '全自动',
    'settings.failThreshold': '失败阈值',
    'settings.failThresholdDesc': '工作员连续失败多少次后触发升级',
    'settings.securitySettings': '安全设置',
    'settings.resetPasswordWarning': '重置密码将清空所有 API Key',
    'settings.resetPasswordDesc': '如果你忘记了密码，可以重置。但重置后所有已保存的 API Key 都会被删除，你需要重新配置。',
    'settings.resetPassword': '重置密码',
    'settings.resetPasswordConfirm': '确定重置密码？这将清空所有已保存的 API Key！',
    'settings.resetPasswordSuccess': '已重置，请重新设置密码和 API Key',
    'settings.advancedSettings': '高级设置',
    'settings.language.zh': '中文',
    'settings.buildFailed': '构建失败',
    'settings.testFailed': '测试失败',
    'settings.testing': '测试中...',

    // Permission (补充)
    'permission.ask': '询问',
    'permission.desc.readFile': 'AI 读取项目文件夹内的文件',
    'permission.desc.writeFile': 'AI 创建、修改、删除项目文件',
    'permission.desc.executeCode': 'AI 运行项目中的脚本',
    'permission.desc.installDependency': 'AI 运行 pip install / npm install 等',
    'permission.desc.networkAccess': 'AI 下载文件、调用外部 API',
    'permission.desc.systemPathAccess': 'AI 读取项目文件夹外的文件',
    'permission.desc.dangerousOperation': '删除非空目录、执行系统命令等',

    // Password (补充)
    'password.status': '密码状态',
    'password.set': '已设置',
    'password.notSet': '未设置',

    // Agent (补充)
    'agent.directorDesc': '负责对接用户，确定目标与验收标准，管理团队',
    'agent.workerDesc': '执行具体工作（编码、写作、设计等）',
    'agent.reviewerDesc': '验收产出，实际运行测试或质量检查',
  },
  'en-US': {
    // App
    'app.title': 'LoopFlow',
    'app.welcome.title': 'Welcome to LoopFlow',
    'app.welcome.desc': 'Create a new project, or let AI design your team architecture',
    'app.welcome.newProject': 'New Project',

    // FlowCanvas
    'flow.addRole': 'Add Role',
    'flow.aiDesign': 'AI Design Team',
    'flow.projectReview': 'Project Review',
    'flow.settings': 'Settings',

    // SettingsPanel
    'settings.title': 'Settings',
    'settings.apiKeys': 'API Keys',
    'settings.permissions': 'AI Permissions',
    'settings.loop': 'Loop Control',
    'settings.security': 'Security',
    'settings.advanced': 'Advanced',
    'settings.language': 'Language',
    'settings.language.desc': 'Switch software interface language',
    'settings.github': 'GitHub Feedback',
    'settings.github.desc': 'Submit issues, suggestions or feature requests to GitHub',
    'settings.github.open': 'Open GitHub Issue',
    'settings.docker': 'Docker Sandbox',
    'settings.docker.desc': 'Run AI code in isolated Docker containers for safety',
    'settings.docker.build': 'Build Sandbox Image',
    'settings.webbridge': 'Kimi WebBridge',
    'settings.webbridge.desc': 'Browser automation plugin status',
    'settings.webbridge.check': 'Check Status',

    // Onboarding
    'onboarding.title': 'Environment Setup',
    'onboarding.subtitle': 'Configure these components to unlock full features',
    'onboarding.docker.title': 'Docker Sandbox',
    'onboarding.docker.ready': 'Installed',
    'onboarding.docker.notReady': 'Not Installed',
    'onboarding.docker.download': 'Download Docker Desktop',
    'onboarding.docker.build': 'Build Sandbox Image',
    'onboarding.webbridge.title': 'Kimi WebBridge',
    'onboarding.webbridge.ready': 'Ready',
    'onboarding.webbridge.notReady': 'Not Installed',
    'onboarding.webbridge.guide': 'View Install Guide',
    'onboarding.note1': 'All components are optional. Basic features work without them.',
    'onboarding.note2': 'You can toggle them anytime in Settings → Advanced.',
    'onboarding.recheck': 'Recheck',
    'onboarding.dismiss': 'Later',

    // PermissionModal
    'permission.title': 'AI Requests to Execute',
    'permission.type': 'Type',
    'permission.desc': 'Description',
    'permission.allow': 'Allow',
    'permission.deny': 'Deny',

    // ChatPanel
    'chat.title': 'Chat',
    'chat.placeholder': 'Type a message...',
    'chat.send': 'Send',

    // BrowserPanel
    'browser.title': 'Browser',
    'browser.noScreenshot': 'No Screenshot',
    'browser.autoScreenshot': 'AI will auto-display screenshots when using browser_screenshot',

    // FileTree
    'filetree.title': 'Project Files',
    'filetree.loading': 'Loading files...',
    'filetree.error': 'Failed to load project files',

    // AgentNode
    'agent.edit': 'Edit',
    'agent.delete': 'Delete',
    'agent.deleteConfirm': 'Are you sure you want to delete the role "{name}"?',
    'agent.roleName': 'Role Name',
    'agent.roleDesc': 'Role Description',
    'agent.defaultModel': 'Use Default Model',
    'agent.save': 'Save',
    'agent.cancel': 'Cancel',
    'agent.director': 'Director',
    'agent.worker': 'Worker',
    'agent.reviewer': 'Reviewer',

    // FlowCanvas (supplement)
    'flow.start': 'Start Work',
    'flow.pause': 'Pause',
    'flow.stop': 'Stop',
    'flow.useDefaultArchitecture': 'Use Default Architecture',
    'flow.newRole': 'New Role',

    // ChatPanel (supplement)
    'chat.loading': 'AI is thinking...',
    'chat.thinking': 'Thinking',
    'chat.toolCall': 'Tool Call',

    // ProjectList
    'project.myProjects': 'My Projects',
    'project.newProject': 'New Project',
    'project.delete': 'Delete',
    'project.deleteConfirm': 'Are you sure you want to delete the project "{name}"?',
    'project.empty': 'No projects yet',

    // NewProjectModal
    'newProject.title': 'New Project',
    'newProject.name': 'Project Name',
    'newProject.namePlaceholder': 'Enter project name',
    'newProject.desc': 'Project Description (optional)',
    'newProject.descPlaceholder': 'Describe what this project is about...',
    'newProject.cancel': 'Cancel',
    'newProject.create': 'Create',
    'newProject.nameRequired': 'Please enter project name',
    'newProject.createFailed': 'Create failed',
    'newProject.saveLocation': 'Save Location',
    'newProject.defaultDocDir': 'Default Documents Folder',
    'newProject.select': 'Select...',
    'newProject.projectStructure': 'Project Structure',
    'newProject.autoFolders': 'Will auto-create .loop/ docs/ src/ folders after creation',
    'newProject.creating': 'Creating...',
    'newProject.selectFolderFailed': 'Failed to select folder',

    // AIDesignAssistant
    'aiDesign.title': 'AI Design Team',
    'aiDesign.desc': 'Describe your needs, and AI will help you design the optimal team structure',
    'aiDesign.placeholder': 'For example: I want to develop an e-commerce site, need frontend, backend, and testing...',
    'aiDesign.cancel': 'Cancel',
    'aiDesign.generate': 'Generate Team',
    'aiDesign.loading': 'AI is designing...',
    'aiDesign.complete': 'Team architecture designed!',
    'aiDesign.agentCount': 'Contains {count} roles',
    'aiDesign.apply': 'Apply Architecture',
    'aiDesign.send': 'Send',
    'aiDesign.errorNoApiKey': 'Error: No API Key configured. Please go to Settings to add an API Key first.',

    // Layout
    'layout.noAgents': 'Please create or design a Loop architecture first',
    'layout.pendingApproval': 'Pending Approval',
    'layout.resume': 'Resume',
    'layout.pause': 'Pause',
    'layout.start': 'Start',
    'layout.paused': 'Paused',
    'layout.running': 'Running',
    'layout.ready': 'Ready',
    'layout.database': 'Database',
    'layout.settings': 'Settings',
    'layout.requirementPrompt': 'Please enter your requirement or goal (e.g., help me develop a user login feature):',
    'layout.requirementTitle': 'Confirm Requirement',
    'layout.requirementContent': 'Before starting, please describe your requirement or goal.',

    // Clarification
    'clarification.placeholder': 'Please enter your opinion...',
    'clarification.submit': 'Submit',
    'clarification.cancel': 'Skip',

    // BrowserPanel (supplement)
    'browser.checking': 'Checking browser service...',
    'browser.unavailable': 'Browser automation unavailable',
    'browser.unavailableDesc': 'Requires installing Kimi WebBridge browser extension and starting the service.',
    'browser.recheck': 'Recheck',

    // SettingsPanel (supplement)
    'settings.theme': 'Theme',
    'settings.theme.light': 'Light',
    'settings.theme.dark': 'Dark',
    'settings.password': 'Password Protection',
    'settings.password.desc': 'Set password protection to prevent accidental actions by others',
    'settings.password.set': 'Set Password',
    'settings.password.change': 'Change Password',
    'settings.password.remove': 'Remove Password',

    // DatabasePanel
    'database.cases': 'Cases',
    'database.import': 'Import',
    'database.newGroup': 'New Group',
    'database.uploadFile': 'Upload File',
    'database.selectFolder': 'Select Folder',
    'database.generatingSummary': 'Generating technical summary, please wait...',
    'database.ungrouped': 'Ungrouped',
    'database.noSkills': 'No Skills yet',
    'database.clickImportToAdd': 'Click the import button above to add',
    'database.noCases': 'No reference cases yet',
    'database.clickUploadToAdd': 'Click the upload button above to add',
    'database.importSkill': 'Import Skill',
    'database.importFromFile': 'Import from File',
    'database.selectSkillFile': 'Select a single SKILL.md file',
    'database.importFromFolder': 'Import from Folder',
    'database.selectSkillFileWithRef': 'Select SKILL.md file (reference files need manual upload)',
    'database.editSkill': 'Edit Skill',
    'database.scope': 'Scope',
    'database.noProjects': 'No projects yet',
    'database.globalAllProjects': 'Global (available for all projects)',
    'database.globalScopeHint': 'Currently global scope, available for all projects',
    'database.selectedProjects': 'Selected {count} projects',
    'database.global': 'Global',
    'database.project': 'Project',
    'database.folderNotExists': 'Folder does not exist',
    'database.fileNotExists': 'File does not exist',
    'database.folder': 'folder',
    'database.file': 'file',
    'database.originalLocationNotFound': 'Original {type} location not found',
    'database.containsFiles': 'Contains files',
    'database.noSummaryNoProvider': '(No summary generated - No AI Provider configured)',
    'database.systemPromptFile': 'You are a technical document analysis assistant. Please read the following file content and generate a technical summary. The summary should include: 1. Technical approach and core ideas; 2. Key implementation points; 3. Code snippets (if any). Please answer in English.',
    'database.analyzeFile': 'Please analyze the following file content and generate a technical summary:',
    'database.systemPromptDir': 'You are a technical project analysis assistant. Please generate a technical summary based on the following folder structure. The summary should include: 1. Project technical approach and core ideas; 2. Key files and their roles; 3. Overall architecture overview. Please answer in English.',
    'database.analyzeDir': 'Please analyze the following folder structure and generate a technical summary:',
    'database.dirPath': 'Folder path: ',
    'database.untitledFile': 'Untitled File',
    'database.untitledFolder': 'Untitled Folder',
    'database.importedSkill': 'Imported Skill',
    'database.importedSkillDesc': 'Skill imported from external source',
    'database.importedFolderSkillDesc': 'Skill imported from external folder',
    'database.importSuccess': 'Skill imported and saved to app storage. If there is a reference folder in the original directory, please manually upload files as cases and associate them with this Skill.',
    'database.generateSummaryFailed': 'Failed to generate summary: ',
    'database.readDirFailed': 'Failed to read directory: ',
    'database.importFailed': 'Import failed: ',
    'database.groupNamePrompt': 'Group name: ',

    // ProjectList
    'project.untitled': 'Untitled Project',
    'project.noChatHistory': 'No chat history or failed to load',
    'project.loadFailed': 'Failed to load project',
    'project.deleteFailed': 'Failed to delete project',

    // PermissionModal
    'permission.readFile': 'Read File',
    'permission.writeFile': 'Write File',
    'permission.executeCode': 'Execute Code',
    'permission.installDependency': 'Install Dependency',
    'permission.networkAccess': 'Network Access',
    'permission.systemPathAccess': 'System Path Access',
    'permission.dangerousOperation': 'Dangerous Operation',
    'permission.unknown': 'Unknown Operation',
    'permission.aiRequest': 'AI requests to execute an operation',

    // FileTree
    'filetree.loadError': 'Failed to load file list',

    // CodeEditor
    'codeEditor.monacoNotInstalled': 'Monaco Editor is not installed. Please run npm install @monaco-editor/react monaco-editor',
    'codeEditor.loading': 'Loading editor...',

    // ManualTaskModal
    'manualTask.completeAll': 'Please complete all operations first',
    'manualTask.title': 'Manual Operation Required',
    'manualTask.desc': 'AI automatic fix failed. Please follow the steps below',
    'manualTask.solution': 'Solution',
    'manualTask.completed': 'Completed, continue working',
    'manualTask.remaining': '{count} items remaining',

    // PasswordPrompt / FirstSetup
    'password.enterPassword': 'Please enter password',
    'password.wrongPassword': 'Wrong password',
    'password.verifyFailed': 'Verification failed',
    'password.verify': 'Verify Password',
    'password.verifyDesc': 'Need to verify identity to view API Key',
    'password.enterPasswordPlaceholder': 'Enter software password',
    'password.minLength': 'Password must be at least 6 characters',
    'password.mismatch': 'Passwords do not match',
    'password.setupFailed': 'Setup failed, please try again',
    'password.setupTitle': 'Set Security Password',
    'password.setupDesc': 'This password is used to protect your API Key from being easily stolen. You need to enter this password when viewing API Key.',
    'password.password': 'Password',
    'password.minLengthPlaceholder': 'At least 6 characters',
    'password.confirmPassword': 'Confirm Password',
    'password.confirmPlaceholder': 'Enter again',
    'password.confirmSetup': 'Confirm Setup',

    // Common
    'common.confirm': 'Confirm',
    'common.name': 'Name',

    // SettingsPanel (more)
    'settings.apiProvider': 'API Provider',
    'settings.addProvider': '+ Add Provider',
    'settings.noApiKey': 'No API Key configured yet. Please select a provider from the dropdown above.',
    'settings.default': 'Default',
    'settings.setDefault': 'Set Default',
    'settings.customModel': 'Custom Model',
    'settings.connectionSuccess': 'Connection Success',
    'settings.connectionFailed': 'Connection Failed',
    'settings.testConnection': 'Test Connection',
    'settings.permissionSettings': 'AI Permission Settings',
    'settings.permissionDesc': 'Control what operations AI can perform. You will be asked to confirm each time.',
    'settings.loopControl': 'Loop Control Mode',
    'settings.controlMode': 'Control Mode',
    'settings.controlMode.manual': 'Manual Confirm Each Round',
    'settings.controlMode.semiAuto': 'Semi-Auto',
    'settings.controlMode.fullAuto': 'Full Auto',
    'settings.upgradeMode': 'Upgrade Mode',
    'settings.upgradeMode.semiAuto': 'Semi-Auto (User Approval Required)',
    'settings.upgradeMode.fullAuto': 'Full Auto',
    'settings.failThreshold': 'Fail Threshold',
    'settings.failThresholdDesc': 'How many consecutive failures before triggering upgrade.',
    'settings.securitySettings': 'Security Settings',
    'settings.resetPasswordWarning': 'Resetting password will clear all API Keys.',
    'settings.resetPasswordDesc': 'If you forgot your password, you can reset. But all saved API Keys will be deleted and you need to reconfigure.',
    'settings.resetPassword': 'Reset Password',
    'settings.resetPasswordConfirm': 'Confirm resetting password? This will clear all saved API Keys!',
    'settings.resetPasswordSuccess': 'Reset complete. Please set password and API Key again.',
    'settings.advancedSettings': 'Advanced Settings',
    'settings.language.zh': '中文',
    'settings.buildFailed': 'Build failed',
    'settings.testFailed': 'Test failed',
    'settings.testing': 'Testing...',

    // Permission (supplement)
    'permission.ask': 'Ask',
    'permission.desc.readFile': 'AI reads files within the project folder',
    'permission.desc.writeFile': 'AI creates, modifies, or deletes project files',
    'permission.desc.executeCode': 'AI runs scripts in the project',
    'permission.desc.installDependency': 'AI runs pip install / npm install etc.',
    'permission.desc.networkAccess': 'AI downloads files or calls external APIs',
    'permission.desc.systemPathAccess': 'AI reads files outside the project folder',
    'permission.desc.dangerousOperation': 'Delete non-empty directories, execute system commands, etc.',

    // Password (supplement)
    'password.status': 'Password Status',
    'password.set': 'Set',
    'password.notSet': 'Not Set',

    // Agent (supplement)
    'agent.directorDesc': 'Responsible for interfacing with users, defining goals and acceptance criteria, managing the team.',
    'agent.workerDesc': 'Executes specific tasks (coding, writing, design, etc.)',
    'agent.reviewerDesc': 'Accepts deliverables, runs actual tests or quality checks.',
  },
}

/**
 * useI18n hook — 返回翻译函数 t(key)
 * 使用 store 中的 language 设置，切换时自动重新渲染
 */
export function useI18n() {
  const { settings } = useStore()
  const lang = settings.language || 'zh-CN'
  const dict = translations[lang] || translations['zh-CN']

  const t = (key: string, params?: Record<string, string | number>): string => {
    let text = dict[key] || key
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        text = text.replace(`{${k}}`, String(v))
      })
    }
    return text
  }

  return { t, lang }
}

/**
 * 直接翻译（不通过 hook，用于非 React 上下文）
 */
export function t(key: string, lang?: string): string {
  const targetLang = lang || useStore.getState().settings.language || 'zh-CN'
  const dict = translations[targetLang] || translations['zh-CN']
  return dict[key] || key
}
