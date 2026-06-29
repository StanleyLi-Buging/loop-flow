import http from 'http'
import fs from 'fs/promises'
import path from 'path'
import os from 'os'

const WEBBRIDGE_PORT = 10086
const WEBBRIDGE_URL = `http://127.0.0.1:${WEBBRIDGE_PORT}/command`

/**
 * Browser Handler - 封装 Kimi WebBridge HTTP API
 * 用于浏览器自动化：导航、点击、输入、截图、执行 JS 等
 */
export class BrowserHandler {
  private sessionId: string = 'loop-browser'
  private webbridgeAvailable: boolean = false
  private lastScreenshotPath: string | null = null
  private lastUrl: string = ''

  /**
   * 检查 WebBridge 是否可用
   */
  async checkWebBridge(): Promise<boolean> {
    try {
      const response = await this.httpRequest({ action: 'list_tabs', args: {} })
      this.webbridgeAvailable = response.success !== false
      return this.webbridgeAvailable
    } catch {
      this.webbridgeAvailable = false
      return false
    }
  }

  /**
   * 导航到指定 URL
   */
  async navigate(url: string, newTab: boolean = false): Promise<{ success: boolean; url: string; error?: string }> {
    if (!this.webbridgeAvailable) {
      await this.checkWebBridge()
    }
    if (!this.webbridgeAvailable) {
      return { success: false, url: '', error: 'Kimi WebBridge 不可用。请安装浏览器扩展并启动服务。' }
    }

    try {
      const response = await this.httpRequest({
        action: 'navigate',
        args: { url, newTab, group_title: 'Loop Browser' }
      })
      if (response.success) {
        this.lastUrl = response.url || url
        return { success: true, url: response.url || url }
      }
      return { success: false, url: '', error: response.error || '导航失败' }
    } catch (err: any) {
      return { success: false, url: '', error: err.message || '导航失败' }
    }
  }

  /**
   * 截取当前浏览器页面截图
   */
  async screenshot(): Promise<{ success: boolean; base64?: string; path?: string; error?: string }> {
    if (!this.webbridgeAvailable) {
      await this.checkWebBridge()
    }
    if (!this.webbridgeAvailable) {
      return { success: false, error: 'Kimi WebBridge 不可用' }
    }

    try {
      const outputPath = path.join(os.tmpdir(), `loop-browser-screenshot-${Date.now()}.png`)
      const response = await this.httpRequest({
        action: 'screenshot',
        args: { format: 'png', path: outputPath }
      })
      if (response.success) {
        const screenshotPath = response.path || outputPath
        this.lastScreenshotPath = screenshotPath
        // 读取截图文件为 base64
        try {
          const buffer = await fs.readFile(screenshotPath)
          const base64 = buffer.toString('base64')
          return { success: true, base64, path: screenshotPath }
        } catch {
          return { success: false, error: '截图文件读取失败' }
        }
      }
      return { success: false, error: response.error || '截图失败' }
    } catch (err: any) {
      return { success: false, error: err.message || '截图失败' }
    }
  }

  /**
   * 获取当前页面快照（文本内容）
   */
  async snapshot(): Promise<{ success: boolean; content?: string; error?: string }> {
    if (!this.webbridgeAvailable) {
      await this.checkWebBridge()
    }
    if (!this.webbridgeAvailable) {
      return { success: false, error: 'Kimi WebBridge 不可用' }
    }

    try {
      const response = await this.httpRequest({
        action: 'snapshot',
        args: {}
      })
      if (response.success) {
        // 将 accessibility tree 格式化为文本
        const content = this.formatSnapshotTree(response.tree)
        return { success: true, content }
      }
      return { success: false, error: response.error || '获取页面快照失败' }
    } catch (err: any) {
      return { success: false, error: err.message || '获取页面快照失败' }
    }
  }

  /**
   * 点击页面元素（通过 @e 引用或 CSS 选择器）
   */
  async click(selector: string): Promise<{ success: boolean; error?: string }> {
    if (!this.webbridgeAvailable) {
      await this.checkWebBridge()
    }
    if (!this.webbridgeAvailable) {
      return { success: false, error: 'Kimi WebBridge 不可用' }
    }

    try {
      const response = await this.httpRequest({
        action: 'click',
        args: { selector }
      })
      return { success: response.success !== false, error: response.error }
    } catch (err: any) {
      return { success: false, error: err.message || '点击失败' }
    }
  }

  /**
   * 在输入框中填写内容
   */
  async fill(selector: string, value: string): Promise<{ success: boolean; error?: string }> {
    if (!this.webbridgeAvailable) {
      await this.checkWebBridge()
    }
    if (!this.webbridgeAvailable) {
      return { success: false, error: 'Kimi WebBridge 不可用' }
    }

    try {
      const response = await this.httpRequest({
        action: 'fill',
        args: { selector, value }
      })
      return { success: response.success !== false, error: response.error }
    } catch (err: any) {
      return { success: false, error: err.message || '输入失败' }
    }
  }

  /**
   * 在当前页面执行 JavaScript
   */
  async evaluate(code: string): Promise<{ success: boolean; result?: any; error?: string }> {
    if (!this.webbridgeAvailable) {
      await this.checkWebBridge()
    }
    if (!this.webbridgeAvailable) {
      return { success: false, error: 'Kimi WebBridge 不可用' }
    }

    try {
      // 将代码包装为 IIFE 避免语法错误
      const wrappedCode = `(async () => { ${code} })()`
      const response = await this.httpRequest({
        action: 'evaluate',
        args: { code: wrappedCode }
      })
      if (response.success) {
        return { success: true, result: response.value }
      }
      return { success: false, error: response.error || '执行失败' }
    } catch (err: any) {
      return { success: false, error: err.message || '执行失败' }
    }
  }

  /**
   * 获取当前浏览器 URL
   */
  getLastUrl(): string {
    return this.lastUrl
  }

  /**
   * 获取最后截图路径
   */
  getLastScreenshotPath(): string | null {
    return this.lastScreenshotPath
  }

  /**
   * 获取 WebBridge 可用状态
   */
  isAvailable(): boolean {
    return this.webbridgeAvailable
  }

  // ===== 私有方法 =====

  private async httpRequest(body: any): Promise<any> {
    return new Promise((resolve, reject) => {
      const data = JSON.stringify({ ...body, session: this.sessionId })

      const req = http.request(WEBBRIDGE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data)
        },
        timeout: 60000
      }, (res) => {
        let responseData = ''
        res.on('data', chunk => responseData += chunk)
        res.on('end', () => {
          try {
            const json = JSON.parse(responseData)
            resolve(json)
          } catch {
            resolve({ success: false, error: responseData })
          }
        })
      })

      req.on('error', (err) => reject(err))
      req.on('timeout', () => {
        req.destroy()
        reject(new Error('Request timeout'))
      })
      req.write(data)
      req.end()
    })
  }

  /**
   * 格式化 accessibility tree 为可读文本
   */
  private formatSnapshotTree(tree: any): string {
    if (!tree) return ''
    // 简化处理：将 tree 转为 JSON 字符串
    // 实际应用中可以根据 tree 结构提取关键信息
    return JSON.stringify(tree, null, 2)
  }
}

// 单例实例
export const browserHandler = new BrowserHandler()
