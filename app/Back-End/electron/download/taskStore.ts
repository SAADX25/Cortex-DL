// SQLite persistence repository for download tasks with startup crash recovery and coalesced write-behind batching.
import log from 'electron-log'
import { existsSync } from 'node:fs'
import { db, taskDb } from '../db'
import { type DownloadTask } from '../types'
import { updateTaskProgress } from '../../../Shared/progressModel'

const ALLOWED_CONCURRENCY = [3, 5, 10] as const
const WRITE_BEHIND_INTERVAL_MS = 1000

export class DownloadTaskStore {
  private dirtyIds = new Set<string>()
  private writeBehindTimer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly getTask: (id: string) => DownloadTask | undefined) {}

  loadMaxConcurrent(fallback = 3): number {
    try {
      const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('maxConcurrent') as
        { value: string } | undefined
      if (row) {
        const parsed = parseInt(row.value, 10)
        if ((ALLOWED_CONCURRENCY as readonly number[]).includes(parsed)) return parsed
      }
    } catch {
      return fallback
    }
    return fallback
  }

  saveMaxConcurrent(value: number): void {
    try {
      db.prepare('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT)').run()
      db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
        'maxConcurrent',
        String(value),
      )
    } catch (err) {
      log.error('[DM] Failed to persist maxConcurrent:', err)
    }
  }

  // Hydrate persisted tasks and normalize any interrupted in-flight or missing-output entries back to paused.
  loadAll(): { tasks: DownloadTask[]; completedIds: string[] } {
    const tasks: DownloadTask[] = []
    const completedIds: string[] = []
    try {
      const rows = taskDb.getAllTasks.all() as { full_payload: string }[]
      const modified: DownloadTask[] = []
      for (const row of rows) {
        try {
          const task: DownloadTask = JSON.parse(row.full_payload)
          if (!task.id || !task.url) continue
          const prevStatus = task.status
          const prevPhase = task.phase
          const prevProgress = task.overallProgress

          if (
            task.status === 'downloading' ||
            task.status === 'merging' ||
            task.status === 'converting' ||
            task.status === 'pausing' ||
            task.status === 'queued'
          ) {
            task.status = 'paused'
            task.speedBytesPerSec = null
          }
          if (
            task.status === 'completed' &&
            (!task.validatedAttemptId || !existsSync(task.filePath))
          ) {
            task.status = 'paused'
            task.speedBytesPerSec = null
          }
          if (task.status === 'completed') completedIds.push(task.id)
          updateTaskProgress(task)
          tasks.push(task)

          if (
            task.status !== prevStatus ||
            task.phase !== prevPhase ||
            task.overallProgress !== prevProgress
          ) {
            modified.push(task)
          }
        } catch (e) {
          log.error('Failed to parse task from DB row:', e)
        }
      }
      if (modified.length > 0) {
        const trans = db.transaction((list: DownloadTask[]) => {
          for (const t of list) this.upsertRow(t)
        })
        trans(modified)
      }
    } catch (err) {
      log.error('Error loading tasks from DB:', err)
    }
    return { tasks, completedIds }
  }

  saveTask(task: DownloadTask): void {
    try {
      this.upsertRow(task)
    } catch (err) {
      log.error('Failed to save tasks to SQLite:', err)
    }
  }

  saveTasks(tasks: DownloadTask[]): void {
    if (tasks.length === 0) return
    try {
      const trans = db.transaction((list: DownloadTask[]) => {
        for (const t of list) this.upsertRow(t)
      })
      trans(tasks)
    } catch (err) {
      log.error('Failed to save tasks to SQLite:', err)
    }
  }

  deleteTask(id: string): void {
    this.clearDirty(id)
    try {
      taskDb.deleteTask.run(id)
    } catch {
      log.error('DB delete failed')
    }
  }

  deleteTasks(ids: string[]): void {
    for (const id of ids) this.clearDirty(id)
    if (ids.length === 0) return
    try {
      const trans = db.transaction((batch: string[]) => {
        for (const id of batch) taskDb.deleteTask.run(id)
      })
      trans(ids)
    } catch {
      log.error('DB clearCompleted failed')
    }
  }

  // Coalesce high-frequency progress updates into 1s SQLite transactions; unref so it won't keep shutdown alive.
  markDirty(id: string): void {
    this.dirtyIds.add(id)
    if (!this.writeBehindTimer) {
      this.writeBehindTimer = setInterval(() => this.flushDirty(), WRITE_BEHIND_INTERVAL_MS)
      this.writeBehindTimer.unref?.()
    }
  }

  clearDirty(id: string): void {
    this.dirtyIds.delete(id)
    if (this.dirtyIds.size === 0 && this.writeBehindTimer) {
      clearInterval(this.writeBehindTimer)
      this.writeBehindTimer = null
    }
  }

  flushAll(tasks: Iterable<DownloadTask>): void {
    if (this.writeBehindTimer) {
      clearInterval(this.writeBehindTimer)
      this.writeBehindTimer = null
    }
    this.dirtyIds.clear()
    this.saveTasks(Array.from(tasks))
  }

  private flushDirty(): void {
    if (this.dirtyIds.size === 0) {
      if (this.writeBehindTimer) {
        clearInterval(this.writeBehindTimer)
        this.writeBehindTimer = null
      }
      return
    }

    const ids = Array.from(this.dirtyIds)
    this.dirtyIds.clear()

    try {
      const trans = db.transaction((idsToFlush: string[]) => {
        for (const id of idsToFlush) {
          const t = this.getTask(id)
          if (t) this.upsertRow(t)
        }
      })
      trans(ids)
    } catch (err) {
      log.error('[DM] Write-behind flush failed, re-queuing dirty ids:', err)
      for (const id of ids) this.dirtyIds.add(id)
    }
  }

  private upsertRow(t: DownloadTask): void {
    updateTaskProgress(t)
    taskDb.upsertTask.run({
      id: t.id,
      title: t.title || t.filename,
      url: t.url,
      status: t.status,
      progress: t.overallProgress ?? null,
      size: t.totalBytes || 0,
      thumbnail: t.thumbnail || '',
      engine: t.engine,
      full_payload: JSON.stringify(t),
    })
  }
}
