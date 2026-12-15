// Owned subprocesses, non-blocking Windows supervisor launching, and bounded pipe draining.
import {
  spawn,
  type ChildProcess,
  type ChildProcessWithoutNullStreams,
  type SpawnOptions,
  type SpawnOptionsWithoutStdio,
} from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
import { app } from 'electron'
import { killProcessTree } from './utils'

export function getProcessSupervisorPath(): string {
  return app?.isPackaged
    ? path.join(process.resourcesPath, 'native', 'cortex-process-supervisor.exe')
    : path.join(
        app?.getAppPath?.() ?? process.env.APP_ROOT ?? process.cwd(),
        'native/process-supervisor/build/Release/cortex-process-supervisor.exe',
      )
}

let supervisorWarmPromise: Promise<void> | null = null

// Pre-warm Windows Defender's scan cache for the tiny supervisor binary on a background worker thread
// so even the very first CreateProcessW call never stalls the Electron main UI thread.
export function warmProcessSupervisor(): Promise<void> {
  if (process.platform !== 'win32') return Promise.resolve()
  if (supervisorWarmPromise) return supervisorWarmPromise
  const helper = getProcessSupervisorPath()
  if (!existsSync(helper)) return Promise.resolve()
  supervisorWarmPromise = new Promise<void>(resolve => {
    try {
      const worker = new Worker(
        `
        const { workerData, parentPort } = require('node:worker_threads');
        const { execFile } = require('node:child_process');
        execFile(workerData.helper, [], { windowsHide: true, timeout: 8000 }, () => {
          parentPort.postMessage('done');
        });
        `,
        { eval: true, workerData: { helper } },
      )
      worker.unref()
      const finish = () => {
        worker.removeAllListeners()
        resolve()
      }
      worker.once('message', finish)
      worker.once('error', finish)
      worker.once('exit', finish)
    } catch {
      resolve()
    }
  })
  return supervisorWarmPromise
}

export function spawnOwnedProcess(
  binary: string,
  args: string[],
  options?: SpawnOptionsWithoutStdio,
): ChildProcessWithoutNullStreams
export function spawnOwnedProcess(
  binary: string,
  args: string[],
  options: SpawnOptions,
): ChildProcess
export function spawnOwnedProcess(
  binary: string,
  args: string[],
  options: SpawnOptions = {},
): ChildProcess {
  if (process.platform !== 'win32') return spawn(binary, args, { ...options, detached: true })
  if ([binary, ...args].some(value => value.includes('\0'))) {
    throw new TypeError('Process arguments must not contain null bytes')
  }
  const helper = getProcessSupervisorPath()
  return spawn(helper, [binary, ...args], {
    ...options,
    windowsHide: true,
    detached: false,
  })
}

export function waitForProcessClose(
  child: ChildProcessWithoutNullStreams,
  options: { signal?: AbortSignal; timeoutMs?: number; drainMs?: number; stopMs?: number } = {},
): Promise<number> {
  return new Promise(resolve => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let deadline = Infinity
    let settled = false
    const finish = (code: number) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      child.removeListener('exit', exited)
      child.removeListener('error', failed)
      child.removeListener('close', closed)
      options.signal?.removeEventListener('abort', aborted)
      resolve(code)
    }
    const bound = (ms: number) => {
      const nextDeadline = Date.now() + ms
      if (nextDeadline >= deadline) return
      deadline = nextDeadline
      clearTimeout(timer)
      timer = setTimeout(() => {
        void killProcessTree(child)
        // A descendant with an inherited pipe must not hold the execution queue open.
        child.stdin.destroy()
        child.stdout.destroy()
        child.stderr.destroy()
        finish(1)
      }, ms)
    }
    const exited = () => bound(options.drainMs ?? 2000)
    const failed = () => bound(options.drainMs ?? 2000)
    const closed = (code: number | null) => finish(code ?? 1)
    const aborted = () => {
      void killProcessTree(child)
      bound(options.stopMs ?? 8000)
    }
    child.once('exit', exited)
    child.once('error', failed)
    child.once('close', closed)
    options.signal?.addEventListener('abort', aborted, { once: true })
    if (options.timeoutMs !== undefined) bound(options.timeoutMs)
    if (child.exitCode !== null || child.signalCode) exited()
    if (options.signal?.aborted) aborted()
  })
}
