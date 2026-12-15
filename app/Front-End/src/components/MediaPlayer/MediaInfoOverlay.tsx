// Rich VLC-grade media inspector popover (container, engine mode, codecs, resolution, HDR, FPS, bitrate, audio, size).
import { Info, X } from 'lucide-react'
import { useState, useEffect, useRef, useId } from 'react'
import { parseFrameRate } from '../../../../Shared/frameRate'
import type { PlaybackMode, PlayerMediaInfo } from '../../../../Shared/types'
import { formatAudioChannels, formatBitrate, formatFileSize } from './playerUtils'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

interface MediaInfoProps {
  title: string
  filePath: string
  videoWidth?: number
  videoHeight?: number
  mediaType: 'video' | 'audio'
  showOverlay: boolean
  toggleOverlay: () => void
  closeOverlay: () => void
  taskFps?: number | string
  sessionId: string
  mediaInfo?: PlayerMediaInfo | null
  playbackMode?: PlaybackMode
  activeAudioTrack?: number
}

type FpsResult = { key: string; status: 'loading' | 'ready' | 'unavailable'; value: number | null }

export function MediaInfoOverlay({
  filePath,
  videoWidth,
  videoHeight,
  mediaType,
  showOverlay,
  toggleOverlay,
  closeOverlay,
  taskFps,
  sessionId,
  mediaInfo,
  playbackMode,
  activeAudioTrack = 0,
}: MediaInfoProps) {
  const lang = useLang()
  const p = translations[lang].player
  const labels = {
    title: mediaType === 'audio' ? p.infoAudioTitle : p.infoTitle,
    format: p.infoFormat,
    resolution: p.infoResolution,
    loading: p.infoLoading,
    unavailable: p.infoUnavailable,
    close: p.infoClose,
  }
  const extension = filePath.split('.').pop()?.toUpperCase() || 'UNKNOWN'
  const panelId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const cachedFps = useRef<{ key: string; value: number } | null>(null)
  const key = `${sessionId}:${filePath}`
  const [result, setResult] = useState<FpsResult | null>(null)

  useEffect(() => {
    if (!showOverlay || mediaType !== 'video') return
    let cancelled = false
    const currentKey = `${sessionId}:${filePath}`
    const known =
      parseFrameRate(mediaInfo?.fps) ??
      parseFrameRate(taskFps) ??
      (cachedFps.current?.key === currentKey ? cachedFps.current.value : null)
    if (known !== null) {
      setResult({ key: currentKey, status: 'ready', value: known })
      return
    }
    setResult({ key: currentKey, status: 'loading', value: null })
    const read = async () => {
      let value: number | null = null
      try {
        value = parseFrameRate(await window.cortexDl?.getMediaFps?.(filePath, sessionId))
      } catch {
        value = null
      }
      if (cancelled) return
      if (value !== null) cachedFps.current = { key: currentKey, value }
      setResult({ key: currentKey, status: value === null ? 'unavailable' : 'ready', value })
    }
    void read()
    return () => {
      cancelled = true
    }
  }, [showOverlay, filePath, mediaType, sessionId, taskFps, mediaInfo?.fps])

  useEffect(() => {
    if (!showOverlay) return
    const doc = panelRef.current?.ownerDocument ?? window.document
    const outside = (event: PointerEvent) => {
      const target = event.target
      if (
        target &&
        !panelRef.current?.contains(target as Node) &&
        !buttonRef.current?.contains(target as Node)
      )
        closeOverlay()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      closeOverlay()
      buttonRef.current?.focus()
    }
    doc.addEventListener('pointerdown', outside, true)
    doc.addEventListener('keydown', escape, true)
    return () => {
      doc.removeEventListener('pointerdown', outside, true)
      doc.removeEventListener('keydown', escape, true)
    }
  }, [showOverlay, closeOverlay])

  const current = result?.key === key ? result : null
  const resolvedFps = parseFrameRate(mediaInfo?.fps) ?? current?.value ?? null
  const fpsLabel =
    resolvedFps !== null
      ? `${Number(resolvedFps.toFixed(3))} FPS`
      : current?.status === 'unavailable'
        ? labels.unavailable
        : labels.loading

  const width = videoWidth || mediaInfo?.width || 0
  const height = videoHeight || mediaInfo?.height || 0
  const audioTrack =
    mediaInfo?.audioTracks?.find(t => t.audioIndex === activeAudioTrack) ??
    mediaInfo?.audioTracks?.[0]
  const bitrateLabel = formatBitrate(mediaInfo?.bitrate)
  const sizeLabel = formatFileSize(mediaInfo?.sizeBytes)
  const modeLabel =
    playbackMode === 'remux'
      ? p.modeRemux
      : playbackMode === 'transcode'
        ? mediaInfo?.hwEncoder && mediaType === 'video'
          ? `${p.modeGpuTranscode} (${mediaInfo.hwEncoder.replace('h264_', '').toUpperCase()})`
          : p.modeTranscode
        : playbackMode === 'direct'
          ? p.modeDirect
          : null

  const videoCodecLabel = mediaInfo?.videoCodec
    ? [
        mediaInfo.videoCodec.toUpperCase(),
        mediaInfo.videoProfile ? `(${mediaInfo.videoProfile})` : '',
      ]
        .filter(Boolean)
        .join(' ')
    : null

  const audioCodecLabel = audioTrack
    ? [
        audioTrack.codec.toUpperCase(),
        formatAudioChannels(audioTrack.channels),
        audioTrack.sampleRate ? `${(audioTrack.sampleRate / 1000).toFixed(1)} kHz` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`media-info-toggle ${showOverlay ? 'active' : ''}`}
        onClick={event => {
          event.stopPropagation()
          toggleOverlay()
        }}
        title={labels.title}
        aria-label={labels.title}
        aria-expanded={showOverlay}
        aria-controls={showOverlay ? panelId : undefined}
      >
        <Info size={19} />
      </button>
      {showOverlay && (
        <div
          ref={panelRef}
          id={panelId}
          className="media-info-panel"
          role="dialog"
          aria-label={labels.title}
          onClick={event => event.stopPropagation()}
        >
          <div className="media-info-heading">
            <h4 className="media-info-title">{labels.title}</h4>
            <button
              type="button"
              className="media-info-close"
              onClick={closeOverlay}
              title={labels.close}
              aria-label={labels.close}
            >
              <X size={16} />
            </button>
          </div>
          <div className="media-info-grid">
            <span className="info-label">{labels.format}</span>
            <span className="info-value" dir="ltr">
              {extension}
            </span>
            {modeLabel && (
              <>
                <span className="info-label">{p.infoPlaybackMode}</span>
                <span className="info-value info-mode-pill">{modeLabel}</span>
              </>
            )}
            {mediaType === 'video' && videoCodecLabel && (
              <>
                <span className="info-label">{p.infoVideoCodec}</span>
                <span className="info-value" dir="ltr">
                  {videoCodecLabel}
                </span>
              </>
            )}
            {mediaType === 'video' && !!width && !!height && (
              <>
                <span className="info-label">{labels.resolution}</span>
                <span className="info-value" dir="ltr">
                  {width} × {height}
                  {mediaInfo?.isHdr ? ' · HDR' : ''}
                </span>
              </>
            )}
            {mediaType === 'video' && (
              <>
                <span className="info-label">FPS</span>
                <span className="info-value path-value" dir="ltr" aria-live="polite">
                  {fpsLabel}
                </span>
              </>
            )}
            {audioCodecLabel && (
              <>
                <span className="info-label">{p.infoAudioCodec}</span>
                <span className="info-value" dir="ltr">
                  {audioCodecLabel}
                </span>
              </>
            )}
            {bitrateLabel && (
              <>
                <span className="info-label">{p.infoBitrate}</span>
                <span className="info-value" dir="ltr">
                  {bitrateLabel}
                </span>
              </>
            )}
            {sizeLabel && (
              <>
                <span className="info-label">{p.infoFileSize}</span>
                <span className="info-value" dir="ltr">
                  {sizeLabel}
                </span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
