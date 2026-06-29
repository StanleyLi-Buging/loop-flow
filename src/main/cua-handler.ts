import * as fs from 'fs/promises'
import * as path from 'path'
import * as os from 'os'

/**
 * CUA (Computer Use Agent) Handler
 * 基于 cua-main 架构的 Computer 操作接口
 * 
 * 核心能力：
 * - screenshot: 截取屏幕并返回 base64
 * - click: 点击指定坐标
 * - type: 输入文字
 * - keypress: 按下键盘快捷键
 * - scroll: 滚动
 * - move: 移动鼠标
 * - drag: 拖拽
 * - wait: 等待
 * 
 * 每个 action 执行后必须截图反馈（cua-main 的核心模式）
 */

// 可选依赖：如果没有安装 @nut-tree-fork/nut-js，使用模拟实现
let nutAvailable = false
let nutModule: any = null

try {
  nutModule = require('@nut-tree-fork/nut-js')
  nutAvailable = true
} catch {
  console.warn('[CUA] @nut-tree-fork/nut-js not installed, computer tools will be simulated')
  console.warn('[CUA] Install with: npm install @nut-tree-fork/nut-js')
}

export interface ComputerDimensions {
  width: number
  height: number
}

export interface ScreenshotResult {
  base64: string
  width: number
  height: number
}

export class CUAHandler {
  private screenshotDelayMs: number = 500
  private scaleFactor: number = 1

  constructor(options?: { screenshotDelayMs?: number; scaleFactor?: number }) {
    if (options?.screenshotDelayMs) this.screenshotDelayMs = options.screenshotDelayMs
    if (options?.scaleFactor) this.scaleFactor = options.scaleFactor
  }

  /**
   * 截图并返回 base64 编码的 PNG
   */
  async screenshot(): Promise<ScreenshotResult> {
    if (!nutAvailable || !nutModule) {
      // 模拟实现：返回一个空白的 1x1 像素图片
      return {
        base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        width: 1,
        height: 1
      }
    }

    try {
      const { screen } = nutModule
      const image = await screen.capture()
      const buffer = await image.toPNG()
      const base64 = buffer.toString('base64')
      return {
        base64,
        width: image.width,
        height: image.height
      }
    } catch (err: any) {
      console.error('[CUA] Screenshot failed:', err)
      throw new Error(`截图失败: ${err.message || err}`)
    }
  }

