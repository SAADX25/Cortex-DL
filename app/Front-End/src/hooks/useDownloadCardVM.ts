// Derives display labels, progress state, and action flags for a single download card
import { useMemo, useCallback } from 'react'
import { useTask } from '../stores/downloadStore'
import { type Language, translations } from '../translations'
import { getProgressView } from '../../../Shared/progressModel'
import { type DownloadPhase } from '../../../Shared/types'
import { platformErrorMessage } from '../platforms/errors'
import { formatBytes, formatEta, formatSpeed, formatTaskSize } from '../lib/downloadHelpers'

export { formatBytes }

export type DisplayPhase = DownloadPhase

export type PipelineStepStatus = 'done' | 'active' | 'queued' | 'paused' | 'error' | 'pending'

export interface PipelineStep {
  key: 'prepare' | 'download' | 'process' | 'verify'
  label: string
  status: PipelineStepStatus
  tone: 'sky' | 'violet' | 'teal'
}

interface DownloadCardData {
  id: string
  title: string
  sourceUrl: string
  thumbnail: string | null
  formatTag: string
  trimRangeLabel: string | null

  phase: DisplayPhase
  phaseLabel: string
  phaseColor: string
  showStepper: boolean
  pipelineSteps: PipelineStep[]

  percent: number
  percentLabel: string
  isIndeterminate: boolean
  sizeLabel: string
  speedLabel: string
  etaLabel: string

  errorMessage: string | null

  showPause: boolean
  showResume: boolean
  showCancel: boolean
  showPlay: boolean
  showOpenFolder: boolean

  filePath: string
}

export interface DownloadCardVM extends DownloadCardData {
  onPause: () => void
  onResume: () => void
  onCancel: () => void
  onPlay: () => void
  onOpenFolder: () => void
  onDelete: (deleteFile: boolean) => void
}

interface UseDownloadCardVMOptions {
  id: string
  lang: Language
  onOpenFile: (filePath: string, title?: string) => void
  onOpenFolder: (filePath: string) => void
  onDelete: (id: string, deleteFile: boolean) => void
  onError: (msg: string) => void
}

