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
      starting: 'var(--accent-primary)',
      preparing: 'var(--accent-primary)',
      pausing: 'var(--warning)',
      validating: '#a78bfa',
      finalizing: '#a78bfa',
      downloading: '#3b82f6',
      merging: '#a78bfa',
      converting: '#a78bfa',
      trimming: '#a78bfa',
      paused: 'var(--warning)',
      completed: '#22c55e',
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
    const sizeLabel = formatTaskSize(task, phase)

    const speedLabel =
      isDownloading || phase === 'trimming' ? formatSpeed(task.speedBytesPerSec, lang) : ''

    const etaLabel = isDownloading && knownTotal ? formatEta(remaining, 1) : ''

    const trimRangeLabel =
      task.startTime || task.endTime
        ? `${task.startTime || '00:00:00'} → ${task.endTime || 'END'}`
        : null

    const phaseEmoji =
      phase === 'merging' ? '⚙️' : phase === 'trimming' ? '✂️' : phase === 'converting' ? '🔄' : ''
    const phaseBadge = isPostProcessing
      ? `${phaseEmoji} ${convPct !== null ? `${phaseLabels[phase]} ${Math.round(convPct)}%` : phaseLabels[phase]}`
      : ''
    const finalPhaseLabel = isPostProcessing ? phaseBadge : phaseLabels[phase]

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
