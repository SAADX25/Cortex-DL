// Bridges high-frequency download IPC ticks: updates visible card DOM directly and buffers hidden-tab progress.
import { useEffect, useRef, type RefObject } from 'react'
import { type DownloadTask } from '../../../Shared/types'
import { getProgressView } from '../../../Shared/progressModel'
import { formatEta, formatSpeed, formatTaskSize } from '../lib/downloadHelpers'
import { useSettingsStore } from '../stores/useSettingsStore'
import { useUIStore } from '../stores/useUIStore'

interface RegisteredDom {
  progressBarRef?: RefObject<HTMLDivElement | null>
  speedTextRef?: RefObject<HTMLSpanElement | null>
  percentTextRef?: RefObject<HTMLSpanElement | null>
  sizeTextRef?: RefObject<HTMLSpanElement | null>
  etaTextRef?: RefObject<HTMLSpanElement | null>
}

// Direct DOM refs per task let progress bars and live stats update smoothly without React re-renders.
const domRegistry = new Map<string, RegisteredDom>()

const lastSent = new Map<string, number>()

const lastStructure = new Map<string, string>()

// Latest non-structural task snapshots received while the Downloads tab is hidden.
const deferredUpdates = new Map<string, DownloadTask>()

let ipcListenersStarted = false

const ZUSTAND_THROTTLE_MS = 1000

const TERMINAL = new Set(['completed', 'error', 'canceled', 'paused'])

function isDownloadsTabVisible(): boolean {
  return useUIStore.getState().activeTab === 'downloads'
}

export function startHighFrequencyIPCListeners(opts: {
  upsertTask: (task: DownloadTask) => void
  upsertTasksBatch?: (tasks: DownloadTask[]) => void
}): () => void {
  if (ipcListenersStarted) return () => {}
  ipcListenersStarted = true

  const flushDeferred = () => {
    if (deferredUpdates.size === 0) return
    const batch = Array.from(deferredUpdates.values())
    deferredUpdates.clear()
    const now = Date.now()
    for (const task of batch) {
      lastSent.set(task.id, now)
      updateTaskDom(task)
    }
    if (opts.upsertTasksBatch) {
      opts.upsertTasksBatch(batch)
    } else {
      for (const task of batch) opts.upsertTask(task)
    }
  }

  const receive = (task: DownloadTask) => {
    if (!task?.id) return
    const visible = isDownloadsTabVisible()
    if (visible) updateTaskDom(task)
    publishTask(task, opts, visible)
  }

  const disposeUpdated = window.cortexDl.onDownloadUpdated(receive)
  const disposeTabWatch = useUIStore.subscribe((state, previous) => {
    if (state.activeTab === 'downloads' && previous.activeTab !== 'downloads') {
      flushDeferred()
    }
  })

  return () => {
    disposeTabWatch()
    disposeUpdated()
    ipcListenersStarted = false
    lastSent.clear()
    lastStructure.clear()
    deferredUpdates.clear()
  }
}

export function useHighFrequencyIPC(taskId: string | undefined, options: RegisteredDom): void {
  const optionsRef = useRef(options)
  optionsRef.current = options
  useEffect(() => {
    if (!taskId) return

    // Expose getters over optionsRef so the registry sees current refs without re-registering on every render.
    const refs: RegisteredDom = {
      get progressBarRef() {
        return optionsRef.current.progressBarRef
      },
      get speedTextRef() {
        return optionsRef.current.speedTextRef
      },
      get percentTextRef() {
        return optionsRef.current.percentTextRef
      },
      get sizeTextRef() {
        return optionsRef.current.sizeTextRef
      },
      get etaTextRef() {
        return optionsRef.current.etaTextRef
      },
    }
    domRegistry.set(taskId, refs)
    return () => {
      domRegistry.delete(taskId)
    }
  }, [taskId])
}

const PHASE_CLASSES = [
  'downloading',
  'merging',
  'converting',
  'validating',
  'completed',
  'error',
  'paused',
  'queued',
]

function updateTaskDom(task: DownloadTask): void {
  const refs = domRegistry.get(task.id)
  if (!refs) return
  const progress = getProgressView(task)
  const bar = refs.progressBarRef?.current
  if (bar) {
    bar.style.width = `${progress.isIndeterminate ? 100 : (progress.overallProgress ?? 0)}%`
    bar.classList.toggle('indeterminate', progress.isIndeterminate)
    // Collapse granular backend sub-phases onto the CSS classes styled for the progress bar.
    const target = ['validating', 'finalizing'].includes(progress.phase)
      ? 'validating'
      : progress.phase === 'trimming'
        ? 'converting'
        : ['starting', 'preparing'].includes(progress.phase)
          ? 'downloading'
          : ['pausing', 'canceled'].includes(progress.phase)
            ? 'paused'
            : progress.phase
    for (const cls of PHASE_CLASSES) bar.classList.toggle(cls, cls === target)
  }
  const percentEl = refs.percentTextRef?.current
  if (percentEl && percentEl.textContent !== progress.percentLabel) {
    percentEl.textContent = progress.percentLabel
  }
  const speedEl = refs.speedTextRef?.current
  if (speedEl) {
    const speedLabel = formatSpeed(task.speedBytesPerSec, useSettingsStore.getState().lang)
    if (speedEl.textContent !== speedLabel) speedEl.textContent = speedLabel
  }
  const sizeEl = refs.sizeTextRef?.current
  if (sizeEl) {
    const sizeLabel = formatTaskSize(task, progress.phase)
    if (sizeEl.textContent !== sizeLabel) sizeEl.textContent = sizeLabel
  }
  const etaEl = refs.etaTextRef?.current
  if (etaEl) {
    const etaLabel =
      progress.phase === 'downloading' && (task.totalBytes ?? 0) > 0
        ? formatEta(task.etaSeconds ?? 0, 1)
        : ''
    if (etaEl.textContent !== etaLabel) etaEl.textContent = etaLabel
  }
}

function structuralKey(task: DownloadTask): string {
  const progress = getProgressView(task)
  const knownTotal = (task.totalBytes ?? 0) > 0
  const hasSize = knownTotal || task.downloadedBytes > 0 || task.outputBytes != null
  const hasEta = progress.phase === 'downloading' && knownTotal && (task.etaSeconds ?? 0) > 0
  return `${task.status}|${progress.phase}|${task.title ?? ''}|${task.thumbnail ?? ''}|${task.errorMessage ?? ''}|speed=${(task.speedBytesPerSec ?? 0) > 0}|size=${hasSize}|eta=${hasEta}|known=${progress.overallProgress !== null}`
}

// Flush to Zustand immediately on terminal states or structural UI changes; buffer while hidden and throttle when visible.
function publishTask(
  task: DownloadTask,
  opts: { upsertTask: (task: DownloadTask) => void },
  visible: boolean,
): void {
  const now = Date.now()
  const key = structuralKey(task)
  const previous = lastStructure.get(task.id)
  const last = lastSent.get(task.id) ?? 0
  const isStructuralOrTerminal = TERMINAL.has(task.status) || key !== previous || last === 0

  if (!isStructuralOrTerminal) {
    if (!visible) {
      deferredUpdates.set(task.id, { ...task })
      return
    }
    if (now - last < ZUSTAND_THROTTLE_MS) return
  }

  deferredUpdates.delete(task.id)
  lastStructure.set(task.id, key)
  lastSent.set(task.id, now)
  opts.upsertTask({ ...task })
}
