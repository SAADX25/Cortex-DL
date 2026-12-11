// Owned subprocesses and bounded pipe draining for engines that can spawn descendants.
import {
  spawn,
  type ChildProcessWithoutNullStreams,
  type SpawnOptionsWithoutStdio,
} from 'node:child_process'
import path from 'node:path'
import { app } from 'electron'
import { killProcessTree } from './utils'

export function spawnOwnedProcess(
  binary: string,
  args: string[],
  options: SpawnOptionsWithoutStdio = {},
): ChildProcessWithoutNullStreams {
  if (process.platform !== 'win32') return spawn(binary, args, { ...options, detached: true })
  if ([binary, ...args].some(value => value.includes('\0'))) {
    throw new TypeError('Process arguments must not contain null bytes')
  }
  const helper = app?.isPackaged
    ? path.join(process.resourcesPath, 'native', 'cortex-process-supervisor.exe')
    : path.join(
        app?.getAppPath?.() ?? process.env.APP_ROOT ?? process.cwd(),
        'native/process-supervisor/build/Release/cortex-process-supervisor.exe',
      )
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
