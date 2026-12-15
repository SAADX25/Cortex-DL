// Abortable child-process runner for local subtitle binaries with process-tree cleanup and redacted error tails.
import { type ChildProcessWithoutNullStreams } from 'node:child_process'
import { spawnOwnedProcess } from '../processTree'
import { killProcessTree } from '../utils'
import path from 'node:path'

export class SubtitleProcesses {
  private children = new Map<ChildProcessWithoutNullStreams, Promise<void>>()
  constructor(readonly signal: AbortSignal) {}
  spawn(
    binary: string,
    args: string[],
    onOutput?: (output: string) => void,
    libraryDirectory?: string,
  ): { child: ChildProcessWithoutNullStreams; settled: Promise<void> } {
    this.signal.throwIfAborted()
    const child = spawnOwnedProcess(binary, args, {
      windowsHide: true,
      cwd: path.dirname(binary),
      detached: process.platform !== 'win32',
      env: libraryDirectory
        ? { ...process.env, PATH: libraryDirectory + path.delimiter + (process.env.PATH ?? '') }
        : process.env,
    })
    // Close stdin immediately so binaries never hang waiting for interactive input.
    child.stdin.end()
    const abort = () => {
      void killProcessTree(child)
    }
    this.signal.addEventListener('abort', abort, { once: true })
    let tail = ''
    const output = (data: Buffer) => {
      const text = data.toString()
      tail = (tail + text).slice(-6000)
      onOutput?.(text)
    }
    child.stdout.on('data', output)
    child.stderr.on('data', output)
    const settled = new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('close', code => {
        this.children.delete(child)
        this.signal.removeEventListener('abort', abort)
        if (this.signal.aborted) reject(new DOMException('Canceled', 'AbortError'))
        else if (code !== 0)
          reject(
            new Error(
              `Local engine failed (${code}): ${tail.replace(/https?:\/\/\S+/g, '[URL]').slice(-1500)}`,
            ),
          )
        else resolve()
      })
    })

    // Prevent unhandled rejections when callers don't await settled before stop() aborts the child.
    void settled.catch(() => {})
    this.children.set(child, settled)
    return { child, settled }
  }
  async run(
    binary: string,
    args: string[],
    onOutput?: (output: string) => void,
    libraryDirectory?: string,
  ): Promise<void> {
    await this.spawn(binary, args, onOutput, libraryDirectory).settled
  }
  async stop(): Promise<void> {
    const owned = [...this.children]
    await Promise.all(owned.map(([child]) => killProcessTree(child)))
    await Promise.allSettled(owned.map(([, settled]) => settled))
  }
}
