import { spawn, exec } from 'child_process'
import path from 'path'
import fs from 'fs/promises'
import { existsSync } from 'fs'

const DOCKER_IMAGE = 'loop-sandbox:latest'
const CONTAINER_PREFIX = 'loop-sandbox-'

export interface SandboxInfo {
  containerId: string
  projectPath: string
  status: 'running' | 'stopped' | 'error'
  createdAt: Date
}

export interface SandboxCommandResult {
  stdout: string
  stderr: string
  exitCode: number
}

/**
 * DockerSandbox - Docker 容器沙箱管理器
 * 用于安全地执行 AI 生成的代码和命令
 */
export class DockerSandbox {
  private containers: Map<string, SandboxInfo> = new Map()
  private dockerAvailable: boolean | null = null

  /**
   * 检查 Docker 是否可用
   */
  async checkDocker(): Promise<boolean> {
    if (this.dockerAvailable !== null) {
      return this.dockerAvailable
    }
    try {
      const result = await this.execCommand('docker --version')
      if (result.exitCode !== 0) {
        this.dockerAvailable = false
        return false
      }
      const infoResult = await this.execCommand('docker info')
      this.dockerAvailable = infoResult.exitCode === 0
      return this.dockerAvailable
    } catch {
      this.dockerAvailable = false
      return false
    }
  }

  /**
   * 构建沙箱镜像
   */
  async buildImage(): Promise<boolean> {
    if (!await this.checkDocker()) {
      console.warn('[DockerSandbox] Docker 不可用，跳过构建镜像')
      return false
    }

    try {
      // 查找 Dockerfile 路径
      const possiblePaths = [
        path.join(process.cwd(), 'docker', 'Dockerfile.sandbox'),
        path.join(__dirname, '..', 'docker', 'Dockerfile.sandbox'),
        path.join(__dirname, '..', '..', 'docker', 'Dockerfile.sandbox'),
      ]

      let dockerfilePath: string | null = null
      for (const p of possiblePaths) {
        if (existsSync(p)) {
          dockerfilePath = p
          break
        }
      }

      if (!dockerfilePath) {
        console.warn('[DockerSandbox] 未找到 Dockerfile.sandbox')
        return false
      }

      const dockerfileDir = path.dirname(dockerfilePath)
      console.log(`[DockerSandbox] 构建镜像: ${DOCKER_IMAGE}`)

      const result = await this.execCommand(
        `docker build -t ${DOCKER_IMAGE} -f Dockerfile.sandbox .`,
        { cwd: dockerfileDir, timeout: 300000 }
      )

      if (result.exitCode !== 0) {
        console.error('[DockerSandbox] 镜像构建失败:', result.stderr)
        return false
      }

      console.log('[DockerSandbox] 镜像构建成功')
      return true
    } catch (err: any) {
      console.error('[DockerSandbox] 镜像构建异常:', err.message)
      return false
    }
  }

  /**
   * 创建并启动沙箱容器
   */
  async create(projectPath: string): Promise<string | undefined> {
    if (!await this.checkDocker()) {
      console.warn('[DockerSandbox] Docker 不可用，无法创建沙箱')
      return undefined
    }

    // 确保镜像存在
    const imageExists = await this.checkImageExists()
    if (!imageExists) {
      const built = await this.buildImage()
      if (!built) return undefined
    }

    const containerId = `${CONTAINER_PREFIX}${Date.now()}`

    try {
      // 检查项目路径是否存在
      if (!existsSync(projectPath)) {
        console.error(`[DockerSandbox] 项目路径不存在: ${projectPath}`)
        return undefined
      }

      // 创建容器并挂载项目目录
      const result = await this.execCommand(
        `docker run -d --name ${containerId} -v "${projectPath}:/workspace" --workdir /workspace ${DOCKER_IMAGE}`,
        { timeout: 60000 }
      )

      if (result.exitCode !== 0) {
        console.error('[DockerSandbox] 容器启动失败:', result.stderr)
        return undefined
      }

      const dockerContainerId = result.stdout.trim()
      const info: SandboxInfo = {
        containerId: dockerContainerId,
        projectPath,
        status: 'running',
        createdAt: new Date()
      }

      this.containers.set(containerId, info)
      console.log(`[DockerSandbox] 容器创建成功: ${containerId}`)
      return containerId
    } catch (err: any) {
      console.error('[DockerSandbox] 创建容器异常:', err.message)
      return undefined
    }
  }

