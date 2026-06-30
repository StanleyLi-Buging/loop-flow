import { useStore } from '../store'
import { AgentEngine, DEFAULT_ENGINE_CONFIG } from '../engine'
import type { AgentConfig, AgentMessage, ExecutionLog, AcceptanceCriterion, Checkpoint } from '@loop-types'

/**
 * 团队讨论式多 Agent 协调引擎
 * 
 * 架构：
 * - Director（总监）：了解完整上下文，制定计划，整合团队意见
 * - Worker（工作员）：参与技术讨论，提出可行性意见，执行最终方案
 * - Reviewer（审核员）：参与技术讨论，从验收角度提建议，最终验收
 * 
 * 核心改进：在 Director 出计划后，增加「团队讨论」环节。
 * 所有成员先对计划发表技术意见，Director 整合后再执行。
 */

class LoopOrchestrator {
  private directorEngine: AgentEngine | null = null
  private workerEngines: Map<string, AgentEngine> = new Map()
  private reviewerEngine: AgentEngine | null = null
  private abortController: AbortController | null = null
  private eventUnsubscribers: (() => void)[] = []
  private pendingApproval: { resolve: (approved: boolean) => void } | null = null
  private previousPlan: string = ''

  async start() {
    if (this.abortController && !this.abortController.signal.aborted) {
      throw new Error('Loop 已经在运行中，请先停止当前执行')
    }

    const state = useStore.getState()
    const { currentProject, agents, settings } = state

    if (!currentProject || agents.length === 0) {
      throw new Error('没有项目或 Agent 配置')
    }

    const director = agents.find(a => a.role === 'director')
    const workers = agents.filter(a => a.role !== 'director' && a.role !== 'reviewer')
    const reviewer = agents.find(a => a.role === 'reviewer')

    if (!director || workers.length === 0) {
      throw new Error('缺少总监或执行角色')
    }

    // 检查点恢复
    const { restored, startFromPhase, checkpoint } = await this.checkAndRestoreCheckpoint(director.id)
    if (restored) {
      this.addLog('info', `从检查点恢复：${startFromPhase} 阶段，继续执行...`)
    }

    this.abortController = new AbortController()
    state.setRunning(true)
    state.setPaused(false)
    if (!restored) {
      state.clearLogs()
    }

    const engineConfig = {
      ...DEFAULT_ENGINE_CONFIG,
      autoApprove: settings.controlMode === 'full-auto',
      maxTurnSteps: 25
    }

    this.directorEngine = new AgentEngine(engineConfig)
    this.reviewerEngine = reviewer ? new AgentEngine(engineConfig) : null

    for (const worker of workers) {
      this.workerEngines.set(worker.id, new AgentEngine(engineConfig))
    }

    this.registerEventListeners()

    try {
      await this.runOrchestration(director, workers, reviewer, currentProject.path, restored, startFromPhase, checkpoint)
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Loop 执行错误:', err)
        this.addLog('error', `执行错误: ${err.message}`)
      }
    } finally {
      state.setRunning(false)
      state.clearActiveAgents()
      this.cleanup()
    }
  }

  stop() {
    this.abortController?.abort()
    this.directorEngine?.cancel()
    this.workerEngines.forEach(e => e.cancel())
    this.reviewerEngine?.cancel()
    this.resume()
    // 保存为 idle 状态
    this.saveStateSnapshot('idle')
  }

  pause() {
    useStore.getState().setPaused(true)
    this.directorEngine?.pause()
    this.workerEngines.forEach(e => e.pause())
    this.reviewerEngine?.pause()
    // 保存当前暂停状态（包含 previousPlan、iteration、failCount）
    this.saveStateSnapshot('paused')
  }

  resume() {
    useStore.getState().setPaused(false)
    this.directorEngine?.resume()
    this.workerEngines.forEach(e => e.resume())
    this.reviewerEngine?.resume()
  }

  /**
   * 保存执行状态快照到 state.json
   */
  private async saveStateSnapshot(status: 'idle' | 'paused' | 'working') {
    const project = useStore.getState().currentProject
    if (!project) return

    try {
      await window.electronAPI.saveProjectState(project.path, {
        status,
        currentAgentId: null,
        iteration: useStore.getState().iteration,
        failCount: useStore.getState().failCount,
        previousPlan: this.previousPlan
      })
    } catch (err) {
      console.error('保存状态快照失败:', err)
    }
  }

  /**
   * 加载执行状态快照
   */
  private async loadStateSnapshot(): Promise<{ status: string; iteration: number; failCount: number; previousPlan: string } | null> {
    const project = useStore.getState().currentProject
    if (!project) return null

    try {
      const projectData = await window.electronAPI.loadProject(project.path)
      if (!projectData.state) return null
      return {
        status: projectData.state.status || 'idle',
        iteration: projectData.state.iteration || 0,
        failCount: projectData.state.failCount || 0,
        previousPlan: projectData.state.previousPlan || ''
      }
    } catch (err) {
      console.log('无状态快照或加载失败:', err)
      return null
    }
  }

  /**
   * 核心编排循环（含团队讨论）
   * 
   * 流程：
   * 1. Director 制定计划（了解完整设计对话上下文）
   * 2. 团队讨论（所有成员对计划发表技术意见）
   * 3. Director 整合最终计划（吸收团队意见）
   * 4. Worker 执行最终计划
   * 5. Reviewer 验收
   */
  private async runOrchestration(
    director: AgentConfig,
    workers: AgentConfig[],
    reviewer: AgentConfig | undefined,
    projectPath: string,
    restored: boolean = false,
    startFromPhase: 'director' | 'worker' | 'reviewer' | 'merge' | null = null,
    checkpoint: Checkpoint | null = null
  ) {
    const { settings, acceptanceCriteria, designConversation } = useStore.getState()
    let iteration = useStore.getState().iteration || 0
    let failCount = useStore.getState().failCount || 0
    const maxIterations = 50

    // 尝试恢复之前的状态（如果暂停后重启）
    const snapshot = await this.loadStateSnapshot()
    if (snapshot && snapshot.status === 'paused' && snapshot.previousPlan) {
      this.addLog('info', `=== 从上次暂停处恢复：迭代 ${snapshot.iteration} ===`)
      this.previousPlan = snapshot.previousPlan
      iteration = snapshot.iteration
      failCount = snapshot.failCount
      useStore.setState({ iteration, failCount })
    }

    this.addLog('info', '=== Loop 开始执行 ===')
    this.addLog('info', `项目: ${projectPath}`)
    this.addLog('info', `总监: ${director.name}`)
    this.addLog('info', `工作员: ${workers.map(w => w.name).join(', ')}`)
    if (reviewer) this.addLog('info', `审核员: ${reviewer.name}`)
    if (designConversation.length > 0) {
      this.addLog('info', `已加载设计对话: ${designConversation.length} 条消息`)
    }

    while (!this.abortController?.signal.aborted && iteration < maxIterations) {
      useStore.getState().addActiveAgent(director.id)

      // ===== 1. Director 制定计划 =====
      this.addLog('info', `\n--- 迭代 ${iteration + 1} ---`)
      this.addLog('info', '总监正在制定计划...')

      const directorResult = await this.directorEngine!.executeTurn(
        director,
        projectPath,
        this.buildDirectorInitialMessages(designConversation, director.id),
        this.buildDirectorPrompt(director, workers, reviewer, acceptanceCriteria, iteration, failCount, designConversation, this.previousPlan)
      )

      if (this.abortController?.signal.aborted) break

      const directorOutput = directorResult.messages
        .filter(m => m.role === 'assistant')
        .map(m => m.content)
        .join('\n')

      // 解析冲突检测标记
      const conflictMatch = directorOutput.match(/\[CONFLICT:\s*(detected|none)\]/i)
      const conflictType = conflictMatch ? conflictMatch[1].toLowerCase() as 'detected' | 'none' : 'none'
      // 同时解析变化评估（用于日志和兼容）
      const changeMatch = directorOutput.match(/\[CHANGE:\s*(minimal|major|new)\]/i)
      const changeType = changeMatch ? changeMatch[1].toLowerCase() as 'minimal' | 'major' | 'new' : 'new'
      // 解析快速执行标记（方案 B）
      const fastExecMatch = directorOutput.match(/\[FAST_EXEC:\s*(true|false)\]/i)
      const fastExec = fastExecMatch ? fastExecMatch[1].toLowerCase() === 'true' : false
      const cleanPlan = directorOutput.replace(/\[CONFLICT:\s*(detected|none)\]\s*\n?/i, '').replace(/\[CHANGE:\s*(minimal|major|new)\]\s*\n?/i, '').replace(/\[FAST_EXEC:\s*(true|false)\]\s*\n?/i, '').trim()

      // 检查 Director 是否对需求不清楚
      const unclearKeywords = ['不清楚', '不明确', '需要澄清', '缺少信息', '无法确定', 'unclear', 'ambiguous', 'need clarification', 'insufficient information']
      const isUnclear = unclearKeywords.some(k => directorOutput.toLowerCase().includes(k.toLowerCase()))
      if (isUnclear) {
        this.addLog('warning', 'Director 对需求不够清楚，需要用户澄清')
        const userInput = await this.waitForUserClarification(
          '需求需要澄清',
          cleanPlan,
          'AI 对需求不够明确，请补充说明：',
          director.id
        )
        if (userInput) {
          // 将用户澄清添加到需求中，并让 Director 重新规划
          useStore.getState().addMessage({
            id: `user-clarification-${Date.now()}`,
            agentId: 'user',
            role: 'user',
            content: `【用户澄清】\n${userInput}`,
            timestamp: new Date().toISOString()
          })
          this.addLog('info', '用户已澄清需求，重新生成计划...')
          // 重新生成 Director 计划（简单起见，继续下一轮迭代）
        }
      }

      this.addLog('success', '总监计划完成')
      useStore.getState().removeActiveAgent(director.id)

      // 保存检查点：Director 计划完成
      await this.saveCheckpoint(iteration, failCount, cleanPlan, 'director')

      // 把总监计划存入消息记录（清理掉 CHANGE 标记）
      useStore.getState().addMessage({
        id: `director-plan-${Date.now()}`,
        agentId: director.id,
        role: 'assistant',
        content: `【第 ${iteration + 1} 轮计划】\n${cleanPlan}`,
        timestamp: new Date().toISOString()
      })

      if (fastExec) {
        this.addLog('info', '⚡ 快速执行模式：跳过团队讨论和审核，直接执行')
      }

      if (conflictType === 'none') {
        this.addLog('info', '✅ 冲突检测：无冲突，跳过团队讨论，直接执行')
      } else if (!fastExec) {
        this.addLog('info', '⚠️ 冲突检测：检测到冲突，需要团队讨论')
      }

      // 手动模式：等待用户批准计划（快速执行模式下跳过）
      if (settings.controlMode === 'manual' && !fastExec) {
        const approved = await this.waitForUserApproval(
          '总监确认：计划',
          cleanPlan,
          conflictType === 'none' ? '无冲突，是否直接执行？' : '检测到冲突，是否批准召开团队讨论？',
          director.id
        )
        if (!approved) {
          this.addLog('info', '用户取消了执行')
          break
        }
      }

      let teamDiscussion: string
      let finalPlan: string

      if (fastExec) {
        // ===== 快速执行：跳过所有讨论和审核 =====
        teamDiscussion = '（快速执行模式：跳过团队讨论和审核）'
        finalPlan = cleanPlan

        useStore.getState().addMessage({
          id: `team-discussion-${Date.now()}`,
          agentId: 'orchestrator',
          role: 'assistant',
          content: '【快速执行】任务简单明确，跳过团队讨论和审核，直接执行',
          timestamp: new Date().toISOString()
        })

        useStore.getState().addMessage({
          id: `final-plan-${Date.now()}`,
          agentId: director.id,
          role: 'assistant',
          content: `【最终计划】\n${finalPlan}`,
          timestamp: new Date().toISOString()
        })
      } else if (conflictType === 'none') {
        // ===== 2. 无冲突：跳过讨论 =====
        teamDiscussion = '（本轮无冲突，已跳过团队讨论）'
        finalPlan = cleanPlan

        useStore.getState().addMessage({
          id: `team-discussion-${Date.now()}`,
          agentId: 'orchestrator',
          role: 'assistant',
          content: '【团队确认】无冲突，跳过讨论，直接执行',
          timestamp: new Date().toISOString()
        })

        useStore.getState().addMessage({
          id: `final-plan-${Date.now()}`,
          agentId: director.id,
          role: 'assistant',
          content: `【最终计划】\n${finalPlan}`,
          timestamp: new Date().toISOString()
        })
      } else {
        // ===== 2. 团队讨论（快速确认） =====
        this.addLog('info', '\n🗣️ 正在快速技术确认...')
        teamDiscussion = await this.runTeamDiscussion(
          director, workers, reviewer, cleanPlan, acceptanceCriteria
        )
        this.addLog('success', '团队确认完成')

        // 检查讨论是否达成共识（如果没有，先让总监回答，再弹窗问用户）
        const hasConsensus = this.checkConsensus(teamDiscussion)
        if (!hasConsensus) {
          this.addLog('warning', '团队讨论未达成共识，总监正在回答成员问题...')
          
          // P0-3: 先调用总监 QA，让总监回答成员问题
          const directorAnswer = await this.runDirectorQA(director, cleanPlan, teamDiscussion)
          teamDiscussion += `\n\n[总监回答]\n${directorAnswer}`
          
          this.addLog('warning', '总监已回答，但仍需用户最终决策')
          const userInput = await this.waitForUserClarification(
            '团队讨论需要澄清',
            teamDiscussion,
            '团队成员对计划存在分歧，总监已给出回答。请提供您的最终意见或指示：',
            director.id
          )
          if (userInput) {
            teamDiscussion += `\n\n[用户澄清]\n${userInput}`
          }
        }

        // 把讨论内容存入消息记录
        useStore.getState().addMessage({
          id: `team-discussion-${Date.now()}`,
          agentId: 'orchestrator',
          role: 'assistant',
          content: `【团队快速确认】\n${teamDiscussion}`,
          timestamp: new Date().toISOString()
        })

        // 手动模式：等待用户批准讨论结果
        if (settings.controlMode === 'manual') {
          const approved = await this.waitForUserApproval(
            '总监确认：讨论结果',
            teamDiscussion,
            '是否批准整合最终计划？',
            director.id
          )
          if (!approved) {
            this.addLog('info', '用户取消了执行')
            break
          }
        }

        // ===== 3. Director 整合最终计划 =====
        useStore.getState().addActiveAgent(director.id)
        this.addLog('info', '总监正在整合团队意见...')
        
        // 先创建消息，让流式输出实时追加到这条消息（用户可以看到整合过程）
        useStore.getState().addMessage({
          id: `final-plan-${Date.now()}`,
          agentId: director.id,
          role: 'assistant',
          content: '【最终计划】\n',
          timestamp: new Date().toISOString()
        })
        
        finalPlan = await this.buildFinalPlan(director, cleanPlan, teamDiscussion)
        this.addLog('success', '最终计划已确定')
        useStore.getState().removeActiveAgent(director.id)

        // 手动模式：等待用户批准执行
        if (settings.controlMode === 'manual') {
          const approved = await this.waitForUserApproval(
            '总监确认：最终计划',
            finalPlan,
            '是否批准执行？',
            director.id
          )
          if (!approved) {
            this.addLog('info', '用户取消了执行')
            break
          }
        }
      }

      // 更新 previousPlan 供下一轮使用
      this.previousPlan = finalPlan
      // 保存状态快照（每轮迭代结束时）
      await this.saveStateSnapshot('working')

      // ===== 4. Worker 执行最终计划 =====
      this.addLog('info', '正在分配最终任务给工作员...')

      const WORKER_TIMEOUT = 120000 // 2 分钟超时

      const workerResults = await Promise.allSettled(
        workers.map(async (worker) => {
          const workerEngine = this.workerEngines.get(worker.id)
          if (!workerEngine) return null

          useStore.getState().addActiveAgent(worker.id)
          this.addLog('info', `工作员 ${worker.name} 开始执行...`)

          // 创建 Worker 工作空间（传 projectPath 和 workerId，由主进程拼接路径）
          let workerWorkspacePath = projectPath
          try {
            const createResult = await window.electronAPI.createWorkspace(projectPath, worker.id)
            if (createResult.workspacePath) {
              workerWorkspacePath = createResult.workspacePath
            }
          } catch (e) {
            // 可能已存在，忽略
          }

          // 辅助函数：执行单个 Worker 带超时保护
          const executeWithTimeout = async () => {
            const timeoutPromise = new Promise<never>((_, reject) => {
              setTimeout(() => reject(new Error('Worker 执行超时（2分钟）')), WORKER_TIMEOUT)
            })
            return Promise.race([
              workerEngine!.executeTurn(
                worker,
                projectPath,
                [],
                this.buildWorkerPrompt(worker, finalPlan, acceptanceCriteria, teamDiscussion, workerWorkspacePath),
                workerWorkspacePath
              ),
              timeoutPromise
            ])
          }

          let result: Awaited<ReturnType<typeof workerEngine.executeTurn>>

          try {
            result = await executeWithTimeout()
          } catch (err: any) {
            this.addLog('warning', `工作员 ${worker.name} 首次执行失败: ${err.message}，正在重试...`)
            try {
              result = await executeWithTimeout()
            } catch (retryErr: any) {
              this.addLog('error', `工作员 ${worker.name} 重试失败: ${retryErr.message}`)
              useStore.getState().removeActiveAgent(worker.id)
              return { worker, failed: true, error: retryErr.message, result: { messages: [], usage: { inputTokens: 0, outputTokens: 0 } } }
            }
          }

          // 空输出重试：如果 Worker 没有输出任何内容也没有调用工具，自动重试一次
          const hasContent = result.messages.some(m => m.role === 'assistant' && (m.content || (m.toolCalls && m.toolCalls.length > 0)))
          if (!hasContent) {
            this.addLog('warning', `工作员 ${worker.name} 没有输出内容，正在重试...`)
            try {
              result = await executeWithTimeout()
            } catch (err: any) {
              this.addLog('error', `工作员 ${worker.name} 空输出重试失败: ${err.message}`)
              useStore.getState().removeActiveAgent(worker.id)
              return { worker, failed: true, error: err.message, result: { messages: [], usage: { inputTokens: 0, outputTokens: 0 } } }
            }
          }

          useStore.getState().removeActiveAgent(worker.id)
          this.addLog('info', `工作员 ${worker.name} 执行完成`)

          return { worker, failed: false, error: null, result }
        })
      )

      if (this.abortController?.signal.aborted) break

      // 合并所有 Worker 工作空间到主目录
      this.addLog('info', '正在合并工作空间...')
      const mergeResult = await window.electronAPI.mergeWorkspaces(projectPath, workers.map(w => w.id))
      if (mergeResult.conflicts.length > 0) {
        mergeResult.conflicts.forEach((c: { file: string; workers: string[] }) => {
          this.addLog('warning', `文件冲突: ${c.file} (${c.workers.join(' vs ')})`)
        })
      }
      this.addLog('success', `合并完成: ${mergeResult.merged.length} 个文件, ${mergeResult.conflicts.length} 个冲突`)

      const successfulWorkerResults = workerResults
        .filter((r) => r.status === 'fulfilled' && r.value !== null && r.value !== undefined)
        .map(r => (r as PromiseFulfilledResult<{ worker: AgentConfig; failed: boolean; error: string | null; result: { messages: AgentMessage[]; usage: { inputTokens: number; outputTokens: number } } }>).value)

      const failedWorkers = successfulWorkerResults.filter(r => r.failed)
      const passedWorkers = successfulWorkerResults.filter(r => !r.failed)

      if (failedWorkers.length > 0) {
        failedWorkers.forEach(fw => {
          this.addLog('error', `工作员 ${fw.worker.name} 执行失败: ${fw.error}`)
          useStore.getState().addMessage({
            id: `worker-fail-${Date.now()}-${fw.worker.id}`,
            agentId: fw.worker.id,
            role: 'assistant',
            content: `【执行失败】\n${fw.worker.name} 执行失败: ${fw.error}。后续迭代将重新尝试。`,
            timestamp: new Date().toISOString()
          })
        })
      }

      const workerOutputs = passedWorkers.map((r) => ({
        worker: r.worker,
        output: r.result.messages
          .filter((m: AgentMessage) => m.role === 'assistant')
          .map((m: AgentMessage) => m.content)
          .join('\n')
      }))

      this.addLog('success', `工作员执行完成，成功 ${passedWorkers.length} / ${workers.length}`)

      // 保存检查点：Worker 执行和合并完成（包含 workerOutputs）
      await this.saveCheckpoint(
        iteration, failCount, this.previousPlan, 'merge',
        workerOutputs.map(w => ({ workerId: w.worker.id, workerName: w.worker.name, output: w.output }))
      )

      // ===== 4.5 Worker 执行后文件存在检查 =====
      let hasEmptyWorker = false
      for (const wr of passedWorkers) {
        const worker = wr.worker
        const result = wr.result
        // 检查 Worker 是否调用了任何工具（tool 角色消息 或 assistant 消息中的 toolCalls）
        const hasToolCalls = result.messages.some((m: AgentMessage) => m.role === 'tool')
        const hasAssistantToolCalls = result.messages.some((m: AgentMessage) => m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0)

        if (!hasToolCalls && !hasAssistantToolCalls) {
          this.addLog('warning', `工作员 ${worker.name} 没有执行任何工具调用，可能没有创建文件`)
          hasEmptyWorker = true

          useStore.getState().addMessage({
            id: `worker-fail-${Date.now()}-${worker.id}`,
            agentId: worker.id,
            role: 'assistant',
            content: `【执行警告】\n${worker.name} 没有调用任何工具创建文件。请在下一轮重新执行该任务。`,
            timestamp: new Date().toISOString()
          })
        }
      }

      if (hasEmptyWorker) {
        this.addLog('warning', '检测到工作员未执行工具调用，本轮将标记为失败')
      }

      // ===== 5. Reviewer 验收（并行） =====
      let allPassed = true
      let reviewResults: { worker: AgentConfig; reviewText: string; passed: boolean }[] = []
      if (fastExec) {
        this.addLog('info', '⚡ 快速执行模式：跳过审核员验收')
      } else if (reviewer && workerOutputs.length > 0) {
        useStore.getState().addActiveAgent(reviewer.id)
        this.addLog('info', `审核员正在验收 ${workerOutputs.length} 个产出...`)

        const reviewPromises = workerOutputs.map(async ({ worker, output }) => {
          const reviewResult = await this.reviewerEngine!.executeTurn(
            reviewer,
            projectPath,
            [],
            this.buildReviewerPrompt(reviewer, output, acceptanceCriteria, worker.name, finalPlan)
          )

          const reviewText = reviewResult.messages
            .filter(m => m.role === 'assistant')
            .map(m => m.content)
            .join('\n')

          const passed = this.checkReviewPassed(reviewText)

          return { worker, reviewText, passed }
        })

        reviewResults = await Promise.all(reviewPromises)

        for (const { worker, reviewText, passed } of reviewResults) {
          if (passed) {
            this.addLog('success', `工作员 ${worker.name} 验收通过`)
          } else {
            this.addLog('warning', `工作员 ${worker.name} 验收不通过`)
            allPassed = false
          }

          useStore.getState().addMessage({
            id: `review-${Date.now()}-${worker.id}`,
            agentId: reviewer.id,
            role: 'assistant',
            content: `【验收 ${worker.name}】\n${reviewText}`,
            timestamp: new Date().toISOString()
          })
        }
        useStore.getState().removeActiveAgent(reviewer.id)
      } else {
        this.addLog('info', '无审核员，跳过验收')
      }

      // 保存检查点：Reviewer 验收完成
      await this.saveCheckpoint(
        iteration, failCount, this.previousPlan, 'reviewer',
        undefined,
        reviewResults.map(r => ({ workerId: r.worker.id, workerName: r.worker.name, reviewText: r.reviewText, passed: r.passed }))
      )

      if (this.abortController?.signal.aborted) break

      // ===== 6. 结果处理 =====
      iteration++
      useStore.getState().incrementIteration()

      if (allPassed) {
        this.addLog('success', `\n=== 迭代 ${iteration} 全部通过 ===`)
        failCount = 0
        useStore.getState().resetFailCount()

        if (settings.controlMode === 'manual' && !fastExec) {
          const shouldContinue = await this.waitForUserApproval(
            '总监确认：迭代',
            `本轮迭代 ${iteration} 全部通过。`,
            '是否继续下一轮？',
            director.id
          )
          if (!shouldContinue) {
            this.addLog('info', '用户选择结束')
            break
          }
        } else if (fastExec) {
          this.addLog('success', '⚡ 快速执行完成，任务结束')
          break
        }
      } else {
        failCount++
        useStore.getState().incrementFailCount()
        this.addLog('warning', `验收失败，当前失败次数: ${failCount}/${settings.failThreshold}`)

        if (failCount >= settings.failThreshold) {
          this.addLog('warning', '达到失败阈值，触发升级流程')

          useStore.getState().addActiveAgent(director.id)
          const upgradeResult = await this.directorEngine!.executeTurn(
            director,
            projectPath,
            [],
            this.buildUpgradePrompt(director, failCount, workerOutputs, teamDiscussion)
          )

          const upgradeText = upgradeResult.messages
            .filter(m => m.role === 'assistant')
            .map(m => m.content)
            .join('\n')

          this.addLog('info', `升级方案: ${upgradeText.slice(0, 200)}...`)

          if (settings.upgradeMode === 'semi-auto') {
            await this.waitForUserApproval(
              '总监确认：升级方案',
              upgradeText,
              '是否批准继续？',
              director.id
            )
          }

          failCount = 0
          useStore.getState().resetFailCount()
          useStore.getState().removeActiveAgent(director.id)
        }
      }
    }

    // 执行完成，清除检查点
    await this.clearCheckpoint()

    this.addLog('info', `\n=== Loop 执行结束，共 ${iteration} 轮迭代 ===`)
  }

  // ===== 团队讨论 =====

  /**
   * 召开团队技术讨论会（P2P 版本）
   * 每个 Worker 按顺序发言，可以看到之前所有成员的意见
   * 支持一轮 Worker 之间的直接回复
   */
  private async runTeamDiscussion(
    director: AgentConfig,
    workers: AgentConfig[],
    reviewer: AgentConfig | undefined,
    directorPlan: string,
    criteria: AcceptanceCriterion[]
  ): Promise<string> {
    const allMembers = [...workers, ...(reviewer ? [reviewer] : [])]
    const checklist = criteria.map(c => `- ${c.description}`).join('\n')

    this.addLog('info', `🗣️ 召开团队讨论会，共 ${allMembers.length} 人...`)

    // 第一轮：所有成员按顺序发表意见（后续成员可以看到之前的意见）
    const sharedDiscussion: string[] = []
    
    for (const member of allMembers) {
      if (this.abortController?.signal.aborted) break

      useStore.getState().addActiveAgent(member.id)

      const engine = member.role === 'reviewer' ? this.reviewerEngine : this.workerEngines.get(member.id)
      if (!engine) continue

      const prompt = this.buildTeamDiscussionPrompt(member, directorPlan, sharedDiscussion, checklist)

      const result = await engine.executeTurn(
        member,
        useStore.getState().currentProject?.path || '',
        [],
        prompt
      )

      const opinion = result.messages
        .filter(m => m.role === 'assistant')
        .map(m => m.content)
        .join('\n')

      this.addLog('info', `💬 ${member.name} 已发表意见`)
      useStore.getState().removeActiveAgent(member.id)

      // 把意见存入消息记录
      useStore.getState().addMessage({
        id: `discussion-${Date.now()}-${member.id}`,
        agentId: member.id,
        role: 'assistant',
        content: `【讨论发言】\n${opinion}`,
        timestamp: new Date().toISOString()
      })

      sharedDiscussion.push(`[${member.name} 的意见]\n${opinion}`)
    }

    // 检测是否需要 P2P 回复轮（如果某成员明确引用了其他成员）
    const hasP2PReference = this.detectP2PReference(sharedDiscussion.join('\n\n'), allMembers)
    
    if (hasP2PReference && !this.abortController?.signal.aborted) {
      this.addLog('info', '检测到成员间直接引用，触发 P2P 回复轮...')
      
      for (const member of allMembers) {
        if (this.abortController?.signal.aborted) break

        const engine = member.role === 'reviewer' ? this.reviewerEngine : this.workerEngines.get(member.id)
        if (!engine) continue

        useStore.getState().addActiveAgent(member.id)

        const p2pPrompt = this.buildP2PReplyPrompt(member, directorPlan, sharedDiscussion, checklist)
        
        const result = await engine.executeTurn(
          member,
          useStore.getState().currentProject?.path || '',
          [],
          p2pPrompt
        )

        const reply = result.messages
          .filter(m => m.role === 'assistant')
          .map(m => m.content)
          .join('\n')

        // 只保存非空回复
        if (reply.trim() && reply.trim() !== '无' && reply.trim().toLowerCase() !== 'no') {
          sharedDiscussion.push(`[${member.name} 的回复]\n${reply}`)
          
          useStore.getState().addMessage({
            id: `p2p-${Date.now()}-${member.id}`,
            agentId: member.id,
            role: 'assistant',
            content: `【P2P 回复】\n${reply}`,
            timestamp: new Date().toISOString()
          })
        }

        useStore.getState().removeActiveAgent(member.id)
      }
    }

    return sharedDiscussion.join('\n\n')
  }

  private buildTeamDiscussionPrompt(
    member: AgentConfig,
    directorPlan: string,
    sharedDiscussion: string[],
    checklist: string
  ): string {
    const previousOpinions = sharedDiscussion.length > 0
      ? `## 之前成员的意见\n${sharedDiscussion.join('\n\n')}\n\n你可以同意、补充或反驳以上意见。`
      : '你是第一个发言的成员。'

    return `${member.systemPrompt}

${this.getSkillsAndCasesInjection()}

## 快速技术确认

总监提出了以下任务计划：

${directorPlan.slice(0, 1500)}${directorPlan.length > 1500 ? '...' : ''}

${previousOpinions}

## 验收标准
${checklist || '（未设置）'}

## 你的任务
你是 ${member.name}，请发表你的意见：

1. **你的任务是否清晰？** 如果计划中分配给你的任务不明确，请指出。
2. **方案是否可行？** 技术方案有致命缺陷吗？
3. **有什么风险或前置条件？**

如果计划没问题，直接说「同意，可以执行」。
如果前面的成员提出了有价值的问题，你可以直接回复（如"我同意 XXX 的观点"）。`
  }

  private buildP2PReplyPrompt(
    member: AgentConfig,
    directorPlan: string,
    sharedDiscussion: string[],
    checklist: string
  ): string {
    return `${member.systemPrompt}

## 团队讨论记录
${sharedDiscussion.join('\n\n')}

## 你的任务
你是 ${member.name}。

请检查是否有其他成员的意见需要回复：
- 如果有人提出了问题或风险，而你作为负责相关模块的成员，请回复如何解决。
- 如果有人直接回复了你，请确认或澄清。
- 如果没有需要回复的，直接说"无"。

回复要求：简洁，最多2句话。不要重复之前说过的话。`
  }

  private detectP2PReference(discussion: string, members: AgentConfig[]): boolean {
    const referencePatterns = [
      /同意\s+\w+/, /不同意\s+\w+/, /回复\s+\w+/, /针对\s+\w+/,
      /赞同\s+\w+/, /反对\s+\w+/, /补充\s+\w+/, /关于\s+\w+/,
      /agree with\s+\w+/i, /disagree with\s+\w+/i, /reply to\s+\w+/i,
      /refer to\s+\w+/i, /in response to\s+\w+/i
    ]
    
    for (const pattern of referencePatterns) {
      if (pattern.test(discussion)) return true
    }
    
    // 检测是否直接提到了其他成员的名字
    for (const member of members) {
      const regex = new RegExp(`(?:@|提到|引用|针对|回复|同意|反对|赞同|不同意|补充|关于|agree with|disagree with|reply to|in response to)\\s*${member.name}`, 'i')
      if (regex.test(discussion)) return true
    }
    
    return false
  }

  /**
   * Director 回答团队成员的问题
   * 让讨论形成闭环：成员提问 -> 总监回答
   */
  private async runDirectorQA(
    director: AgentConfig,
    directorPlan: string,
    teamDiscussion: string
  ): Promise<string> {
    useStore.getState().addActiveAgent(director.id)
    this.addLog('info', '总监正在回答团队成员的问题...')

    const prompt = `${director.systemPrompt}

## 你的原始计划
${directorPlan}

## 团队成员的意见和提问
${teamDiscussion}

## 你的任务
团队成员对你的计划发表了意见，并提出了一些问题和疑问。请逐一回答：

1. 回答每个成员提出的具体问题
2. 对有疑虑的地方进行澄清
3. 对有争议的地方给出决策
4. 如果需要调整计划，说明调整原因

回答要直接、具体，不要回避问题。如果某个问题确实无法解决，请说明原因。

请输出你的回答。`

    const result = await this.directorEngine!.executeTurn(
      director,
      useStore.getState().currentProject?.path || '',
      [],
      prompt
    )

    const qaText = result.messages
      .filter(m => m.role === 'assistant')
      .map(m => m.content)
      .join('\n')

    this.addLog('success', '总监回答完成')
    useStore.getState().removeActiveAgent(director.id)

    // 把回答存入消息记录
    useStore.getState().addMessage({
      id: `director-qa-${Date.now()}`,
      agentId: director.id,
      role: 'assistant',
      content: `【总监回答】\n${qaText}`,
      timestamp: new Date().toISOString()
    })

    return qaText
  }

  /**
   * Director 整合团队讨论意见，生成最终执行计划
   */
  private async buildFinalPlan(
    director: AgentConfig,
    originalPlan: string,
    teamDiscussion: string
  ): Promise<string> {
    const userRequirement = this.extractUserRequirement(useStore.getState().designConversation)

    const prompt = `${director.systemPrompt}

你是项目总监，负责回答团队问题并整合最终可执行的任务计划。

${this.getSkillsAndCasesInjection()}

## 用户需求
${userRequirement}

## 原始计划
${originalPlan}

## 团队成员的快速确认意见
${this.truncateText(teamDiscussion, 2000)}

## 你的任务

请根据团队成员的确认意见，完成以下两件事：

**1. 回答团队问题**（如果成员提出了问题或疑虑，直接给出简洁回答，每点不超过2句话）

**2. 输出最终任务计划**，包含：
- 任务分配表：每个工作员的具体任务、执行人、工作内容、输出文件、依赖关系
- 执行顺序
- 协作注意事项
- 推荐的技术方案
- Skill 建议（为每个工作员推荐最适合的 Skill）

要求：
- 每个工作员必须至少有一个明确的任务
- 每个任务必须指定具体的输出文件（完整文件名）
- 任务内容必须具体到可以执行的程度
- 如果团队成员有异议，说明如何调整
- 可以建议工作员使用某些 Skill，但工作员有权根据实际情况选择其他 Skill（如果工作员选择的 Skill 不存在，则回退到你的建议）

请直接输出完整的最终任务计划，不要重复原始计划。`

    const result = await this.directorEngine!.executeTurn(
      director,
      useStore.getState().currentProject?.path || '',
      [],
      prompt
    )

    return result.messages
      .filter(m => m.role === 'assistant')
      .map(m => m.content)
      .join('\n')
  }

  // ===== 提示词构建 =====

  /**
   * 构建 Director 的初始消息，包含完整设计对话
   */
  private buildDirectorInitialMessages(
    designConversation: AgentMessage[],
    directorId: string
  ): AgentMessage[] {
    const initialMessages: AgentMessage[] = []

    if (designConversation.length > 0) {
      // 传递完整设计对话，让引擎自动压缩上下文
      for (const msg of designConversation) {
        if (msg.role === 'user' || msg.role === 'assistant') {
          initialMessages.push({
            id: `design-${msg.id || Date.now()}`,
            agentId: directorId,
            role: msg.role,
            content: msg.content,
            timestamp: new Date().toISOString()
          })
        }
      }
    }

    return initialMessages
  }

  private buildDesignSummary(designConversation: AgentMessage[]): string {
    if (designConversation.length === 0) {
      return '（无设计对话记录，请根据已有信息制定计划）'
    }
    const messages = designConversation
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => {
        const role = m.role === 'user' ? '用户' : '设计助手'
        const content = m.content.length > 500 ? m.content.slice(0, 500) + '...' : m.content
        return `[${role}] ${content}`
      })
      .join('\n\n---\n\n')
    return `之前你和用户（通过 AI 设计助手）进行了多轮讨论，共同设计了本团队架构。以下是对话记录：\n\n${messages}`
  }

  private extractUserRequirement(designConversation: AgentMessage[]): string {
    const firstUserMsg = designConversation.find(m => m.role === 'user')
    if (firstUserMsg) {
      return firstUserMsg.content
    }
    return '（未找到用户需求，请根据已有信息制定计划）'
  }

  private buildDirectorPrompt(
    director: AgentConfig,
    workers: AgentConfig[],
    reviewer: AgentConfig | undefined,
    criteria: AcceptanceCriterion[],
    iteration: number,
    failCount: number,
    designConversation: AgentMessage[] = [],
    previousPlan: string = ''
  ): string {
    const workerList = workers.map(w => `- ${w.name}（${w.description}）`).join('\n')
    const checklist = criteria.map(c => `- ${c.description}`).join('\n')
    const designSummary = this.buildDesignSummary(designConversation)
    const userRequirement = this.extractUserRequirement(designConversation)

    const previousPlanSection = previousPlan ? `
## 上一轮计划（已执行）
${previousPlan.slice(0, 2000)}${previousPlan.length > 2000 ? '...' : ''}

**重要：这不是当前需求，仅供参考。你必须基于当前用户需求制定新计划。**
` : ''

    let changeAssessment: string
    if (previousPlan) {
      changeAssessment = `

**变化评估要求**：在计划的开头，请用一行标记输出本次计划相对于上一轮计划的变化程度：
\`[CHANGE: minimal]\` — 微小变化：只需微调或修复上一轮的问题，大部分任务不变
\`[CHANGE: major]\` — 重大变化：任务有较大调整，需要重新讨论确认
\`[CHANGE: new]\` — 全新需求：完全不同的任务，需要完整讨论

**冲突检测要求**：在变化评估标记之后，请再用一行标记输出是否存在任务冲突：
\`[CONFLICT: detected]\` — 检测到冲突：例如性能冲突（要求轻量化但分配复杂动画）、技术栈冲突、目标冲突等
\`[CONFLICT: none]\` — 无冲突，任务之间兼容

**快速执行检测**：在冲突检测标记之后，请用一行标记输出本次任务是否可以快速执行：
\`[FAST_EXEC: true]\` — 任务简单明确（如只创建1-2个文件、简单修改），可直接执行，无需团队讨论和审核
\`[FAST_EXEC: false]\` — 任务复杂，需要完整团队讨论和审核

请诚实评估。如果计划大部分和上一轮一样，只修修补补，请标记 minimal。如果存在任何冲突，必须标记 [CONFLICT: detected]。如果任务非常简单（如只创建一个 HTML 文件），请标记 [FAST_EXEC: true]。`
    } else {
      changeAssessment = `

**变化评估要求**：在计划的开头，请输出标记：\`[CHANGE: new]\`（这是第一轮，全新需求）

**冲突检测要求**：在变化评估标记之后，请再用一行标记输出是否存在任务冲突：
\`[CONFLICT: detected]\` — 检测到冲突：例如性能冲突、技术栈冲突、目标冲突等
\`[CONFLICT: none]\` — 无冲突，任务之间兼容

**快速执行检测**：在冲突检测标记之后，请用一行标记输出本次任务是否可以快速执行：
\`[FAST_EXEC: true]\` — 任务简单明确（如只创建1-2个文件、简单修改），可直接执行，无需团队讨论和审核
\`[FAST_EXEC: false]\` — 任务复杂，需要完整团队讨论和审核

如果存在任何冲突，必须标记 [CONFLICT: detected]。如果任务清晰无歧义，标记 [CONFLICT: none]。如果任务非常简单（如只创建一个 HTML 文件或修改一个文件），请标记 [FAST_EXEC: true]。`
    }

    return `${director.systemPrompt}

你是项目总监，负责将用户需求拆解为可执行的任务，并分配给团队成员。

${this.getSkillsAndCasesInjection()}

## 用户需求（这是你要实现的目标）
${userRequirement}

## 设计对话记录
${designSummary}
${previousPlanSection}

## 当前状态
- 迭代次数: ${iteration + 1}
- 当前失败次数: ${failCount}
- 失败阈值: ${useStore.getState().settings.failThreshold}

## 团队成员（必须按名字分配任务）
${workerList}
${reviewer ? '\n审核员: ' + reviewer.name + '（负责最终验收）' : ''}

## 验收标准（参考，不要照搬）
${checklist || '（未设置验收标准）'}

## 你的任务：制定任务分配计划

请输出一份详细的任务分配计划。计划应包含：

1. **任务分配**：每个工作员的具体任务，包括：
   - 任务名称
   - 执行人（写团队成员的真实名字）
   - 具体工作内容（要写具体功能点，不要只说"做前端开发"）
   - 输出文件（完整的文件名，如 index.html, styles.css）
   - 依赖关系（哪些任务需要先完成）
   - 验收标准（可衡量的标准）
   - **建议使用的 Skill**（如果有相关的 Skill，建议工作员使用）

2. **执行顺序**：列出任务执行的先后顺序和原因

3. **协作注意事项**：团队成员如何配合、接口约定、数据格式、命名规范

4. **技术方案建议**：推荐的技术栈、文件组织结构、关键实现思路

重要提醒：
- 不要只列出验收标准，要分配具体的任务
- 每个任务必须指定给谁做
- 任务内容必须具体到可以执行的程度
- 必须指定输出文件的名字
- 如果团队成员有特定技能，请充分利用
- 可以建议工作员使用某些 Skill，但工作员有权根据实际情况选择其他 Skill（如果工作员选择的 Skill 不存在，则回退到你的建议）
${changeAssessment}`
  }

  private buildWorkerPrompt(
    worker: AgentConfig,
    finalPlan: string,
    criteria: AcceptanceCriterion[],
    teamDiscussion: string,
    workerWorkspacePath?: string
  ): string {
    const checklist = criteria.map(c => `- ${c.description}`).join('\n')
    const workspaceHint = workerWorkspacePath
      ? `\n\n**你的工作目录**：\`${workerWorkspacePath}\`\n所有文件操作的路径都是相对于这个目录的。\n例如：path: "test.html" 会写入 \`${workerWorkspacePath}/test.html\``
      : ''

    return `${worker.systemPrompt}

${this.getSkillsAndCasesInjection()}

## 团队讨论记录（包含总监对问题的回答）
${this.truncateText(teamDiscussion, 2000)}

## 最终任务计划（经过团队讨论确认）
${finalPlan}

## 验收标准
${checklist || '（未设置验收标准）'}${workspaceHint}

## 你的任务
你是 ${worker.name}，请根据上面的最终任务计划执行属于你的任务。

在计划中找到分配给你的具体任务。根据任务要求，使用工具完成工作。

**⚠️ 关于文件操作——必须遵守的硬性规则：**
- 如果任务要求创建文件（如 HTML、CSS、JS、JSON、配置文件等），**你必须调用 write_file 工具写入文件**
- **绝对禁止在对话中直接输出代码块**（如 \`\`\`html...\`\`\` 或 \`\`\`css...\`\`\`），代码必须写入文件
- 如果检测到对话中包含代码（如 \`\`\`...\`\`\` 标记），请立即将其写入文件，然后告知文件已创建
- 每个需要创建的文件都要调用一次 write_file 工具
- **调用 write_file 时必须同时提供 path 和 content 两个参数，缺一不可**
- path 必须是相对于你的工作目录的相对路径（如 "test.html"），不能是绝对路径
- **如果 path 中的目录不存在，write_file 会自动创建，无需先用 list_files 检查或手动创建目录**
- **你的任务通常需要生成文件（如代码、文档、配置），请直接调用 write_file，不要只是口头描述**
- 如果不确定文件放在哪里，可以参考任务计划中的建议路径，或使用 'src/'、'docs/'、'config/' 等常见目录

**Skill 选择说明：**
- 总监可能在计划中建议了某些 Skill 给你使用
- 你可以根据实际情况选择最适合的 Skill（不一定非要按总监的建议）
- 如果你选择的 Skill 不存在于可用 Skills 列表中，则回退到总监的建议
- 参考案例可以作为实现思路的参考

重要要求：
- 代码必须是完整的、可运行的
- 如果计划中没有明确分配给你的任务，或者任务不清楚，请说明
- 如果执行任务时遇到问题，请描述具体问题

请开始执行你的任务。`
  }

  // ===== 检查点保存/恢复 =====

  private async saveCheckpoint(
    iteration: number,
    failCount: number,
    previousPlan: string | null,
    lastPhase: 'director' | 'worker' | 'reviewer' | 'merge' | null,
    workerOutputs?: { workerId: string; workerName: string; output: string }[],
    reviewResults?: { workerId: string; workerName: string; reviewText: string; passed: boolean }[]
  ): Promise<void> {
    const state = useStore.getState()
    if (!state.currentProject) return

    const checkpoint = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      currentRound: iteration,
      previousPlan,
      designConversation: state.designConversation,
      acceptanceCriteria: state.acceptanceCriteria,
      failCount,
      maxRounds: 50,
      // P2-1: 保存检查点前将 imageData 替换为占位符，避免 JSON 文件过大
      messages: state.messages.slice(-100).map(msg => ({
        ...msg,
        imageData: msg.imageData ? `[IMAGE: 截图数据已省略，原大小 ${msg.imageData.length} bytes]` : undefined
      })),
      isRunning: state.isRunning,
      lastPhase,
      workerOutputs,
      reviewResults
    }

    try {
      await window.electronAPI.checkpointSave(state.currentProject.path, checkpoint)
      console.log(`[Checkpoint] 已保存: ${lastPhase} 阶段, 迭代 ${iteration}`)
    } catch (err) {
      console.error('[Checkpoint] 保存失败:', err)
    }
  }

  private async checkAndRestoreCheckpoint(directorId: string): Promise<{ restored: boolean; startFromPhase: 'director' | 'worker' | 'reviewer' | 'merge' | null; checkpoint: Checkpoint | null }> {
    const state = useStore.getState()
    if (!state.currentProject) return { restored: false, startFromPhase: null, checkpoint: null }

    const checkpoint = await window.electronAPI.checkpointLoad(state.currentProject.path)
    if (!checkpoint) return { restored: false, startFromPhase: null, checkpoint: null }

    // 版本检查
    if (checkpoint.version !== '1.0') {
      console.warn('[Checkpoint] 版本不匹配，忽略旧检查点')
      await window.electronAPI.checkpointDelete(state.currentProject.path)
      return { restored: false, startFromPhase: null, checkpoint: null }
    }

    // 检查是否已完成（Reviewer 验收是最后阶段，若 lastPhase 为 reviewer 说明所有阶段均已执行完毕）
    if (checkpoint.lastPhase === 'reviewer') {
      // 上一轮已完成且没有失败，删除检查点
      await window.electronAPI.checkpointDelete(state.currentProject.path)
      return { restored: false, startFromPhase: null, checkpoint: null }
    }

    // 弹窗确认
    const stateText = checkpoint.lastPhase
      ? `上次执行到 ${checkpoint.lastPhase} 阶段，迭代 ${checkpoint.currentRound}`
      : '上次有未完成的执行'
    
    const shouldRestore = await this.waitForUserApproval(
      '检查点恢复',
      `${stateText}。\n保存时间：${new Date(checkpoint.timestamp).toLocaleString()}`,
      '是否从检查点恢复？',
      directorId
    )

    if (!shouldRestore) {
      await window.electronAPI.checkpointDelete(state.currentProject.path)
      return { restored: false, startFromPhase: null, checkpoint: null }
    }

    // 恢复状态
    state.setDesignConversation(checkpoint.designConversation)
    state.setAcceptanceCriteria(checkpoint.acceptanceCriteria)
    state.setMessages(checkpoint.messages)
    useStore.setState({ iteration: checkpoint.currentRound, failCount: checkpoint.failCount })
    this.previousPlan = checkpoint.previousPlan || ''

    console.log(`[Checkpoint] 已恢复: ${checkpoint.lastPhase} 阶段, 迭代 ${checkpoint.currentRound}`)
    return { restored: true, startFromPhase: checkpoint.lastPhase, checkpoint }
  }

  private async clearCheckpoint(): Promise<void> {
    const state = useStore.getState()
    if (state.currentProject) {
      await window.electronAPI.checkpointDelete(state.currentProject.path)
      console.log('[Checkpoint] 已清理')
    }
  }

  private buildReviewerPrompt(
    reviewer: AgentConfig,
    workOutput: string,
    criteria: AcceptanceCriterion[],
    workerName: string,
    finalPlan: string
  ): string {
    const checklist = criteria.map(c => `- ${c.description}`).join('\n')

    return `${reviewer.systemPrompt}

${this.getSkillsAndCasesInjection()}

## 最终任务计划（参考：检查工作员是否完成了分配的任务）
${finalPlan}

## 工作员产出
工作员: ${workerName}

${workOutput}

## 验收标准（逐项检查）
${checklist || '（未设置验收标准，请根据通用质量标准检查）'}

## 你的任务

请对照最终任务计划，检查 ${workerName} 是否完成了分配的任务：

1. **任务完成情况**
   - ${workerName} 的任务是什么？
   - 是否完成了所有分配的任务？
   - 输出的文件是否完整？

2. **代码质量检查**
   - 代码是否能运行？
   - 是否有语法错误？
   - 代码结构是否清晰？

3. **功能完整性检查**
   - 是否实现了所有要求的功能？
   - 功能是否与设计对话中的需求一致？
   - 是否有遗漏？

4. **冲突检查**
   - 与其他工作员的产出是否有冲突？
   - 接口是否一致？
   - 命名是否规范？

5. **文件存在检查（关键）**
   - 工作员声称创建了哪些文件？
   - 这些文件是否真的存在于项目目录中？
   - 如果文件不存在，必须明确指出「验收不通过」，并说明缺少哪些文件
   - 请使用 list_files 工具检查项目目录确认文件真实存在

6. **最终结论**
   - 如果全部通过且所有文件真实存在，请明确说「验收通过」
   - 如果有问题或文件缺失，请明确说「验收不通过」，并列出具体问题

请给出详细的验收报告。`
  }

  private buildUpgradePrompt(
    director: AgentConfig,
    failCount: number,
    workerOutputs: { worker: AgentConfig; output: string }[],
    teamDiscussion: string
  ): string {
    const outputs = workerOutputs.map(({ worker, output }) =>
      `## ${worker.name} 的产出\n${output.slice(0, 1000)}...`
    ).join('\n\n')

    return `${director.systemPrompt}

## 升级通知
工作员已连续失败 ${failCount} 次。团队讨论记录如下。

## 团队讨论记录
${this.truncateText(teamDiscussion, 1500)}

## 工作员产出（部分）
${outputs}

## 你的任务

请重新评估整个计划，并生成新的任务分配方案：

1. **分析失败原因**
   - 为什么工作员无法完成任务？
   - 是任务太难？还是任务不明确？
   - 是技术方案有问题？还是工具使用有问题？

2. **调整方案**
   - 是否需要拆分任务为更小的子任务？
   - 是否需要调整技术方案？
   - 是否需要提供更多示例或模板？
   - 是否需要重新分配任务？
   - 是否需要降低验收标准？

3. **输出新的任务计划**
   - 按照任务分配表格式输出
   - 每个任务必须明确、可执行
   - 必须指定输出文件

请输出升级方案。`
  }

  // ===== 数据库注入 =====

  private getAvailableSkills(): string {
    const { skills, currentProject } = useStore.getState()
    const availableSkills = currentProject
      ? skills.filter(s =>
          s.scope === 'global' ||
          (s.scope === 'project' && s.projectIds.includes(currentProject.id))
        )
      : skills.filter(s => s.scope === 'global')

    if (availableSkills.length === 0) return '（暂无可用的 Skills）'

    return availableSkills.map(s =>
      `## ${s.name}\n${s.description}\n\n${s.content.slice(0, 500)}${s.content.length > 500 ? '...' : ''}`
    ).join('\n\n---\n\n')
  }

  private getAvailableCases(): string {
    const { referenceCases, skills, currentProject } = useStore.getState()
    const availableCases = currentProject
      ? referenceCases.filter(c =>
          c.scope === 'global' ||
          (c.scope === 'project' && c.projectIds.includes(currentProject.id))
        )
      : referenceCases.filter(c => c.scope === 'global')

    if (availableCases.length === 0) return '（暂无可用的参考案例）'

    return availableCases.map(c => {
      const parentSkill = skills.find(s => s.id === c.skillId)
      const skillLabel = parentSkill ? `（来自 Skill: ${parentSkill.name}）` : ''
      if (c.type === 'directory') {
        return `## 📁 ${c.name}${skillLabel}
类型：文件夹
${c.summary}
包含文件：${c.fileEntries?.slice(0, 30).join(', ') || '（空文件夹）'}${c.fileEntries && c.fileEntries.length > 30 ? '...' : ''}`
      }
      return `## ${c.name}${skillLabel}
${c.summary}`
    }).join('\n\n---\n\n')
  }

  private getSkillsAndCasesInjection(): string {
    const skillsText = this.getAvailableSkills()
    const casesText = this.getAvailableCases()

    return `## 可用 Skills（技术能力库）
${skillsText}

## 可用参考案例（相关文件摘要）
${casesText}

## 使用说明
- Director 可以在制定计划时建议使用的 Skill
- Worker 在执行任务时，可以根据实际情况选择使用哪个 Skill
- 如果 Worker 的选择和 Director 的建议冲突，以 Worker 的选择为准；但如果 Worker 选择的 Skill 不存在，则回退到 Director 的建议
- 参考案例提供了类似项目的实现思路，可以作为参考`
  }

  // ===== 工具方法 =====

  private checkReviewPassed(reviewText: string): boolean {
    // P1-6: 优先解析明确的验收标记（VERDICT: PASS/FAIL）
    const verdictMatch = reviewText.match(/VERDICT:\s*(PASS|FAIL)/i)
    if (verdictMatch) {
      const verdict = verdictMatch[1].toUpperCase()
      this.addLog('info', `验收结论（显式标记）: ${verdict}`)
      return verdict === 'PASS'
    }

    const passKeywords = ['验收通过', '通过', '合格', '验收成功', 'approved', 'pass', '合格']
    const failKeywords = ['不通过', '不合格', '失败', 'rejected', 'fail']

    const lowerText = reviewText.toLowerCase()
    
    const hasPass = passKeywords.some(k => {
      const lowerK = k.toLowerCase()
      // 英文关键词用单词边界匹配
      if (/^[a-z]+$/.test(lowerK)) {
        return new RegExp(`\\b${lowerK}\\b`, 'i').test(lowerText)
      }
      // 中文 "通过" 需要避免被 "不通过" 误触发：检查 "不通过" 是否同时存在
      if (lowerK === '通过') {
        // 统计 "通过" 出现次数 和 "不通过" 出现次数
        const passCount = (lowerText.match(/通过/g) || []).length
        const noPassCount = (lowerText.match(/不通过/g) || []).length
        // 如果只有 "不通过" 出现，则不匹配
        return passCount > noPassCount
      }
      return lowerText.includes(lowerK)
    })
    
    const hasFail = failKeywords.some(k => {
      const lowerK = k.toLowerCase()
      if (/^[a-z]+$/.test(lowerK)) {
        return new RegExp(`\\b${lowerK}\\b`, 'i').test(lowerText)
      }
      return lowerText.includes(lowerK)
    })

    // 如果完全没提到通过/不通过，默认视为不通过（保守策略）
    if (!hasPass && !hasFail) {
      this.addLog('warning', '验收结果未明确，默认视为不通过')
      return false
    }

    return hasPass && !hasFail
  }

  private checkConsensus(discussionText: string): boolean {
    const agreeKeywords = ['同意', '可以执行', '没问题', '同意执行', '赞同', 'approve', 'agree', 'looks good', 'ok']
    const disagreeKeywords = ['不同意', '反对', '风险太大', '无法完成', '不可行', '严重', '致命缺陷', 'disagree', 'cannot', 'impossible', 'too risky', 'fatal']

    const lowerText = discussionText.toLowerCase()
    const hasAgree = agreeKeywords.some(k => lowerText.includes(k.toLowerCase()))
    const hasDisagree = disagreeKeywords.some(k => lowerText.includes(k.toLowerCase()))

    // 如果完全没有同意的迹象，或者有明确反对意见，认为未达成共识
    if (!hasAgree) return false
    if (hasDisagree) return false
    return true
  }

  /**
   * P1-1/P1-2: 内容摘要化辅助方法
   * 将长文本截断到指定长度，保留语义完整性（尽量在句子边界截断）
   */
  private summarizeContent(content: string, maxLength: number = 200): string {
    if (!content || content.length <= maxLength) return content
    // 尝试在句子边界截断（句号、问号、感叹号、换行）
    const truncateAt = content.slice(0, maxLength + 50)
    const sentenceEnd = Math.max(
      truncateAt.lastIndexOf('。'),
      truncateAt.lastIndexOf('？'),
      truncateAt.lastIndexOf('！'),
      truncateAt.lastIndexOf('.'),
      truncateAt.lastIndexOf('?'),
      truncateAt.lastIndexOf('!'),
      truncateAt.lastIndexOf('\n')
    )
    const cutPoint = sentenceEnd > maxLength * 0.5 ? sentenceEnd + 1 : maxLength
    return content.slice(0, cutPoint) + '\n\n...（内容过长，点击展开查看完整内容）'
  }

  /**
   * P2-4: 按自然段落截断文本，用于 Prompt 中避免切断标记
   */
  private truncateText(text: string, maxLength: number): string {
    if (!text || text.length <= maxLength) return text
    // 截断到最近的段落边界（换行），避免切断标记
    const truncateAt = text.lastIndexOf('\n', maxLength)
    const cutPoint = truncateAt > maxLength * 0.5 ? truncateAt : maxLength
    return text.slice(0, cutPoint) + '\n\n...（已截断，原内容较长）'
  }

  private async waitForUserApproval(
    title: string,
    content: string,
    question: string,
    directorId: string
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const state = useStore.getState()
      // P1-1: 内容摘要化，避免弹窗塞入数千字文本
      const summary = this.summarizeContent(content, 200)
      state.setPendingApproval({
        id: `approval-${Date.now()}`,
        title,
        content: summary,
        fullContent: content,
        question,
        type: 'approval',
        resolve: (value: boolean | string) => {
          // 正常完成时移除 abort 监听器，避免累积
          if (abortHandler) {
            this.abortController?.signal.removeEventListener('abort', abortHandler)
          }
          resolve(value as boolean)
        }
      })
      // 自动打开右侧面板并选中总监，确保用户能看到审批面板
      state.setSelectedAgent(directorId)
      state.setRightPanelOpen(true)

      // 如果用户点击停止，自动拒绝当前审批
      const abortHandler = () => {
        resolve(false)
        state.setPendingApproval(null)
      }
      if (this.abortController) {
        this.abortController.signal.addEventListener('abort', abortHandler, { once: true })
      }
    })
  }

  private async waitForUserClarification(
    title: string,
    content: string,
    question: string,
    directorId: string
  ): Promise<string> {
    return new Promise((resolve) => {
      const state = useStore.getState()
      // P1-2: 内容摘要化，避免弹窗塞入完整计划文本
      const summary = this.summarizeContent(content, 200)
      state.setPendingApproval({
        id: `clarify-${Date.now()}`,
        title,
        content: summary,
        fullContent: content,
        question,
        type: 'clarification',
        resolve: (value: boolean | string) => {
          // 正常完成时移除 abort 监听器，避免累积
          if (abortHandler) {
            this.abortController?.signal.removeEventListener('abort', abortHandler)
          }
          resolve(typeof value === 'string' ? value : '')
        }
      })
      // 自动打开右侧面板并选中总监，确保用户能看到澄清面板
      state.setSelectedAgent(directorId)
      state.setRightPanelOpen(true)

      // 如果用户点击停止，自动取消当前澄清
      const abortHandler = () => {
        resolve('')
        state.setPendingApproval(null)
      }
      if (this.abortController) {
        this.abortController.signal.addEventListener('abort', abortHandler, { once: true })
      }
    })
  }

  private addLog(type: ExecutionLog['type'], message: string) {
    useStore.getState().addLog({
      id: `log-${Date.now()}`,
      agentId: 'orchestrator',
      type,
      message,
      timestamp: new Date().toISOString()
    })
  }

  // ===== 事件注册 =====

  private registerEventListeners() {
    const engines = [this.directorEngine, ...this.workerEngines.values(), this.reviewerEngine].filter(Boolean) as AgentEngine[]

    for (const engine of engines) {
      this.eventUnsubscribers.push(
        engine.events.on('message_delta', (event) => {
          useStore.getState().appendToMessage(event.agentId, event.content)
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('thinking_delta', (event) => {
          console.log(`[Thinking ${event.agentId}]`, event.content)
          // 思考内容不混入正文，而是创建独立的 thinking 消息（可展开）
          useStore.getState().appendThinking(event.agentId, event.content)
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('tool_call_start', (event) => {
          this.addLog('info', `[Tool] ${event.toolName} 开始执行`)
          useStore.getState().addToolCallMessage(event.agentId, event.toolId, event.toolName)
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('tool_input_delta', (event) => {
          useStore.getState().appendToolCallInput(event.toolId, event.content)
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('tool_call_complete', (event) => {
          if (event.error) {
            this.addLog('error', `[Tool] ${event.toolId} 失败: ${event.error}`)
          } else {
            this.addLog('success', `[Tool] ${event.toolId} 执行完成`)
          }
          useStore.getState().completeToolCall(event.toolId, event.result, event.error)
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('approval_request', (event: any) => {
          this.addLog('info', `[审批] ${event.agentId} 请求执行 ${event.toolName}`)
          // 将 resolve 回调存入 Store 的 pendingPermission，让 UI 可以直接调用
          useStore.getState().setPermissionModal(true, {
            type: event.toolName,
            description: event.description || `AI 请求执行 ${event.toolName}`,
            operation: `${event.agentId} 请求执行 ${event.toolName}`,
            resolve: event.resolve
          })
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('status', (event) => {
          this.addLog('info', event.message)
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('error', (event) => {
          console.error(`[Agent ${event.agentId}] API 错误:`, event.error)
          this.addLog('error', event.error || '未知错误')
          // 在聊天面板添加明显的错误消息，确保用户能看到
          useStore.getState().addMessage({
            id: `error-${Date.now()}-${crypto.randomUUID().slice(0, 5)}-${event.agentId}`,
            agentId: event.agentId,
            role: 'assistant',
            content: `【错误】API 调用失败: ${event.error || '未知错误'}`,
            timestamp: new Date().toISOString()
          })
        })
      )

      this.eventUnsubscribers.push(
        engine.events.on('context_compacted', (event) => {
          this.addLog('info', `上下文压缩: ${event.before} -> ${event.after} 条消息`)
        })
      )
    }
  }

  private cleanup() {
    this.directorEngine?.cancel()
    this.workerEngines.forEach(e => e.cancel())
    this.reviewerEngine?.cancel()

    for (const unsub of this.eventUnsubscribers) {
      unsub()
    }
    this.eventUnsubscribers = []

    this.directorEngine = null
    this.workerEngines.clear()
    this.reviewerEngine = null
    this.abortController = null
    // 如果当前是暂停状态，保留 previousPlan 以便恢复
    const isPaused = useStore.getState().isPaused
    if (!isPaused) {
      this.previousPlan = ''
    }
  }
}

export const loopOrchestrator = new LoopOrchestrator()

export class LoopEngine {
  async start() {
    return loopOrchestrator.start()
  }

  stop() {
    loopOrchestrator.stop()
  }

  pause() {
    loopOrchestrator.pause()
  }

  resume() {
    loopOrchestrator.resume()
  }
}

export const loopEngine = new LoopEngine()