export function useDownloadCardVM(opts: UseDownloadCardVMOptions): DownloadCardVM | null {
  const { id, lang, onOpenFile, onOpenFolder, onDelete, onError } = opts
  const task = useTask(id)
  const t = translations[lang]

  const vm = useMemo<DownloadCardData | null>(() => {
    if (!task) return null

    const progress = getProgressView(task)
    const phase = progress.phase

    const phaseLabels: Record<DisplayPhase, string> = {
      queued: t.status_queued,
      starting: t.accelerating,
      preparing: t.accelerating,
      pausing: t.status_paused,
      validating: t.downloads.validating,
      finalizing: t.downloads.finalizing,
      downloading: t.status_downloading,
      merging: t.status_merging,
      converting: t.status_converting,
      trimming: t.trimming,
      paused: t.status_paused,
      completed: t.status_completed,
      error: t.status_error,
      canceled: t.status_canceled,
    }

    const phaseColors: Record<DisplayPhase, string> = {
      queued: 'var(--text-muted)',
      starting: '#38bdf8',
      preparing: '#38bdf8',
      pausing: 'var(--warning)',
      validating: '#34d399',
      finalizing: '#34d399',
      downloading: '#38bdf8',
      merging: '#a78bfa',
      converting: '#a78bfa',
      trimming: '#a78bfa',
      paused: 'var(--warning)',
      completed: '#4ade80',
      error: 'var(--error)',
      canceled: 'var(--text-muted)',
    }

    const isPostProcessing = phase === 'merging' || phase === 'converting' || phase === 'trimming'
    const convPct = isPostProcessing ? progress.phaseProgress : null
    const percent = progress.overallProgress ?? 0
    const percentLabel = progress.percentLabel
    const isIndeterminate = progress.isIndeterminate

    const knownTotal = task.totalBytes != null && task.totalBytes > 0
    const remaining = task.etaSeconds ?? 0
    const isDownloading = phase === 'downloading'
    const isTrimmingTask = Boolean(task.startTime || task.endTime)
    const sizeLabel = formatTaskSize(task, phase)

    const speedLabel =
      isDownloading || phase === 'trimming' ? formatSpeed(task.speedBytesPerSec, lang) : ''

    const etaLabel = isDownloading && knownTotal ? formatEta(remaining, 1) : ''

    const trimRangeLabel = isTrimmingTask
      ? `${task.startTime || '00:00:00'} → ${task.endTime || 'END'}`
      : null

    const finalPhaseLabel =
      isPostProcessing && convPct !== null
        ? `${phaseLabels[phase]} ${Math.round(convPct)}%`
        : phaseLabels[phase]

    const activeStepIndex = (() => {
      if (phase === 'completed') return 4
      if (phase === 'validating' || phase === 'finalizing') return 3
      if (
        phase === 'merging' ||
        phase === 'converting' ||
        (phase === 'trimming' && task.status === 'converting')
      ) {
        return 2
      }
      if (phase === 'downloading' || (phase === 'trimming' && task.status === 'downloading')) {
        return 1
      }
      if (phase === 'paused' || phase === 'pausing' || phase === 'error') {
        if (task.convertingPercent != null) return 2
        if (task.downloadedBytes > 0 || (task.downloadPercent ?? 0) > 0) return 1
        return 0
      }
      return 0
    })()

    const stepDefs: Array<{
      key: PipelineStep['key']
      label: string
      tone: PipelineStep['tone']
    }> = [
      { key: 'prepare', label: t.downloads.stepPrepare, tone: 'sky' },
      {
        key: 'download',
        label: isTrimmingTask ? t.downloads.stepTrim : t.downloads.stepDownload,
        tone: isTrimmingTask ? 'violet' : 'sky',
      },
      { key: 'process', label: t.downloads.stepProcess, tone: 'violet' },
      { key: 'verify', label: t.downloads.stepVerify, tone: 'teal' },
    ]

    const pipelineSteps: PipelineStep[] = stepDefs.map((step, index) => {
      let status: PipelineStepStatus = 'pending'
      if (index < activeStepIndex) {
        status = 'done'
      } else if (index === activeStepIndex) {
        if (phase === 'error') status = 'error'
        else if (phase === 'paused' || phase === 'pausing') status = 'paused'
        else if (phase === 'queued') status = 'queued'
        else status = 'active'
      }
      return { ...step, status }
    })

    const showStepper = task.status !== 'completed' && task.status !== 'canceled'

    const showPause =
      task.status === 'downloading' ||
      task.status === 'queued' ||
      task.status === 'merging' ||
      task.status === 'converting'
    const showResume = task.status === 'paused' || task.status === 'error'
    const showCancel = task.status !== 'completed' && task.status !== 'canceled'
    const showPlay = task.status === 'completed'
    const showOpenFolder = task.status === 'completed'

    return {
      id: task.id,
      title: task.title || task.filename,
      sourceUrl: task.url,
      thumbnail: task.thumbnail ?? null,
      formatTag: task.targetFormat,
      trimRangeLabel,
      phase,
      phaseLabel: finalPhaseLabel,
      phaseColor: phaseColors[phase],
      showStepper,
      pipelineSteps,
      percent,
      percentLabel,
      isIndeterminate,
      sizeLabel,
      speedLabel,
      etaLabel,
      errorMessage: platformErrorMessage(task.errorMessage, t) ?? task.errorMessage ?? null,
      showPause,
      showResume,
      showCancel,
      showPlay,
      showOpenFolder,
      filePath: task.filePath,
    }
  }, [task, lang, t])

  const handlePause = useCallback(async () => {
    try {
      await window.cortexDl.pauseDownload(id)
    } catch (err) {
      onError(err instanceof Error ? err.message : t.pause_failed)
    }
  }, [id, onError, t.pause_failed])

  const handleResume = useCallback(async () => {
    try {
      await window.cortexDl.resumeDownload(id)
    } catch (err) {
      onError(err instanceof Error ? err.message : t.resume_failed)
    }
  }, [id, onError, t.resume_failed])

  const handleCancel = useCallback(async () => {
    try {
      await window.cortexDl.cancelDownload(id)
    } catch (err) {
      onError(err instanceof Error ? err.message : t.cancel_failed)
    }
  }, [id, onError, t.cancel_failed])

  const handlePlay = useCallback(() => {
    if (task) onOpenFile(task.filePath, task.title || task.filename)
  }, [task, onOpenFile])

  const handleOpenFolder = useCallback(() => {
    if (task) onOpenFolder(task.filePath)
  }, [task, onOpenFolder])

  const handleDelete = useCallback(
    (deleteFile: boolean) => onDelete(id, deleteFile),
    [id, onDelete],
  )

  if (!vm) return null

  return {
    ...vm,
    onPause: handlePause,
    onResume: handleResume,
    onCancel: handleCancel,
    onPlay: handlePlay,
    onOpenFolder: handleOpenFolder,
    onDelete: handleDelete,
  }
}