  /**
   * 在沙箱中执行命令
   */
  async execute(containerId: string, command: string, cwd?: string): Promise<SandboxCommandResult> {
    const info = this.containers.get(containerId)
    if (!info) {
      return { stdout: '', stderr: `容器不存在: ${containerId}`, exitCode: 1 }
    }

    try {
      const workdir = cwd ? `--workdir /workspace/${cwd}` : '--workdir /workspace'
      const result = await this.execCommand(
        `docker exec ${workdir} ${containerId} sh -c ${JSON.stringify(command)}`,
        { timeout: 120000 }
      )
      return result
    } catch (err: any) {
      return { stdout: '', stderr: err.message, exitCode: 1 }
    }
  }

  /**
   * 读取容器内文件
   */
  async readFile(containerId: string, filePath: string): Promise<string> {
    try {
      const result = await this.execCommand(
        `docker exec ${containerId} cat ${JSON.stringify(filePath)}`,
        { timeout: 30000 }
      )
      if (result.exitCode !== 0) {
        throw new Error(result.stderr)
      }
      return result.stdout
    } catch (err: any) {
      throw new Error(`读取文件失败: ${err.message}`)
    }
  }

  /**
   * 写入容器内文件
   */
  async writeFile(containerId: string, filePath: string, content: string): Promise<void> {
    try {
      // 使用 base64 编码避免引号问题
      const base64 = Buffer.from(content).toString('base64')
      const result = await this.execCommand(
        `docker exec ${containerId} sh -c 'echo ${base64} | base64 -d > ${filePath}'`,
        { timeout: 30000 }
      )
      if (result.exitCode !== 0) {
        throw new Error(result.stderr)
      }
    } catch (err: any) {
      throw new Error(`写入文件失败: ${err.message}`)
    }
  }

  /**
   * 销毁沙箱容器
   */
  async destroy(containerId: string): Promise<boolean> {
    const info = this.containers.get(containerId)
    if (!info) return false

    try {
      // 停止容器
      await this.execCommand(`docker stop ${containerId}`, { timeout: 30000 })
      // 删除容器
      await this.execCommand(`docker rm ${containerId}`, { timeout: 30000 })
      this.containers.delete(containerId)
      console.log(`[DockerSandbox] 容器销毁成功: ${containerId}`)
      return true
    } catch (err: any) {
      console.error('[DockerSandbox] 销毁容器异常:', err.message)
      return false
    }
  }

  /**
   * 获取所有容器列表
   */
  listContainers(): SandboxInfo[] {
    return Array.from(this.containers.values())
  }

  /**
   * 检查镜像是否已存在
   */
  async checkImageExists(): Promise<boolean> {
    try {
      const result = await this.execCommand(`docker images -q ${DOCKER_IMAGE}`)
      return result.exitCode === 0 && result.stdout.trim().length > 0
    } catch {
      return false
    }
  }

  /**
   * 执行系统命令
   */
  private execCommand(command: string, options?: { cwd?: string; timeout?: number }): Promise<SandboxCommandResult> {
    return new Promise((resolve) => {
      const child = spawn(command, { shell: true, cwd: options?.cwd, windowsHide: true })
      let stdout = ''
      let stderr = ''
      let timeoutId: ReturnType<typeof setTimeout> | null = null

      child.stdout?.on('data', (data) => {
        stdout += data.toString()
      })

      child.stderr?.on('data', (data) => {
        stderr += data.toString()
      })

      child.on('close', (code) => {
        if (timeoutId) clearTimeout(timeoutId)
        resolve({ stdout, stderr, exitCode: code ?? 0 })
      })

      child.on('error', (err) => {
        if (timeoutId) clearTimeout(timeoutId)
        resolve({ stdout, stderr: err.message, exitCode: 1 })
      })

      if (options?.timeout) {
        timeoutId = setTimeout(() => {
          child.kill('SIGKILL')
          resolve({ stdout, stderr: '命令执行超时', exitCode: 124 })
        }, options.timeout)
      }
    })
  }
}

// 单例实例
export const dockerSandbox = new DockerSandbox()
