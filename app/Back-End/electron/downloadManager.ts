// Queued download manager handling concurrency, retries, pause/resume, post-processing, and atomic file promotion.
import { BrowserWindow } from 'electron'
import log from 'electron-log'
import { existsSync, promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  type DownloadTask,
  type TaskRuntime,
  type AttemptRuntime,
  type EngineResult,
  type StartInput,
  type EngineContext,
  type DownloadEngine,
  type AudioFormat,
  type TargetFormat,
  AUDIO_FORMATS,
} from './types'
import { updateTaskProgress } from '../../Shared/progressModel'
import { isYtdlpPlatformUrl } from '../../Shared/platforms'
import { trimBounds } from './services/mediaService'
import { finalizeDownload } from './download/finalizer'
import { DownloadTaskStore } from './download/taskStore'
import { removeTaskTempFragments } from './download/tempCleanup'
import {
  sanitizeFilename,
  ensureDirectoryExists,
  nowMs,
  isHttpUrl,
  isM3u8Url,
  withExtension,
  fitFilename,
  getDefaultFilename,
  sendUpdate,
  throttledSendUpdate,
  killProcessTree,
  clearPendingTrailing,
  sendNotification,
} from './utils'
import { type IEngine } from './engines/IEngine'
import { DirectEngine } from './engines/DirectEngine'
import { YoutubeEngine } from './engines/YoutubeEngine'
import { FfmpegEngine } from './engines/FfmpegEngine'

type EngineEntry = {
  create: () => IEngine
  start: (engine: IEngine, task: DownloadTask, context: EngineContext) => Promise<EngineResult>
}

const engines = new Map<DownloadEngine, EngineEntry>([
  ['direct', { create: () => new DirectEngine(), start: (e, t, c) => e.download(t, c) }],
  ['ytdlp', { create: () => new YoutubeEngine(), start: (e, t, c) => e.download(t, c) }],
  ['ffmpeg', { create: () => new FfmpegEngine(), start: (e, t, c) => e.download(t, c) }],
])

const filenameTransforms: Partial<Record<DownloadEngine, (filename: string) => string>> = {
  ytdlp: name => name.replace(/\s+/g, '_'),
}

export class DownloadManager {
  private tasks = new Map<string, DownloadTask>()
  private runtime = new Map<string, TaskRuntime>()
  private attempts = new Map<string, AttemptRuntime>()
  private engines = new Map<string, IEngine>()
  private win: BrowserWindow | null = null
  private maxConcurrent = 3
  private active = new Set<string>()
  private pausingAll = 0

  private retryTimers = new Map<string, ReturnType<typeof setTimeout>>()
  private countedStats = new Set<string>()
  private readonly store = new DownloadTaskStore(id => this.tasks.get(id))

  constructor() {
    this.loadState()
    this.maxConcurrent = this.store.loadMaxConcurrent(3)
  }

  setMaxConcurrent(value: number): void {
    if (![3, 5, 10].includes(value)) return
    this.maxConcurrent = value
    this.store.saveMaxConcurrent(value)
    this.schedule()
  }

  getMaxConcurrent(): number {
    return this.maxConcurrent
  }

  private loadState(): void {
    const { tasks, completedIds } = this.store.loadAll()
    for (const id of completedIds) this.countedStats.add(id)
    for (const task of tasks) {
      this.tasks.set(task.id, task)
      this.runtime.set(task.id, this.freshRuntime())
    }
  }

  private saveStateImmediate(taskId?: string): void {
    if (taskId) {
      const task = this.tasks.get(taskId)
      if (task) this.store.saveTask(task)
    } else {
      this.store.saveTasks(Array.from(this.tasks.values()))
    }
  }

  flushPendingSave(): void {
    for (const timer of this.retryTimers.values()) clearTimeout(timer)
    this.retryTimers.clear()
    this.store.flushAll(this.tasks.values())
  }

  private freshRuntime(): TaskRuntime {
    return {
      abortController: null,
      child: null,
      lastSpeedSampleAtMs: null,
      lastSpeedSampleBytes: null,
      lastIpcAtMs: 0,
      retries: 0,
    }
  }

