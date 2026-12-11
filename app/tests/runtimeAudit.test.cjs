const { suite } = require('./register-ts.cjs')

suite('Owned process trees', test => {
  const assert = require('node:assert/strict')
  const path = require('node:path')
  const fs = require('node:fs/promises')
  const os = require('node:os')
  const Module = require('node:module')
  const { EventEmitter } = require('node:events')
  const { PassThrough } = require('node:stream')
  const load = Module._load
  const app = { isPackaged: false }
  Module._load = function (name, ...args) {
    if (name === 'electron-log') return { info() {}, warn() {}, error() {} }
    if (name === 'electron') return { app }
    return load.call(this, name, ...args)
  }
  const { spawnOwnedProcess, waitForProcessClose } = require('../Back-End/electron/processTree.ts')
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
  const fixture = path.join(
    process.cwd(),
    'native/process-supervisor/build/Release/process-tree-fixture.exe',
  )
  const start = wait => {
    const child = spawnOwnedProcess(fixture, [process.execPath, wait ? '1' : '0'])
    let output = '',
      errors = ''
    child.stdout.on('data', data => {
      output += data
    })
    child.stderr.on('data', data => {
      errors += data
    })
    return { child, output: () => output, errors: () => errors }
  }
  const waitForPid = async run => {
    for (let i = 0; i < 300; i++) {
      const match = /descendant:(\d+)/.exec(run.output())
      if (match) return Number(match[1])
      if (run.child.exitCode !== null)
        throw new Error(run.errors() || 'Wrapper exited before spawning')
      await sleep(20)
    }
    throw new Error('Supervisor did not start its target: ' + run.errors())
  }
  const assertGone = async pid => {
    for (let i = 0; i < 100; i++) {
      try {
        process.kill(pid, 0)
      } catch {
        return
      }
      await sleep(20)
    }
    assert.fail(`Owned descendant ${pid} survived`)
  }

  test(
    'Windows job kills inherited-pipe descendants when the wrapper exits',
    { skip: process.platform !== 'win32', timeout: 20000 },
    async () => {
      const run = start(false)
      const closed = waitForProcessClose(run.child, { timeoutMs: 15000 })
      const pid = await waitForPid(run)
      assert.equal(await closed, 17, run.errors())
      await assertGone(pid)
    },
  )

  test(
    'aborting an owned wrapper retires its descendants and settles pipe closure',
    { skip: process.platform !== 'win32', timeout: 20000 },
    async () => {
      const run = start(true),
        controller = new AbortController()
      const closed = waitForProcessClose(run.child, { signal: controller.signal, timeoutMs: 15000 })
      const pid = await waitForPid(run)
      controller.abort()
      await closed
      await assertGone(pid)
      await assertGone(run.child.pid)
    },
  )

  test(
    'owned invocation preserves literal Unicode, quotes, empty arguments and trailing slashes',
    { timeout: 20000 },
    async () => {
      const args = ['', 'العربية spaces', 'quote"and\\slash', 'end\\', '$(not-code); & literal']
      const child = spawnOwnedProcess(process.execPath, [
        '-e',
        'process.stdout.write(JSON.stringify(process.argv.slice(1)));process.exit(7)',
        ...args,
      ])
      let out = '',
        errors = ''
      child.stdout.on('data', value => {
        out += value
      })
      child.stderr.on('data', value => {
        errors += value
      })
      assert.equal(await waitForProcessClose(child, { timeoutMs: 15000 }), 7, errors)
      assert.deepEqual(JSON.parse(out), args)
    },
  )

  test(
    'abrupt supervisor termination closes the job even without taskkill /T',
    { skip: process.platform !== 'win32', timeout: 10000 },
    async () => {
      const run = start(true)
      const closed = waitForProcessClose(run.child, { timeoutMs: 8000 })
      const pid = await waitForPid(run)
      run.child.kill('SIGKILL')
      await closed
      await assertGone(pid)
    },
  )

  test(
    'packaged layout launches the copied native helper from Unicode resources paths',
    { skip: process.platform !== 'win32', timeout: 10000 },
    async () => {
      const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-native-package-'))
      const resources = path.join(root, 'Windows spaces العربية', 'resources')
      const resourceDescriptor = Object.getOwnPropertyDescriptor(process, 'resourcesPath')
      try {
        await fs.mkdir(path.join(resources, 'native'), { recursive: true })
        await fs.copyFile(
          path.join(
            process.cwd(),
            'native/process-supervisor/build/Release/cortex-process-supervisor.exe',
          ),
          path.join(resources, 'native/cortex-process-supervisor.exe'),
        )
        Object.defineProperty(process, 'resourcesPath', { value: resources, configurable: true })
        app.isPackaged = true
        const child = spawnOwnedProcess(process.execPath, [
          '-e',
          'process.stdout.write("packaged native helper")',
        ])
        let output = ''
        child.stdout.on('data', data => {
          output += data
        })
        child.stderr.resume()
        assert.equal(await waitForProcessClose(child, { timeoutMs: 8000 }), 0)
        assert.equal(output, 'packaged native helper')
      } finally {
        app.isPackaged = false
        if (resourceDescriptor) Object.defineProperty(process, 'resourcesPath', resourceDescriptor)
        else delete process.resourcesPath
        await fs.rm(root, { recursive: true, force: true })
      }
    },
  )

  test(
    'a nonexistent target returns a bounded native error without a fallback launcher',
    { skip: process.platform !== 'win32', timeout: 10000 },
    async () => {
      const child = spawnOwnedProcess(path.join(os.tmpdir(), 'cortex-missing-target.exe'), [])
      child.stdout.resume()
      let errors = ''
      child.stderr.on('data', data => {
        errors += data
      })
      assert.equal(await waitForProcessClose(child, { timeoutMs: 8000 }), 1)
      assert.match(errors, /CreateProcessW failed/)
    },
  )

  test('exited or aborted children with unclosed pipes have a bounded failure result', async () => {
    for (const aborted of [false, true]) {
      const child = Object.assign(new EventEmitter(), {
        stdin: new PassThrough(),
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        exitCode: aborted ? null : 0,
        signalCode: null,
        kill() {},
      })
      const controller = new AbortController()
      const closed = waitForProcessClose(child, {
        signal: controller.signal,
        drainMs: 10,
        stopMs: 10,
      })
      if (aborted) controller.abort()
      assert.equal(await closed, 1)
      assert.ok(child.stdout.destroyed && child.stderr.destroyed && child.stdin.destroyed)
      assert.equal(child.listenerCount('close'), 0)
      assert.equal(child.listenerCount('exit'), 0)
    }
  })
})

