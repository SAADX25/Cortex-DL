// Download task card; high-frequency progress updates mutate DOM refs directly to skip React re-renders
import React, { useCallback, useRef, useState } from 'react'
import {
  Play,
  FolderOpen,
  Trash2,
  X,
  Pause,
  RotateCcw,
  CheckCircle2,
  FileVideo,
  Music2,
  HardDrive,
  Gauge,
  Clock3,
  Captions,
  Scissors,
  Check,
  Loader2,
  Layers,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react'
import { openSubtitleStudio } from '../stores/useSubtitleStudioStore'
import { useDownloadCardVM, type DisplayPhase, type PipelineStep } from '../hooks/useDownloadCardVM'
import { useHighFrequencyIPC } from '../hooks/useHighFrequencyIPC'
import { useLang } from '../stores/useSettingsStore'
import { translations } from '../translations'
import SmartImage from './SmartImage'
import DownloadSubtitleMerge from './Subtitles/DownloadSubtitleMerge'
import { AUDIO_FORMATS } from '../../../Shared/types'
import './DownloadCard.css'

interface DownloadCardProps {
  id: string
  onOpenFile: (filePath: string, title?: string) => void
  onOpenFolder: (filePath: string) => void
  onDelete: (id: string, deleteFile: boolean) => void
  onError: (msg: string) => void
}

const ProgressBar: React.FC<{
  percent: number
  phase: DisplayPhase
  isIndeterminate: boolean
  progressBarRef?: React.RefObject<HTMLDivElement>
}> = React.memo(({ percent, phase, isIndeterminate, progressBarRef }) => {
  const phaseToBarClass: Record<string, string> = {
    downloading: 'downloading',
    starting: 'downloading',
    preparing: 'downloading',
    validating: 'validating',
    finalizing: 'validating',
    pausing: 'paused',
    merging: 'merging',
    converting: 'converting',
    trimming: 'converting',
    completed: 'completed',
    error: 'error',
    paused: 'paused',
    queued: 'queued',
    canceled: 'paused',
  }
  const barClass = phaseToBarClass[phase] || ''

  return (
    <div className="dc-bar-bg">
      <div
        ref={progressBarRef}
        className={`dc-bar-fill ${barClass} ${isIndeterminate ? 'indeterminate' : ''}`}
        style={{ width: `${isIndeterminate ? 100 : percent}%` }}
      />
    </div>
  )
})
ProgressBar.displayName = 'ProgressBar'

const DownloadPipeline: React.FC<{ steps: PipelineStep[]; ariaLabel: string }> = React.memo(
  ({ steps, ariaLabel }) => (
    <ol className="dc-stepper" aria-label={ariaLabel}>
      {steps.map((step, index) => (
        <React.Fragment key={step.key}>
          <li className={`dc-step is-${step.status} tone-${step.tone}`}>
            <span className="dc-step-dot" aria-hidden="true">
              {step.status === 'done' ? (
                <Check size={10} strokeWidth={3} />
              ) : step.status === 'active' ? (
                <Loader2 size={11} className="dc-spin" />
              ) : step.status === 'paused' ? (
                <Pause size={9} />
              ) : step.status === 'error' ? (
                <AlertCircle size={11} />
              ) : (
                <span className="dc-step-num">{index + 1}</span>
              )}
            </span>
            <span className="dc-step-label">{step.label}</span>
          </li>
          {index < steps.length - 1 && (
            <li
              className={`dc-step-connector${step.status === 'done' ? ' is-done' : step.status === 'active' ? ` is-active tone-${step.tone}` : ''}`}
              aria-hidden="true"
            />
          )}
        </React.Fragment>
      ))}
    </ol>
  ),
)
DownloadPipeline.displayName = 'DownloadPipeline'

const PhaseIcon: React.FC<{ phase: DisplayPhase }> = React.memo(({ phase }) => {
  switch (phase) {
    case 'downloading':
      return <span className="dc-pulse-dot" />
    case 'starting':
    case 'preparing':
      return <Loader2 size={13} className="dc-spin" />
    case 'trimming':
      return <Scissors size={13} />
    case 'merging':
      return <Layers size={13} />
    case 'converting':
      return <RefreshCw size={13} className="dc-spin" />
    case 'validating':
    case 'finalizing':
      return <ShieldCheck size={13} />
    case 'completed':
      return <CheckCircle2 size={14} />
    case 'paused':
    case 'pausing':
      return <Pause size={12} />
    case 'error':
      return <AlertCircle size={13} />
    case 'queued':
      return <Clock3 size={13} />
    default:
      return null
  }
})
PhaseIcon.displayName = 'PhaseIcon'

const DownloadCard: React.FC<DownloadCardProps> = props => {
  const { id, onOpenFile, onOpenFolder, onDelete, onError } = props
  const lang = useLang()
  const t = translations[lang]
  const vm = useDownloadCardVM({ id, lang, onOpenFile, onOpenFolder, onDelete, onError })

  const progressBarRef = useRef<HTMLDivElement>(null)
  const speedTextRef = useRef<HTMLSpanElement>(null)
  const percentTextRef = useRef<HTMLSpanElement>(null)
  const sizeTextRef = useRef<HTMLSpanElement>(null)
  const etaTextRef = useRef<HTMLSpanElement>(null)
  const [thumbnailAspect, setThumbnailAspect] = useState<{ source: string; ratio: number } | null>(
    null,
  )

  useHighFrequencyIPC(id, {
    progressBarRef,
    speedTextRef,
    percentTextRef,
    sizeTextRef,
    etaTextRef,
  })

  const thumbnailSrc = vm?.thumbnail ?? null
  const handleThumbLoad = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      const image = event.currentTarget
      if (thumbnailSrc && image.naturalWidth > 0 && image.naturalHeight > 0) {
        const ratio = image.naturalWidth / image.naturalHeight
        setThumbnailAspect(current =>
          current?.source === thumbnailSrc && current.ratio === ratio
            ? current
            : { source: thumbnailSrc, ratio },
        )
      }
    },
    [thumbnailSrc],
  )

  if (!vm) return null

  const isActive =
    vm.phase === 'downloading' ||
    vm.phase === 'starting' ||
    vm.phase === 'preparing' ||
    vm.phase === 'validating' ||
    vm.phase === 'finalizing'
  const isPostProcessing =
    vm.phase === 'merging' || vm.phase === 'converting' || vm.phase === 'trimming'
  const aspect = thumbnailAspect?.source === vm.thumbnail ? thumbnailAspect.ratio : null
  const isShort =
    /^https?:\/\/(?:www\.|m\.)?youtube\.com\/shorts\//i.test(vm.sourceUrl) ||
    /\/oar(?:default|[123])\.(?:jpg|webp)(?:\?|$)/i.test(vm.thumbnail ?? '')
  const isPortrait = isShort || (aspect !== null && aspect < 0.9)

  return (
    <div className={`dc-card ${vm.phase}`}>
      <div
        className={`dc-thumb${isPortrait ? ' portrait' : ''}${isShort && aspect !== null && aspect >= 1 ? ' short-letterboxed' : ''}`}
      >
        {vm.thumbnail ? (
          <SmartImage src={vm.thumbnail} alt={vm.title} withBlurBg onLoad={handleThumbLoad} />
        ) : (
          <div className="dc-thumb-placeholder">
            {AUDIO_FORMATS.includes(vm.formatTag as (typeof AUDIO_FORMATS)[number]) ? (
              <Music2 size={30} />
            ) : (
              <FileVideo size={30} />
            )}
          </div>
        )}
      </div>

      <div className="dc-body">
        <div className="dc-header">
          <h4 className="dc-title" title={vm.title} dir="auto">
            {vm.title}
          </h4>
          <div className="dc-tags">
            {vm.trimRangeLabel && (
              <span className="dc-trim-tag" dir="ltr" title={vm.trimRangeLabel}>
                <Scissors size={11} />
                {vm.trimRangeLabel}
              </span>
            )}
            <span className={`dc-format-tag ${vm.formatTag}`}>{vm.formatTag}</span>
          </div>
        </div>

        <div className="dc-meta">
          <span
            className={`dc-phase-badge ${isPostProcessing ? 'processing' : vm.phase}`}
            style={{ color: vm.phaseColor }}
          >
            <PhaseIcon phase={vm.phase} />
            {vm.phaseLabel}
          </span>

          {(isActive || isPostProcessing || vm.phase === 'completed') && (
            <div className="dc-stats">
              {vm.speedLabel && vm.speedLabel !== '-' && (
                <span className="dc-stat" dir="ltr">
                  <Gauge size={13} /> <span ref={speedTextRef}>{vm.speedLabel}</span>
                </span>
              )}
              {vm.sizeLabel && (
                <span className="dc-stat" dir="ltr">
                  <HardDrive size={13} /> <span ref={sizeTextRef}>{vm.sizeLabel}</span>
                </span>
              )}
              {vm.etaLabel && vm.etaLabel !== '--:--' && (
                <span className="dc-stat" dir="ltr">
                  <Clock3 size={13} /> <span ref={etaTextRef}>{vm.etaLabel}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {vm.showStepper && (
          <DownloadPipeline steps={vm.pipelineSteps} ariaLabel={t.downloads.pipelineAria} />
        )}

        <div className="dc-progress">
          <ProgressBar
            percent={vm.percent}
            phase={vm.phase}
            isIndeterminate={vm.isIndeterminate}
            progressBarRef={progressBarRef}
          />
          <div className="dc-progress-info">
            <span className="dc-percent" ref={percentTextRef}>
              {vm.percentLabel}
            </span>
          </div>
        </div>

        {vm.errorMessage && <div className="dc-error">{vm.errorMessage}</div>}

        <div className="dc-actions">
          <div className="dc-action-group">
            {vm.showPause && (
              <button className="dc-btn primary" onClick={vm.onPause} aria-label={t.btn_pause}>
                <Pause size={15} />
                {t.downloads.pause}
              </button>
            )}
            {vm.showResume && (
              <button className="dc-btn success" onClick={vm.onResume} aria-label={t.btn_resume}>
                <RotateCcw size={15} />
                {t.downloads.resume}
              </button>
            )}
            {vm.showCancel && (
              <button className="dc-btn danger" onClick={vm.onCancel} aria-label={t.btn_cancel}>
                <X size={15} />
                {t.downloads.cancel}
              </button>
            )}
            {vm.showPlay && (
              <button
                className="dc-btn primary"
                onClick={() => openSubtitleStudio(vm.filePath)}
                title={t.downloads.generateSubtitlesTitle}
              >
                <Captions size={15} />
                {t.downloads.subtitles}
              </button>
            )}
            {vm.showPlay && (
              <button
                className="dc-btn dc-play"
                onClick={vm.onPlay}
                title={t.btn_play}
                aria-label={t.btn_play}
              >
                <Play size={15} />
                {t.downloads.play}
              </button>
            )}
            {vm.showPlay && /\.(mp4|mkv|webm|mov|avi|m4v|ogv)$/i.test(vm.filePath) && (
              <DownloadSubtitleMerge
                id={id}
                filePath={vm.filePath}
                title={vm.title}
                onOpenFile={onOpenFile}
                onOpenFolder={onOpenFolder}
              />
            )}
            {vm.showOpenFolder && (
              <button
                className="dc-btn-icon ghost-warning"
                onClick={vm.onOpenFolder}
                title={t.btn_folder}
                aria-label={t.btn_folder}
              >
                <FolderOpen size={17} />
              </button>
            )}
          </div>
          <div className="dc-action-group">
            <button
              className="dc-btn-icon"
              onClick={() => vm.onDelete(false)}
              title={t.downloads.removeFromList}
              aria-label={t.btn_remove}
            >
              <X size={17} />
            </button>
            <button
              className="dc-btn-icon ghost-danger"
              onClick={() => vm.onDelete(true)}
              title={t.btn_delete}
              aria-label={t.btn_delete}
            >
              <Trash2 size={17} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default React.memo(DownloadCard)