  getActiveCount(): number {
    return this.active.size
  }
  attachWindow(win: BrowserWindow): void {
    this.win = win
  }

  list(): DownloadTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => b.createdAtMs - a.createdAtMs)
  }

  get(id: string): DownloadTask | null {
    return this.tasks.get(id) ?? null
  }

  private resolveTargetDirectory(directory: string, subfolderName?: string): string {
    const rawSubfolder = (subfolderName ?? '').trim()
    const safeSubfolder = rawSubfolder.replace(/[/\\:*?"<>|]/g, '').trim()
    if (!safeSubfolder || safeSubfolder === '.' || safeSubfolder === '..') {
      return directory
    }
    const base = path.resolve(directory)
    const target = path.resolve(base, safeSubfolder)
    const rel = path.relative(base, target)
    if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      throw new Error('Invalid subfolder name')
    }
    return target
  }

  private async buildQueuedTask(input: StartInput): Promise<DownloadTask> {
    const finalDirectory = this.resolveTargetDirectory(input.directory, input.subfolderName)
    await ensureDirectoryExists(finalDirectory)

    const id = randomUUID()
    const targetFormat = input.targetFormat ?? 'mp4'
    const requestedEngine = input.engine ?? 'auto'
    const engine: DownloadEngine =
      requestedEngine === 'auto' ? this.detectEngine(input.url, targetFormat) : requestedEngine

    let filename = sanitizeFilename(input.filename || input.title || getDefaultFilename(input.url))
    filename = filenameTransforms[engine]?.(filename) ?? filename
    filename = withExtension(filename, targetFormat)

    const filePath = path.join(finalDirectory, filename)
    const now = nowMs()

    return {
      id,
      url: input.url,
      directory: finalDirectory,
      filename,
      filePath,
      engine,
      targetFormat,
      status: 'queued',
      totalBytes: null,
      downloadedBytes: 0,
      speedBytesPerSec: null,
      errorMessage: null,
      createdAtMs: now,
      updatedAtMs: now,
      title: input.title,
      thumbnail: input.thumbnail,
      username: input.username,
      password: input.password,
      speedLimit: input.speedLimit,
      startTime: input.startTime,
      endTime: input.endTime,
      trimMode: input.trimMode,
      ytdlpFormatId: input.ytdlpFormatId,
      authSource: input.authSource,
      fps: input.fps,
      isLive: input.isLive,
    }
  }

  async add(input: StartInput): Promise<DownloadTask> {
    trimBounds(input)
    if (!isHttpUrl(input.url)) {
      throw new Error('URL must be http or https')
    }

    const task = await this.buildQueuedTask(input)
    task.filePath = this.reserveOutputPath(task.directory, task.filename)
    task.filename = path.basename(task.filePath)
    this.tasks.set(task.id, task)
    this.runtime.set(task.id, this.freshRuntime())
    this.saveStateImmediate(task.id)
    log.info(
      `[DM] Task added: ${task.id} engine=${task.engine} format=${task.targetFormat} url=${input.url.slice(0, 60)}`,
    )
    sendUpdate(this.win, task)
    this.schedule()
    return task
  }

  async addBatch(inputs: StartInput[]): Promise<DownloadTask[]> {
    for (const input of inputs) trimBounds(input)
    const created: DownloadTask[] = []
    for (const input of inputs) {
      if (!isHttpUrl(input.url)) continue

      const task = await this.buildQueuedTask(input)
      created.push(task)
    }

    if (created.length > 0) {
      // Re-reserve synchronously at commit time: other add calls may have finished while
      // directories were being prepared, and items in this batch may share a filename.
      for (const task of created) {
        task.filePath = this.reserveOutputPath(task.directory, task.filename)
        task.filename = path.basename(task.filePath)
        this.tasks.set(task.id, task)
        this.runtime.set(task.id, this.freshRuntime())
        log.info(
          `[DM] Batch task added: ${task.id} engine=${task.engine} url=${task.url.slice(0, 60)}`,
        )
      }
      this.store.saveTasks(created)
      for (const task of created) sendUpdate(this.win, task)
      this.schedule()
    }
    return created
  }

  async pause(id: string): Promise<DownloadTask> {
    const task = this.mustGet(id)
    this.clearRetryTimer(id)
    if (
      task.status === 'completed' ||
      task.status === 'canceled' ||
      task.status === 'error' ||
      task.status === 'paused'
    )
      return task
    const attempt = this.attempts.get(id)
    task.status = attempt ? 'pausing' : 'paused'
    task.speedBytesPerSec = null
    task.updatedAtMs = nowMs()
    clearPendingTrailing(id)
    if (attempt) {
      attempt.stopReason ??= 'paused'
      attempt.abortController?.abort()
      this.engines.get(id)?.pause()
      this.saveStateImmediate(id)
      sendUpdate(this.win, task)
      await killProcessTree(attempt.child)
      await attempt.done
    }
    if (this.tasks.get(id) !== task) return task
    if (task.status === 'pausing') task.status = 'paused'
    this.saveStateImmediate(id)
    sendUpdate(this.win, task)
    this.schedule()
    return task
  }

  async resume(id: string): Promise<DownloadTask> {
    const task = this.mustGet(id)
    const attempt = this.attempts.get(id)
    if (['pausing', 'paused', 'error'].includes(task.status)) await attempt?.done
    if (this.tasks.get(id) !== task || !['paused', 'error'].includes(task.status)) return task
    this.clearRetryTimer(id)
    const runtime = this.runtime.get(id)
    if (runtime) runtime.retries = 0
    task.errorMessage = null
    task.status = 'queued'
    task.phase = 'queued'
    task.updatedAtMs = nowMs()
    this.saveStateImmediate(id)
    sendUpdate(this.win, task)
    this.schedule()
    return task
  }

  async cancel(id: string): Promise<DownloadTask> {
    const task = this.mustGet(id)
    this.clearRetryTimer(id)
    task.status = 'canceled'
    task.speedBytesPerSec = null
    task.updatedAtMs = nowMs()
    clearPendingTrailing(id)
    const attempt = this.attempts.get(id)
    if (attempt) {
      attempt.stopReason = 'canceled'
      attempt.abortController?.abort()
      this.engines.get(id)?.stop()
      await killProcessTree(attempt.child)
      await attempt.done
    }
    task.resumeChunks = undefined
    task.resumeDirectory = undefined
    await this.removeTaskFragments(task).catch(e => log.warn('[DM] Temp cleanup:', e))
    if (this.tasks.get(id) !== task) return task
    this.saveStateImmediate(id)
    sendUpdate(this.win, task)
    this.schedule()
    return task
  }

  async delete(id: string, deleteFile: boolean): Promise<void> {
    const task = this.tasks.get(id)
    if (!task) return
    if (task.status !== 'completed' && task.status !== 'canceled') {
      await this.cancel(id)
    } else {
      await this.attempts.get(id)?.done
      await this.removeTaskFragments(task).catch(e => log.warn('[DM] Temp cleanup:', e))
    }
    if (this.tasks.get(id) !== task) return
    if (deleteFile) {
      for (const file of task.ownedFiles ?? []) {
        if (path.dirname(path.resolve(file)) !== path.resolve(task.directory)) continue
        await fs.unlink(file).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') log.warn('[DM] Could not delete owned file:', error)
        })
      }
    }
    this.tasks.delete(id)
    this.runtime.delete(id)
    this.countedStats.delete(id)
    clearPendingTrailing(id)
    this.store.deleteTask(id)
    this.schedule()
  }

  async clearCompleted(): Promise<void> {
    const completedIds = Array.from(this.tasks.values())
      .filter(t => t.status === 'completed' || t.status === 'canceled')
      .map(t => t.id)

    for (const id of completedIds) {
      const task = this.tasks.get(id)
      await this.attempts.get(id)?.done
      if (task) await this.removeTaskFragments(task).catch(e => log.warn('[DM] Temp cleanup:', e))
      this.tasks.delete(id)
      this.runtime.delete(id)
      this.countedStats.delete(id)
    }
    this.store.deleteTasks(completedIds)
  }

  async cleanupSettledFragments(): Promise<void> {
    for (const task of this.tasks.values()) {
      if (task.status !== 'completed' && task.status !== 'canceled') continue
      await this.removeTaskFragments(task).catch(e => log.warn('[DM] Temp cleanup:', e))
    }
  }

  async pauseAll(): Promise<void> {
    this.pausingAll++
    const activeIds = Array.from(this.tasks.values())
      .filter(
        t =>
          t.status === 'downloading' ||
          t.status === 'queued' ||
          t.status === 'merging' ||
          t.status === 'converting' ||
          t.status === 'pausing',
      )
      .map(t => t.id)

    try {
      await Promise.allSettled(activeIds.map(id => this.pause(id)))
    } finally {
      if (--this.pausingAll === 0) this.schedule()
    }
  }

  async resumeAll(): Promise<void> {
    const pausableIds = Array.from(this.tasks.values())
      .filter(t => t.status === 'paused' || t.status === 'error')
      .map(t => t.id)

    for (const id of pausableIds) {
      await this.resume(id)
    }
  }

  private detectEngine(url: string, targetFormat?: TargetFormat): DownloadEngine {
    if (isM3u8Url(url)) return 'ffmpeg'
    if (isYtdlpPlatformUrl(url)) return 'ytdlp'

    if (targetFormat && AUDIO_FORMATS.includes(targetFormat as AudioFormat)) {
      return 'ffmpeg'
    }
    return 'direct'
  }

  private mustGet(id: string): DownloadTask {
    const task = this.tasks.get(id)
    if (!task) throw new Error('Download task not found')
    return task
  }

  private reserveOutputPath(directory: string, filename: string, exceptId?: string): string {
    let candidate = path.join(directory, fitFilename(filename))
    let suffix = 1
    const reserved = (filePath: string) =>
      existsSync(filePath) ||
      Array.from(this.tasks.values()).some(t => t.id !== exceptId && t.filePath === filePath)
    while (reserved(candidate)) {
      candidate = path.join(directory, fitFilename(filename, `_${suffix++}`))
    }
    return candidate
  }

  private createContext(
    taskId: string,
    attempt: AttemptRuntime,
    draft: DownloadTask,
  ): EngineContext {
    const current = () => this.isCurrent(taskId, attempt)
    return {
      runtime: attempt,
      sendUpdate: t => {
        // Ignore late callbacks from paused, canceled, or superseded attempts.
        if (!current() || t !== draft) return
        const task = this.mustGet(taskId)
        const previousPhase = task.phase

        task.totalBytes = t.totalBytes
        task.downloadedBytes = t.downloadedBytes
        task.speedBytesPerSec = t.speedBytesPerSec
        task.downloadPercent = t.downloadPercent
        task.convertingPercent = t.convertingPercent
        task.resumeChunks = t.resumeChunks
        task.supportsRanges = t.supportsRanges
        task.etag = t.etag
        task.lastModified = t.lastModified
        task.title = t.title
        task.thumbnail = t.thumbnail
        task.ytdlpStreams = t.ytdlpStreams
        task.ytdlpExpectedBytes = t.ytdlpExpectedBytes
        task.ytdlpExpectedStreamCount = t.ytdlpExpectedStreamCount
        task.isLive = t.isLive
        if (t.status === 'merging' || t.status === 'converting') task.status = t.status
        task.phase =
          t.phase === 'trimming' || t.phase === 'validating' || t.phase === 'finalizing'
            ? t.phase
            : task.status === 'merging' || task.status === 'converting'
              ? task.status
              : 'downloading'
        task.updatedAtMs = nowMs()
        updateTaskProgress(task)
        if (task.phase !== previousPhase) {
          clearPendingTrailing(task.id)
          attempt.lastIpcAtMs = nowMs()
          sendUpdate(this.win, task)
        } else {
          throttledSendUpdate(this.win, task, attempt)
        }
        this.store.markDirty(taskId)
      },
      saveState: () => {
        if (current()) this.store.markDirty(taskId)
      },
      flushSave: () => {
        if (current()) this.saveStateImmediate(taskId)
      },
    }
  }

  private isCurrent(id: string, attempt: AttemptRuntime): boolean {
    const task = this.tasks.get(id)
    return (
      this.attempts.get(id) === attempt &&
      task?.attemptId === attempt.attemptId &&
      !attempt.stopReason &&
      !attempt.abortController?.signal.aborted &&
      task.status !== 'canceled'
    )
  }

  private assertCurrent(id: string, attempt: AttemptRuntime): void {
    if (!this.isCurrent(id, attempt)) throw new Error('Attempt stopped or superseded')
  }

  private clearRetryTimer(id: string): void {
    const timer = this.retryTimers.get(id)
    if (timer) {
      clearTimeout(timer)
      this.retryTimers.delete(id)
    }
    const runtime = this.runtime.get(id)
    if (runtime) runtime.retryAt = undefined
  }

  private scheduleRetry(id: string, delayMs: number): void {
    if (this.tasks.get(id)?.status !== 'queued') return
    this.clearRetryTimer(id)
    const runtime = this.runtime.get(id)
    if (runtime) runtime.retryAt = nowMs() + delayMs

    const timer = setTimeout(() => {
      this.retryTimers.delete(id)
      if (this.tasks.get(id)?.status !== 'queued') return
      const rt = this.runtime.get(id)
      if (rt) rt.retryAt = undefined
      this.schedule()
    }, delayMs)
    timer.unref?.()
    this.retryTimers.set(id, timer)
  }

  private schedule(): void {
    if (this.pausingAll) return
    const available = this.maxConcurrent - this.active.size
    if (available <= 0) return

    const now = nowMs()
    const candidates = Array.from(this.tasks.values())
      .filter(t => {
        if (t.status !== 'queued' || this.active.has(t.id) || this.attempts.has(t.id)) return false

        const retryAt = this.runtime.get(t.id)?.retryAt
        if (retryAt && retryAt > now) return false
        return true
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs)

    for (const task of candidates.slice(0, available)) {
      log.info(`[DM] Scheduling task ${task.id} engine=${task.engine}`)
      this.active.add(task.id)
      void this.executeEngine(task.id)
    }
  }

  private executeEngine(id: string): Promise<void> {
    const task = this.mustGet(id)
    if (task.status !== 'queued' || this.attempts.has(id)) return Promise.resolve()
    const previousRuntime = this.runtime.get(id)
    const attemptId = randomUUID()
    const attempt: AttemptRuntime = {
      ...this.freshRuntime(),
      retries: previousRuntime?.retries ?? 0,
      abortController: new AbortController(),
      attemptId,
      directory: path.join(task.directory, '.cortex_temp', task.id, attemptId),
    }
    this.runtime.set(id, attempt)
    this.attempts.set(id, attempt)
    this.active.add(id)
    task.attemptId = attemptId
    task.status = 'downloading'
    task.phase = task.startTime || task.endTime ? 'trimming' : 'preparing'
    task.overallProgress = null
    task.phaseProgress = null
    task.convertingPercent = undefined
    task.downloadPercent = undefined
    task.speedBytesPerSec = null
    clearPendingTrailing(id)
    sendUpdate(this.win, task)
    this.saveStateImmediate(id)

    attempt.done = Promise.resolve().then(() => this.runAttempt(task, attempt))
    return attempt.done
  }

  private async runAttempt(task: DownloadTask, attempt: AttemptRuntime): Promise<void> {
    const id = task.id
    // Engines mutate a scratch clone rooted in .cortex_temp/<task>/<attempt> so partial writes never touch the target folder.
    const draft: DownloadTask = structuredClone(task)
    draft.directory = attempt.directory
    draft.filePath = path.join(attempt.directory, `${id}.${task.targetFormat}`)
    draft.ytdlpStreams = undefined
    const context = this.createContext(id, attempt, draft)
    try {
      await fs.mkdir(path.dirname(attempt.directory), { recursive: true })
      this.assertCurrent(id, attempt)

      // Carry over fragments from the previous attempt directory so range/yt-dlp resumes continue cleanly.
      const prior = task.resumeDirectory
      if (
        prior &&
        path.dirname(path.resolve(prior)) === path.dirname(path.resolve(attempt.directory))
      ) {
        await fs.rename(prior, attempt.directory).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error
        })
        this.assertCurrent(id, attempt)
      }
      await fs.mkdir(attempt.directory, { recursive: true })
      this.assertCurrent(id, attempt)
      task.resumeDirectory = attempt.directory
      this.saveStateImmediate(id)
      const entry = engines.get(task.engine)
      if (!entry) throw new Error(`No engine registered for '${task.engine}'`)
      const engine = entry.create()
      this.engines.set(id, engine)
      const result = await entry.start(engine, draft, context)
      this.assertCurrent(id, attempt)
      if (result.kind === 'success') {
        await this.finalize(
          task,
          draft,
          attempt,
          context,
          result.candidate,
          Boolean(result.sectionTrimmed),
        )
      } else if (
        result.kind === 'retryable-error' &&
        attempt.retries < (task.engine === 'ytdlp' ? 5 : 3)
      ) {
        attempt.retries++
        task.status = 'queued'
        task.errorMessage = result.message
        this.scheduleRetry(id, result.delayMs)
      } else if (result.kind === 'paused' || result.kind === 'canceled') {
        task.status = result.kind
      } else {
        task.status = 'error'
        task.errorMessage = 'message' in result ? result.message : 'Engine failed'
      }
    } catch (error) {
      if (this.isCurrent(id, attempt)) {
        task.status = 'error'
        task.errorMessage = error instanceof Error ? error.message : String(error)
        log.error('[DM] Attempt failed:', error)
      }
    } finally {
      await killProcessTree(attempt.child)
      attempt.child = null
      if (task.status === 'completed' || task.status === 'canceled') {
        task.resumeDirectory = undefined
        task.resumeChunks = undefined
        await this.removeTaskFragments(task).catch(e => log.warn('[DM] Temp cleanup:', e))
      }
      if (this.attempts.get(id) === attempt) {
        if (task.status === 'error' && this.isCurrent(id, attempt))
          sendNotification('Download Failed', task.errorMessage || task.filename)
        if (attempt.stopReason === 'paused' && task.status === 'pausing') task.status = 'paused'
        if (task.status === 'paused' || task.status === 'queued' || task.status === 'error') {
          if (existsSync(attempt.directory)) task.resumeDirectory = attempt.directory
          task.resumeChunks = draft.resumeChunks
          task.etag = draft.etag
          task.lastModified = draft.lastModified
          task.supportsRanges = draft.supportsRanges
          task.downloadedBytes = draft.downloadedBytes
        }
        this.attempts.delete(id)
        this.engines.delete(id)
        this.active.delete(id)
        attempt.abortController = null
        clearPendingTrailing(id)
        task.speedBytesPerSec = null
        if (this.tasks.get(id) === task) {
          updateTaskProgress(task)
          this.saveStateImmediate(id)
          this.store.clearDirty(id)
          sendUpdate(this.win, task)
        }
      }
      this.schedule()
    }
  }

  private async finalize(
    task: DownloadTask,
    draft: DownloadTask,
    attempt: AttemptRuntime,
    ctx: EngineContext,
    source: string,
    sectionTrimmed = false,
  ): Promise<void> {
    await finalizeDownload({
      task,
      draft,
      attempt,
      ctx,
      source,
      sectionTrimmed,
      win: this.win,
      countedStats: this.countedStats,
      assertCurrent: () => this.assertCurrent(task.id, attempt),
      reserveOutputPath: (dir, name, exceptId) => this.reserveOutputPath(dir, name, exceptId),
      saveStateImmediate: id => this.saveStateImmediate(id),
    })
  }

  private async removeTaskFragments(task: DownloadTask): Promise<void> {
    await removeTaskTempFragments(task)
  }
}