  /**
   * 点击指定坐标
   */
  async click(x: number, y: number, button: 'left' | 'right' | 'middle' = 'left'): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated click at (${x}, ${y}) with ${button} button`)
      return
    }

    const { mouse, Button } = nutModule
    const btnMap: Record<string, any> = {
      left: Button.LEFT,
      right: Button.RIGHT,
      middle: Button.MIDDLE
    }

    await mouse.setPosition({ x, y })
    await mouse.click(btnMap[button] || Button.LEFT)
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 双击
   */
  async doubleClick(x: number, y: number): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated double-click at (${x}, ${y})`)
      return
    }

    const { mouse, Button } = nutModule
    await mouse.setPosition({ x, y })
    await mouse.doubleClick(Button.LEFT)
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 右键点击
   */
  async rightClick(x: number, y: number): Promise<void> {
    return this.click(x, y, 'right')
  }

  /**
   * 输入文字
   */
  async type(text: string): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated type: "${text}"`)
      return
    }

    const { keyboard } = nutModule
    await keyboard.type(text)
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 按下键盘快捷键
   */
  async keypress(keys: string[]): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated keypress: ${keys.join('+')}`)
      return
    }

    const { keyboard, Key } = nutModule
    const keyMap: Record<string, any> = {
      'ctrl': Key.LeftControl, 'control': Key.LeftControl,
      'alt': Key.LeftAlt, 'shift': Key.LeftShift,
      'meta': Key.LeftMeta, 'command': Key.LeftMeta, 'win': Key.LeftMeta,
      'enter': Key.Return, 'return': Key.Return,
      'tab': Key.Tab, 'escape': Key.Escape, 'esc': Key.Escape,
      'backspace': Key.Backspace, 'delete': Key.Delete,
      'space': Key.Space, 'up': Key.Up, 'down': Key.Down,
      'left': Key.Left, 'right': Key.Right,
      'home': Key.Home, 'end': Key.End, 'pageup': Key.PageUp, 'pagedown': Key.PageDown,
      'a': Key.A, 'b': Key.B, 'c': Key.C, 'd': Key.D, 'e': Key.E,
      'f': Key.F, 'g': Key.G, 'h': Key.H, 'i': Key.I, 'j': Key.J,
      'k': Key.K, 'l': Key.L, 'm': Key.M, 'n': Key.N, 'o': Key.O,
      'p': Key.P, 'q': Key.Q, 'r': Key.R, 's': Key.S, 't': Key.T,
      'u': Key.U, 'v': Key.V, 'w': Key.W, 'x': Key.X, 'y': Key.Y,
      'z': Key.Z,
      '0': Key.Num0, '1': Key.Num1, '2': Key.Num2, '3': Key.Num3,
      '4': Key.Num4, '5': Key.Num5, '6': Key.Num6, '7': Key.Num7,
      '8': Key.Num8, '9': Key.Num9
    }

    const mappedKeys = keys.map(k => keyMap[k.toLowerCase()] || Key.Space)
    
    // 按下所有修饰键
    for (const key of mappedKeys) {
      await keyboard.pressKey(key)
    }
    // 释放所有键（逆序）
    for (let i = mappedKeys.length - 1; i >= 0; i--) {
      await keyboard.releaseKey(mappedKeys[i])
    }
    
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 滚动
   */
  async scroll(x: number, y: number, scrollX: number = 0, scrollY: number = 0): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated scroll at (${x}, ${y}) by (${scrollX}, ${scrollY})`)
      return
    }

    const { mouse } = nutModule
    await mouse.setPosition({ x, y })
    if (scrollX !== 0) {
      await mouse.scrollLeft(-scrollX)
    }
    if (scrollY !== 0) {
      await mouse.scrollDown(-scrollY)
    }
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 移动鼠标
   */
  async move(x: number, y: number): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated move to (${x}, ${y})`)
      return
    }

    const { mouse } = nutModule
    await mouse.setPosition({ x, y })
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 拖拽
   */
  async drag(startX: number, startY: number, endX: number, endY: number): Promise<void> {
    if (!nutAvailable || !nutModule) {
      console.log(`[CUA] Simulated drag from (${startX}, ${startY}) to (${endX}, ${endY})`)
      return
    }

    const { mouse, Button } = nutModule
    await mouse.setPosition({ x: startX, y: startY })
    await mouse.pressButton(Button.LEFT)
    await mouse.setPosition({ x: endX, y: endY })
    await mouse.releaseButton(Button.LEFT)
    await this.delay(this.screenshotDelayMs)
  }

  /**
   * 等待
   */
  async wait(ms: number = 1000): Promise<void> {
    await this.delay(ms)
  }

  /**
   * 获取屏幕尺寸
   */
  async getDimensions(): Promise<ComputerDimensions> {
    if (!nutAvailable || !nutModule) {
      return { width: 1920, height: 1080 }
    }

    const { screen } = nutModule
    try {
      const region = await screen.find({ path: '' })
      return { width: region.width || 1920, height: region.height || 1080 }
    } catch {
      return { width: 1920, height: 1080 }
    }
  }

  /**
   * 执行单个 computer action（cua-main 风格）
   * 执行后自动截图并返回结果
   */
  async executeAction(action: { type: string; [key: string]: any }): Promise<ScreenshotResult> {
    const { type } = action

    switch (type) {
      case 'click':
        await this.click(action.x, action.y, action.button || 'left')
        break
      case 'double_click':
        await this.doubleClick(action.x, action.y)
        break
      case 'right_click':
        await this.rightClick(action.x, action.y)
        break
      case 'type':
        await this.type(action.text)
        break
      case 'keypress':
        await this.keypress(action.keys)
        break
      case 'scroll':
        await this.scroll(action.x, action.y, action.scroll_x || 0, action.scroll_y || 0)
        break
      case 'move':
        await this.move(action.x, action.y)
        break
      case 'drag':
        await this.drag(action.start_x, action.start_y, action.end_x, action.end_y)
        break
      case 'wait':
        await this.wait(action.ms || 1000)
        break
      case 'screenshot':
        // 直接截图，不需要额外操作
        break
      case 'terminate':
        // 终止操作，不截图
        return { base64: '', width: 0, height: 0 }
      default:
        throw new Error(`Unknown action type: ${type}`)
    }

    // 执行后截图（cua-main 的核心模式）
    return this.screenshot()
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}

// 单例实例
export const cuaHandler = new CUAHandler()
