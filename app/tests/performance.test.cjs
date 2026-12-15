const { suite } = require('./register-ts.cjs')

suite('Performance and responsiveness invariants', test => {
  const assert = require('node:assert/strict')
  const { spawn } = require('node:child_process')

  global.localStorage = {
    getItem: () => null,
    setItem() {},
    removeItem() {},
  }

  const { useUIStore } = require('../Front-End/src/stores/useUIStore.ts')
  const {
    useDownloadStore,
    initDownloadStore,
  } = require('../Front-End/src/stores/downloadStore.ts')
  const {
    startHighFrequencyIPCListeners,
  } = require('../Front-End/src/hooks/useHighFrequencyIPC.ts')
  const { useMediaLibraryStore } = require('../Front-End/src/stores/useMediaLibraryStore.ts')
  const { lowerProcessPriority } = require('../Back-End/electron/utils.ts')

  const makeTask = (id, overrides = {}) => ({
    id,
    url: `https://example.test/${id}`,
    directory: 'C:/Downloads',
    filename: `${id}.mp4`,
    filePath: `C:/Downloads/${id}.mp4`,
    engine: 'ytdlp',
    targetFormat: 'mp4',
    status: 'downloading',
    phase: 'downloading',
    totalBytes: 100_000_000,
    downloadedBytes: 10_000_000,
    speedBytesPerSec: 2_500_000,
    overallProgress: 10,
    phaseProgress: 10,
    etaSeconds: 36,
    errorMessage: null,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    title: `Video ${id}`,
    ...overrides,
  })

  test('downloadStore batches history sync in one update and keeps structureVersion stable on progress ticks', () => {
    useDownloadStore.getState().loadTasks([])

    let notifications = 0
    const unsub = useDownloadStore.subscribe(() => {
      notifications++
    })

    try {
      const batch = Array.from({ length: 40 }, (_, i) =>
        makeTask(`t-${i}`, {
          status: i < 2 ? 'downloading' : 'completed',
          phase: i < 2 ? 'downloading' : 'completed',
        }),
      )

      useDownloadStore.getState().syncTasks(batch)
      assert.equal(notifications, 1, 'syncTasks must emit one single batched store notification')
      assert.equal(useDownloadStore.getState().taskIds.length, 40)
      assert.equal(useDownloadStore.getState().activeCount, 2)

      const structureBefore = useDownloadStore.getState().structureVersion
      const versionBefore = useDownloadStore.getState().version

      // Progress-only update must NOT bump structureVersion (prevents DownloadList re-render storm).
      useDownloadStore.getState().upsertTask(
        makeTask('t-0', {
          downloadedBytes: 25_000_000,
          speedBytesPerSec: 4_000_000,
          overallProgress: 25,
          phaseProgress: 25,
          etaSeconds: 18,
        }),
      )

      assert.equal(useDownloadStore.getState().version, versionBefore + 1)
      assert.equal(
        useDownloadStore.getState().structureVersion,
        structureBefore,
        'Numeric progress ticks must not bump structureVersion',
      )
      assert.equal(useDownloadStore.getState().activeCount, 2)

      // Structural phase/status change MUST bump structureVersion and update activeCount in O(1).
      useDownloadStore.getState().upsertTask(
        makeTask('t-0', {
          status: 'completed',
          phase: 'completed',
          downloadedBytes: 100_000_000,
          overallProgress: 100,
          phaseProgress: 100,
          speedBytesPerSec: null,
        }),
      )

      assert.equal(useDownloadStore.getState().structureVersion, structureBefore + 1)
      assert.equal(useDownloadStore.getState().activeCount, 1)
    } finally {
      unsub()
    }
  })

  test('initDownloadStore hydrates multiple saved tasks in a single store update', async () => {
    useDownloadStore.getState().loadTasks([])
    useUIStore.setState({ activeTab: 'add', visitedTabs: new Set(['add']) })

    const saved = Array.from({ length: 25 }, (_, i) =>
      makeTask(`saved-${i}`, { status: 'completed', phase: 'completed' }),
    )
    global.window = {
      cortexDl: {
        listDownloads: async () => saved,
        onSetupProgress: () => () => {},
        onDownloadUpdated: () => () => {},
      },
    }

    let notifications = 0
    const unsub = useDownloadStore.subscribe(() => {
      notifications++
    })

    const dispose = initDownloadStore()
    try {
      await new Promise(resolve => setImmediate(resolve))
      assert.equal(notifications, 1, 'Initial history hydration must commit in one store update')
      assert.equal(useDownloadStore.getState().taskIds.length, 25)
    } finally {
      unsub()
      dispose()
    }
  })

  test('useHighFrequencyIPC buffers non-structural ticks while Downloads tab is hidden and flushes once on tab return', () => {
    useUIStore.setState({ activeTab: 'library', visitedTabs: new Set(['add', 'library']) })

    let emitUpdate = null
    global.window = {
      cortexDl: {
        onDownloadUpdated: listener => {
          emitUpdate = listener
          return () => {
            emitUpdate = null
          }
        },
      },
    }

    const singleCalls = []
    const batchCalls = []
    const dispose = startHighFrequencyIPCListeners({
      upsertTask: task => singleCalls.push(task),
      upsertTasksBatch: tasks => batchCalls.push(tasks),
    })

    try {
      // First tick for a new task flushes immediately so sidebar badge & initial state appear.
      emitUpdate(makeTask('dl-1', { downloadedBytes: 1_000_000, overallProgress: 1 }))
      assert.equal(singleCalls.length, 1)
      assert.equal(batchCalls.length, 0)

      // Repeated non-structural progress ticks while viewing Media Library must be buffered (0 store writes).
      for (let pct = 2; pct <= 20; pct++) {
        emitUpdate(
          makeTask('dl-1', {
            downloadedBytes: pct * 1_000_000,
            overallProgress: pct,
            phaseProgress: pct,
            speedBytesPerSec: 3_000_000 + pct * 1000,
          }),
        )
      }
      assert.equal(
        singleCalls.length,
        1,
        'Hidden-tab progress ticks must not spam Zustand upsertTask',
      )
      assert.equal(batchCalls.length, 0)

      // Switching back to the Downloads tab flushes the latest buffered snapshot in one batch.
      useUIStore.getState().setActiveTab('downloads')
      assert.equal(batchCalls.length, 1)
      assert.equal(batchCalls[0].length, 1)
      assert.equal(batchCalls[0][0].overallProgress, 20)

      // Terminal states while hidden still flush immediately so badges/counts stay accurate.
      useUIStore.getState().setActiveTab('library')
      emitUpdate(
        makeTask('dl-1', {
          status: 'completed',
          phase: 'completed',
          overallProgress: 100,
          phaseProgress: 100,
          speedBytesPerSec: null,
        }),
      )
      assert.equal(singleCalls.length, 2)
      assert.equal(singleCalls[1].status, 'completed')
    } finally {
      dispose()
    }
  })

  test('useUIStore records visitedTabs synchronously inside setActiveTab in one update', () => {
    useUIStore.setState({ activeTab: 'add', visitedTabs: new Set(['add']) })
    let updates = 0
    const unsub = useUIStore.subscribe(() => {
      updates++
    })
    try {
      useUIStore.getState().setActiveTab('library')
      assert.equal(updates, 1)
      assert.equal(useUIStore.getState().activeTab, 'library')
      assert.equal(useUIStore.getState().visitedTabs.has('library'), true)

      const visitedRef = useUIStore.getState().visitedTabs
      useUIStore.getState().setActiveTab('add')
      assert.equal(updates, 2)
      assert.equal(useUIStore.getState().visitedTabs, visitedRef)

      // Clicking the already-active tab is a no-op.
      useUIStore.getState().setActiveTab('add')
      assert.equal(updates, 2)
    } finally {
      unsub()
    }
  })

  test('useMediaLibraryStore skips artwork revalidation on unchanged passive tab refresh', async () => {
    const sample = [
      {
        id: 'item-1',
        filePath: 'C:/Videos/sample.mp4',
        name: 'sample.mp4',
        kind: 'video',
        size: 123456,
        addedAt: 10,
        lastPlayedAt: null,
        availability: 'available',
      },
    ]
    global.window = {
      cortexDl: {
        listMediaLibrary: async () => sample.map(item => ({ ...item })),
      },
    }

    useMediaLibraryStore.setState({
      items: [],
      loaded: false,
      loading: false,
      busy: false,
      error: null,
      refreshVersion: 0,
    })

    await useMediaLibraryStore.getState().refresh({ revalidateArtwork: true })
    const initialVersion = useMediaLibraryStore.getState().refreshVersion
    const initialItemsRef = useMediaLibraryStore.getState().items
    assert.equal(initialVersion, 1)
    assert.equal(initialItemsRef.length, 1)

    // Passive refresh with unchanged catalog must not bump refreshVersion or churn items ref.
    await useMediaLibraryStore.getState().refresh({ revalidateArtwork: false })
    assert.equal(useMediaLibraryStore.getState().refreshVersion, initialVersion)
    assert.equal(useMediaLibraryStore.getState().items, initialItemsRef)

    // Explicit refresh (default revalidateArtwork: true) still bumps refreshVersion.
    await useMediaLibraryStore.getState().refresh()
    assert.equal(useMediaLibraryStore.getState().refreshVersion, initialVersion + 1)
  })

  test('lowerProcessPriority safely lowers spawned subprocess priority without throwing', async () => {
    assert.doesNotThrow(() => lowerProcessPriority(null))
    assert.doesNotThrow(() => lowerProcessPriority(undefined))
    assert.doesNotThrow(() => lowerProcessPriority({}))

    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 150)'], {
      windowsHide: true,
      stdio: 'ignore',
    })
    assert.doesNotThrow(() => lowerProcessPriority(child))
    await new Promise(resolve => child.once('close', resolve))
  })

  test('heavy media and engine modules route subprocess launches through spawnOwnedProcess', () => {
    const fs = require('node:fs')
    const path = require('node:path')
    const files = [
      'Back-End/electron/services/mediaService.ts',
      'Back-End/electron/mediaServer.ts',
      'Back-End/electron/services/playbackEngine.ts',
      'Back-End/electron/ipc/mediaHandlers.ts',
      'Back-End/electron/services/thumbnailService.ts',
      'Back-End/electron/services/artworkService.ts',
      'Back-End/electron/subtitles/process.ts',
    ]
    for (const rel of files) {
      const source = fs.readFileSync(path.join(process.cwd(), rel), 'utf8')
      assert.match(source, /\bspawnOwnedProcess\(/, `${rel} must use spawnOwnedProcess`)
      assert.doesNotMatch(
        source,
        /\bimport\s*\{[^}]*\bspawn\b[^}]*\}\s*from\s*['"]node:child_process['"]/,
        `${rel} must not call raw child_process.spawn directly on the Electron main thread`,
      )
    }
  })

  test(
    'warmProcessSupervisor + spawnOwnedProcess launches bundled ffmpeg/ffprobe without blocking the main thread',
    { skip: process.platform !== 'win32', timeout: 20000 },
    async () => {
      const fs = require('node:fs')
      const path = require('node:path')
      const { performance } = require('node:perf_hooks')
      const ffmpeg = path.join(process.cwd(), 'engine-baseline', 'ffmpeg.exe')
      const ffprobe = path.join(process.cwd(), 'engine-baseline', 'ffprobe.exe')
      if (!fs.existsSync(ffmpeg) || !fs.existsSync(ffprobe)) return

      const {
        warmProcessSupervisor,
        spawnOwnedProcess,
      } = require('../Back-End/electron/processTree.ts')

      await warmProcessSupervisor()

      for (const binary of [ffprobe, ffmpeg]) {
        const started = performance.now()
        const child = spawnOwnedProcess(binary, ['-version'], {
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore'],
        })
        const syncBlockMs = performance.now() - started
        child.stdout?.resume()
        const code = await new Promise(resolve => child.once('close', c => resolve(c ?? 1)))
        assert.equal(code, 0, `${path.basename(binary)} should exit cleanly`)
        assert.ok(
          syncBlockMs < 200,
          `${path.basename(binary)} spawn blocked main thread for ${syncBlockMs.toFixed(1)}ms (expected < 200ms)`,
        )
      }
    },
  )
})
