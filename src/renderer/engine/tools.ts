import type { ToolDefinition } from '@loop-types'

/**
 * CodeWhale 风格的 Tool 定义
 * 每个工具都有：名称、描述、参数、能力标签
 */
export interface ToolCapability {
  readOnly: boolean
  writesFiles: boolean
  executesCode: boolean
  networkAccess: boolean
  requiresApproval: boolean
}

export interface ToolSpec {
  definition: ToolDefinition
  capabilities: ToolCapability
  execute: (args: any, context: ToolContext) => Promise<any>
  approvalDescription?: string
}

export interface ToolContext {
  projectPath: string
  workspacePath: string  // 新增
  agentId: string
  requestApproval: (toolName: string, description: string) => Promise<boolean>
  readFile: (relativePath: string) => Promise<string>
  writeFile: (relativePath: string, content: string) => Promise<void>
  listFiles: (relativePath: string) => Promise<string[]>
  executeCode: (command: string, cwd?: string) => Promise<{ stdout: string; stderr: string; exitCode: number }>
  log: (message: string, type?: 'info' | 'warning' | 'error' | 'success') => void
}

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: '读取项目中的文件内容。用于查看代码、文档、配置文件等。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '文件相对路径（禁止使用绝对路径，如 C:/xxx 或 /xxx），如 src/index.ts 或 docs/README.md' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: '写入或覆盖项目中的文件。用于创建代码、文档、配置文件等。只能写入项目目录内，禁止使用绝对路径。调用时必须提供 path 参数（文件相对路径）和 content 参数（文件内容）。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '【必填】文件相对路径（禁止使用绝对路径，如 C:/xxx 或 /xxx），如 src/index.html 或 docs/README.md' },
          content: { type: 'string', description: '【必填】文件完整内容' }
        },
        required: ['path', 'content']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: '列出项目目录中的文件列表。',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: '目录相对路径，默认为空（根目录），禁止使用绝对路径' }
        },
        required: ['path']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'execute_shell',
      description: '在项目目录中执行 shell 命令。用于运行测试、构建、安装依赖等。',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: '要执行的 shell 命令' },
          cwd: { type: 'string', description: '工作目录相对路径，默认为 src/' }
        },
        required: ['command']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'execute_code',
      description: '执行一段代码并返回结果。支持 Node.js 和 Python。',
      parameters: {
        type: 'object',
        properties: {
          language: { type: 'string', enum: ['javascript', 'python'], description: '代码语言' },
          code: { type: 'string', description: '代码内容' }
        },
        required: ['language', 'code']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_navigate',
      description: '导航到指定 URL，用于查阅文档、下载依赖、搜索问题、访问 API 文档等。',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: '要导航的 URL 地址，如 https://docs.example.com' },
          new_tab: { type: 'boolean', description: '是否在新标签页打开，默认 false' }
        },
        required: ['url']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_screenshot',
      description: '截取当前浏览器页面的截图，用于查看网页内容、确认页面状态。',
      parameters: {
        type: 'object',
        properties: {},
        required: []
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_click',
      description: '点击页面上的元素。使用 CSS 选择器或 @e 引用定位元素。',
      parameters: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: '元素选择器，如 "@e123" 或 "#submit-button" 或 ".login-btn"' }
        },
        required: ['selector']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_fill',
      description: '在页面输入框中填写内容。支持 input、textarea 和 contenteditable 元素。',
      parameters: {
        type: 'object',
        properties: {
          selector: { type: 'string', description: '输入框选择器，如 "@e456" 或 "#search-input"' },
          value: { type: 'string', description: '要填写的内容' }
        },
        required: ['selector', 'value']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_evaluate',
      description: '在当前页面执行 JavaScript 代码并返回结果。用于提取页面数据、操作 DOM 等。',
      parameters: {
        type: 'object',
        properties: {
          code: { type: 'string', description: 'JavaScript 代码，如 "document.title" 或 "document.querySelector(\".price\").innerText"' }
        },
        required: ['code']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'browser_snapshot',
      description: '获取当前页面的 accessibility tree（可交互元素列表），用于了解页面结构。',
      parameters: {
        type: 'object',
        properties: {},
        required: []
      }
    }
  }
]