suite('Runtime audit queue, filename and IPC regressions', test => {
  const assert = require('node:assert/strict')
  const fs = require('node:fs/promises')
  const path = require('node:path')
  const os = require('node:os')
  const Module = require('node:module')
  const { EventEmitter } = require('node:events')
  const load = Module._load
  const callbacks = new Map(),
    rows = new Map(),
    updates = []
  let child,
    quits = 0,
    fallback = [],
    uninstallerExists = true
  const log = { info() {}, warn() {}, error() {} }
  class Store {
    loadAll() {
      return { tasks: [], completedIds: [] }
    }
    loadMaxConcurrent() {
      return 3
    }
    saveTask(task) {
      rows.set(task.id, structuredClone(task))
    }
    saveTasks(tasks) {
      for (const task of tasks) this.saveTask(task)
    }
    flushAll() {}
  }
  class Engine {
    pause() {}
    stop() {}
  }
  Module._load = function (name, parent, ...args) {
    if (name === 'electron-log') return log
    if (name === 'electron')
      return {
        Notification: { isSupported: () => false },
        app: {
          getPath: () => path.join(os.tmpdir(), 'Cortex.exe'),
          quit: () => {
            quits++
          },
        },
        ipcMain: { handle: (channel, fn) => callbacks.set(channel, fn), on() {} },
        shell: {
          openExternal: async url => {
            fallback.push(url)
          },
        },
      }
    if (parent?.filename.endsWith('ipc' + path.sep + 'handlers.ts')) {
      const stubs = {
        'node:fs': { existsSync: () => uninstallerExists },
        'node:child_process': { spawn: () => child },
        '../engines/ytdlpService': {},
        '../services/cookieVaultService': {},
        '../db': {},
        '../subtitles/downloadMergeIpc': { registerDownloadSubtitleIpc() {} },
        './mediaLibraryIpc': { registerMediaLibraryIpc() {} },
        './analysisHandlers': { registerAnalysisIpcHandlers() {} },
        './mediaHandlers': { registerMediaIpcHandlers() {} },
        './healthCheck': {},
      }
      if (name in stubs) return stubs[name]
    }
    if (parent?.filename.endsWith('downloadManager.ts')) {
      const stubs = {
        './download/taskStore': { DownloadTaskStore: Store },
        './download/finalizer': {},
        './download/tempCleanup': {},
        './services/mediaService': { trimBounds: () => ({ start: 0 }) },
        '../../Shared/platforms': { isYtdlpPlatformUrl: () => false },
        './engines/DirectEngine': { DirectEngine: Engine },
        './engines/YoutubeEngine': { YoutubeEngine: Engine },
        './engines/FfmpegEngine': { FfmpegEngine: Engine },
      }
      if (name === './utils')
        return { ...utils, sendUpdate: (_win, task) => updates.push({ ...task }) }
      if (name in stubs) return stubs[name]
    }
    return load.call(this, name, parent, ...args)
  }
  const utils = require('../Back-End/electron/utils.ts')
  const { DownloadManager } = require('../Back-End/electron/downloadManager.ts')
  const { registerIpcHandlers } = require('../Back-End/electron/ipc/handlers.ts')
  registerIpcHandlers({})
  const sandbox = async work => {
    rows.clear()
    updates.length = 0
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cortex-runtime-audit-'))
    try {
      await work(dir)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  }
  const input = dir => ({
    url: 'https://fixture.invalid/video',
    directory: dir,
    filename: 'clip.mp4',
    targetFormat: 'mp4',
  })

  test('arrivals during overlapping pause-all calls start once the final gate releases', () =>
    sandbox(async dir => {
      const manager = new DownloadManager(),
        started = []
      manager.runAttempt = async task => {
        started.push(task.id)
      }
      const task = { id: 'active', status: 'downloading' }
      manager.tasks.set(task.id, task)
      manager.active.add(task.id)
      let finish
      manager.attempts.set(task.id, {
        child: null,
        abortController: new AbortController(),
        done: new Promise(resolve => {
          finish = resolve
        }),
      })
      const first = manager.pauseAll(),
        second = manager.pauseAll()
      const added = await manager.add(input(dir))
      assert.equal(added.status, 'queued')
      assert.deepEqual(started, [])
      manager.attempts.delete(task.id)
      manager.active.delete(task.id)
      finish()
      await Promise.all([first, second])
      await Promise.resolve()
      assert.equal(task.status, 'paused')
      assert.deepEqual(started, [added.id])
    }))

  test('a later preparation failure leaves no batch tasks, runtime, persistence or broadcasts', () =>
    sandbox(async dir => {
      const manager = new DownloadManager()
      let schedules = 0
      manager.schedule = () => {
        schedules++
      }
      const blocked = path.join(dir, 'not-a-directory')
      await fs.writeFile(blocked, 'fixture')
      await assert.rejects(manager.addBatch([input(dir), input(blocked)]))
      assert.equal(manager.tasks.size, 0)
      assert.equal(manager.runtime.size, 0)
      assert.equal(rows.size, 0)
      assert.equal(updates.length, 0)
      assert.equal(schedules, 0)
    }))

  test('concurrent add and batch commit reserve distinct final names before scheduling', () =>
    sandbox(async dir => {
      const manager = new DownloadManager()
      manager.schedule = () => {}
      const [single, batch] = await Promise.all([
        manager.add(input(dir)),
        manager.addBatch([input(dir), input(dir)]),
      ])
      assert.equal(new Set([single, ...batch].map(task => task.filePath)).size, 3)
      assert.equal(rows.size, 3)
    }))

  test('long titles retain extensions and collision suffixes within the Windows component limit', () =>
    sandbox(async dir => {
      const manager = new DownloadManager()
      manager.schedule = () => {}
      const title = '😀'.repeat(140)
      const first = await manager.add({ ...input(dir), filename: undefined, title })
      await fs.writeFile(first.filePath, 'unrelated')
      const second = await manager.add({ ...input(dir), filename: undefined, title })
      assert.notEqual(first.filename, second.filename)
      for (const task of [first, second]) {
        assert.ok(task.filename.length <= 255)
        assert.equal(path.extname(task.filename), '.mp4')
        assert.doesNotMatch(path.parse(task.filename).name, /[\uD800-\uDBFF]$/)
      }
      assert.match(second.filename, /_1\.mp4$/)
      await fs.writeFile(second.filePath, 'valid filename')
      for (const name of ['CON', 'NUL', 'COM1', 'LPT2'])
        assert.match(utils.withExtension(name, 'mp4'), /^_/)
      assert.ok(utils.withExtension('a'.repeat(255), 'mp4').length <= 255)
      assert.equal(await fs.readFile(first.filePath, 'utf8'), 'unrelated')
    }))

  test('uninstall waits for spawn and falls back without quitting on asynchronous errors', async () => {
    child = new EventEmitter()
    child.unref = () => {}
    quits = 0
    fallback = []
    uninstallerExists = true
    const run = callbacks.get('cortexdl:uninstall-app')()
    assert.equal(quits, 0)
    child.emit('error', Object.assign(new Error('spawn EACCES'), { code: 'EACCES' }))
    await run
    assert.equal(quits, 0)
    assert.deepEqual(fallback, ['ms-settings:appsfeatures'])

    child = new EventEmitter()
    let unrefs = 0
    child.unref = () => {
      unrefs++
    }
    const success = callbacks.get('cortexdl:uninstall-app')()
    assert.equal(quits, 0)
    child.emit('spawn')
    await success
    assert.equal(unrefs, 1)
    assert.equal(quits, 1)

    uninstallerExists = false
    await callbacks.get('cortexdl:uninstall-app')()
    assert.equal(quits, 1, 'Settings fallback should leave the app running')
  })
})