export function createToolRegistry(context: ToolContext): Map<string, ToolSpec> {
  const registry = new Map<string, ToolSpec>()

  registry.set('read_file', {
    definition: TOOL_DEFINITIONS[0],
    capabilities: { readOnly: true, writesFiles: false, executesCode: false, networkAccess: false, requiresApproval: false },
    execute: async (args) => {
      return context.readFile(args.path)
    }
  })

  registry.set('write_file', {
    definition: TOOL_DEFINITIONS[1],
    capabilities: { readOnly: false, writesFiles: true, executesCode: false, networkAccess: false, requiresApproval: true },
    execute: async (args) => {
      if (!args.path) {
        return { error: '缺少 path 参数。必须指定文件相对路径，如 "src/index.html" 或 "docs/README.md"' }
      }
      await context.writeFile(args.path, args.content || '')
      return { success: true, path: args.path }
    },
    approvalDescription: '写入文件到项目目录'
  })

  registry.set('list_files', {
    definition: TOOL_DEFINITIONS[2],
    capabilities: { readOnly: true, writesFiles: false, executesCode: false, networkAccess: false, requiresApproval: false },
    execute: async (args) => {
      return context.listFiles(args.path)
    }
  })

  registry.set('execute_shell', {
    definition: TOOL_DEFINITIONS[3],
    capabilities: { readOnly: false, writesFiles: false, executesCode: true, networkAccess: true, requiresApproval: true },
    execute: async (args) => {
      return context.executeCode(args.command, args.cwd)
    },
    approvalDescription: '执行 shell 命令'
  })

  registry.set('execute_code', {
    definition: TOOL_DEFINITIONS[4],
    capabilities: { readOnly: false, writesFiles: false, executesCode: true, networkAccess: false, requiresApproval: true },
    execute: async (args) => {
      // 调试：打印 args 的完整结构
      console.log('[execute_code] args=', JSON.stringify(args), 'keys=', Object.keys(args), 'code=', args.code, 'language=', args.language)
      if (!args.code) {
        return { error: '缺少 code 参数。args=' + JSON.stringify(args) }
      }
      // 使用浏览器可用的随机数生成，避免在渲染进程中使用 Node crypto 模块
      const fileName = `code_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      if (args.language === 'javascript') {
        const filePath = `tmp/${fileName}.js`
        await context.writeFile(filePath, args.code)
        // 注意：cwd 设为 tmp，所以命令中只传文件名
        const result = await context.executeCode(`node "${fileName}.js"`, 'tmp')
        return result
      }
      const filePath = `tmp/${fileName}.py`
      await context.writeFile(filePath, args.code)
      const result = await context.executeCode(`python "${fileName}.py"`, 'tmp')
      return result
    },
    approvalDescription: '执行代码片段'
  })

  // 浏览器自动化工具
  registry.set('browser_navigate', {
    definition: TOOL_DEFINITIONS[5],
    capabilities: { readOnly: false, writesFiles: false, executesCode: false, networkAccess: true, requiresApproval: true },
    execute: async (args) => {
      return window.electronAPI.browserNavigate(args.url)
    },
    approvalDescription: '浏览器导航到指定 URL'
  })

  registry.set('browser_screenshot', {
    definition: TOOL_DEFINITIONS[6],
    capabilities: { readOnly: true, writesFiles: false, executesCode: false, networkAccess: true, requiresApproval: false },
    execute: async () => {
      return window.electronAPI.browserScreenshot()
    }
  })

  registry.set('browser_click', {
    definition: TOOL_DEFINITIONS[7],
    capabilities: { readOnly: false, writesFiles: false, executesCode: false, networkAccess: true, requiresApproval: true },
    execute: async (args) => {
      return window.electronAPI.browserClick(args.selector)
    },
    approvalDescription: '浏览器点击页面元素'
  })

  registry.set('browser_fill', {
    definition: TOOL_DEFINITIONS[8],
    capabilities: { readOnly: false, writesFiles: false, executesCode: false, networkAccess: true, requiresApproval: true },
    execute: async (args) => {
      return window.electronAPI.browserFill(args.selector, args.value)
    },
    approvalDescription: '浏览器在输入框中填写内容'
  })

  registry.set('browser_evaluate', {
    definition: TOOL_DEFINITIONS[9],
    capabilities: { readOnly: false, writesFiles: false, executesCode: true, networkAccess: true, requiresApproval: true },
    execute: async (args) => {
      return window.electronAPI.browserEvaluate(args.code)
    },
    approvalDescription: '浏览器执行 JavaScript 代码'
  })

  registry.set('browser_snapshot', {
    definition: TOOL_DEFINITIONS[10],
    capabilities: { readOnly: true, writesFiles: false, executesCode: false, networkAccess: true, requiresApproval: false },
    execute: async () => {
      return window.electronAPI.browserSnapshot()
    }
  })

  return registry
}

export const COMPUTER_TOOL_DEFINITION: ToolDefinition = {
  type: 'function',
  function: {
    name: 'computer',
    description: '使用计算机。通过截图感知当前界面，然后执行点击、输入、滚动等操作来与软件交互。执行每个操作后会自动截图返回结果。',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              enum: ['click', 'double_click', 'right_click', 'type', 'keypress', 'scroll', 'move', 'drag', 'wait', 'screenshot', 'terminate'],
              description: '操作类型'
            },
            x: { type: 'number', description: 'X 坐标（click, double_click, right_click, scroll, move）' },
            y: { type: 'number', description: 'Y 坐标（click, double_click, right_click, scroll, move）' },
            button: { type: 'string', enum: ['left', 'right', 'middle'], description: '鼠标按钮（click）' },
            text: { type: 'string', description: '输入文字（type）' },
            keys: { type: 'array', items: { type: 'string' }, description: '按键列表，如 ["ctrl", "c"]（keypress）' },
            scroll_x: { type: 'number', description: '水平滚动量（scroll）' },
            scroll_y: { type: 'number', description: '垂直滚动量（scroll）' },
            start_x: { type: 'number', description: '起始 X（drag）' },
            start_y: { type: 'number', description: '起始 Y（drag）' },
            end_x: { type: 'number', description: '目标 X（drag）' },
            end_y: { type: 'number', description: '目标 Y（drag）' },
            ms: { type: 'number', description: '等待毫秒数（wait）' },
            status: { type: 'string', enum: ['success', 'failure'], description: '终止状态（terminate）' }
          },
          required: ['type']
        }
      },
      required: ['action']
    }
  }
}

export const ALL_TOOL_DEFINITIONS: ToolDefinition[] = [...TOOL_DEFINITIONS, COMPUTER_TOOL_DEFINITION]

export function createComputerToolRegistry(context: ToolContext): Map<string, ToolSpec> {
  const registry = new Map<string, ToolSpec>()
  
  registry.set('computer', {
    definition: COMPUTER_TOOL_DEFINITION,
    capabilities: { readOnly: false, writesFiles: false, executesCode: false, networkAccess: false, requiresApproval: true },
    execute: async (args) => {
      const result = await window.electronAPI.executeComputerAction(args.action)
      return result
    },
    approvalDescription: '执行计算机操作（点击、输入、滚动等）'
  })
  
  return registry
}

export function mergeToolRegistries(base: Map<string, ToolSpec>, extra: Map<string, ToolSpec>): Map<string, ToolSpec> {
  const merged = new Map(base)
  for (const [key, value] of extra) {
    merged.set(key, value)
  }
  return merged
}
