// Cinema video surface: ambilight, universal playback badges, live subtitle cue sync/external import, OSD feedback, and floating layout.
import React from 'react'
import { PlayerControls } from './PlayerControls'
import { MediaInfoOverlay } from './MediaInfoOverlay'
import { PlayerHeader } from './PlayerHeader'
import { buildMediaUrl, type MediaEndpoint } from '../../lib/mediaEndpoint'
import type { SubtitlePreview } from '../../../../Shared/localSubtitles'
import type { PlaybackMode, PlayerMediaInfo, PlayerSubtitleTrack } from '../../../../Shared/types'
import type { EqualizerState } from './audioEqualizer'
import type { AbLoopRange } from './PlayerSettingsMenu'
import {
  getVideoAspectStyle,
  type AspectRatioMode,
  type RepeatMode,
  type SubtitleSize,
} from './playerUtils'
import { ExternalLink, GripHorizontal, RefreshCw } from 'lucide-react'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

interface VideoViewProps {
  mediaEndpoint: MediaEndpoint | null
  sessionId: string
  fileUrl: string
  title: string
  filePath: string
  subtitlePreview?: SubtitlePreview
  mediaInfo?: PlayerMediaInfo | null
  playbackMode: PlaybackMode
  isPreparingStream?: boolean
  streamStartOffset: number
  isPlaying: boolean
  duration: number
  volume: number
  maxVolume: number
  isMuted: boolean
  playbackSpeed: number
  showSettings: boolean
  isFullscreen: boolean
  showControls: boolean
  isFloating?: boolean
  aspectRatio: AspectRatioMode
  onAspectRatioChange: (mode: AspectRatioMode) => void
  subtitleDelay: number
  onSubtitleDelayChange: (delay: number) => void
  subtitleSize: SubtitleSize
  onSubtitleSizeChange: (size: SubtitleSize) => void
  activeAudioTrack: number
  onAudioTrackChange: (audioIndex: number) => void
  equalizer: EqualizerState
  onEqualizerChange: (next: EqualizerState) => void
  equalizerDisabled: boolean
  abLoop: AbLoopRange
  onSetLoopA: () => void
  onSetLoopB: () => void
  onClearLoop: () => void
  repeatMode: RepeatMode
  onCycleRepeat: () => void
  hasPrevTrack: boolean
  hasNextTrack: boolean
  onPrevTrack: () => void
  onNextTrack: () => void
  onSkipBy: (deltaSeconds: number) => void
  onScreenshot: () => void
  onWheelVolume: (deltaY: number) => void
  onPlaybackError: (code: number | undefined) => boolean
  onRetryTranscode: () => void
  onOpenExternal: () => void
  osdMessage: string | null
  videoRef: React.RefObject<HTMLVideoElement>
  mediaRef: React.RefObject<HTMLVideoElement | HTMLAudioElement | null>
  ambilightRef: React.RefObject<HTMLCanvasElement>
  togglePlay: () => void
  onSeek: (time: number) => void
  onVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  toggleMute: () => void
  onSpeedChange: (speed: number) => void
  toggleSettings: () => void
  onCloseSettings: () => void
  toggleFullscreen: () => void
  togglePiP: () => void
  onTimeUpdate: () => void
  onLoadedMetadata: () => void
  onEnded: () => void
  onPlay: () => void
  onPause: () => void
  onClose: () => void
  artworkControl?: React.ReactNode
  artworkMenuOpen?: boolean
}

const originalCueTiming = new WeakMap<TextTrackCue, { start: number; end: number }>()

function applyCueOffset(track: TextTrack, offsetSeconds: number): void {
  const cues = track.cues
  if (!cues || cues.length === 0) return
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i]
    let base = originalCueTiming.get(cue)
    if (!base) {
      base = { start: cue.startTime, end: cue.endTime }
      originalCueTiming.set(cue, base)
    }
    const nextStart = Math.max(0, base.start + offsetSeconds)
    const nextEnd = Math.max(nextStart + 0.05, base.end + offsetSeconds)
    if (Math.abs(cue.startTime - nextStart) > 0.001) cue.startTime = nextStart
    if (Math.abs(cue.endTime - nextEnd) > 0.001) cue.endTime = nextEnd
  }
}

export function VideoPlayerView({
  mediaEndpoint,
  sessionId,
  fileUrl,
  title,
  filePath,
  subtitlePreview,
  mediaInfo,
  playbackMode,
  isPreparingStream,
  streamStartOffset,
  isPlaying,
  duration,
  volume,
  maxVolume,
  isMuted,
  playbackSpeed,
  showSettings,
  isFullscreen,
  showControls,
  isFloating,
  aspectRatio,
  onAspectRatioChange,
  subtitleDelay,
  onSubtitleDelayChange,
  subtitleSize,
  onSubtitleSizeChange,
  activeAudioTrack,
  onAudioTrackChange,
  equalizer,
  onEqualizerChange,
  equalizerDisabled,
  abLoop,
  onSetLoopA,
  onSetLoopB,
  onClearLoop,
  repeatMode,
  onCycleRepeat,
  hasPrevTrack,
  hasNextTrack,
  onPrevTrack,
  onNextTrack,
  onSkipBy,
  onScreenshot,
  onWheelVolume,
  onPlaybackError,
  onRetryTranscode,
  onOpenExternal,
  osdMessage,
  videoRef,
  mediaRef,
  ambilightRef,
  togglePlay,
  onSeek,
  onVolumeChange,
  toggleMute,
  onSpeedChange,
  toggleSettings,
  onCloseSettings,
  toggleFullscreen,
  togglePiP,
  onTimeUpdate,
  onLoadedMetadata,
  onEnded,
  onPlay,
  onPause,
  onClose,
  artworkControl,
  artworkMenuOpen,
}: VideoViewProps) {
  const lang = useLang()
  const p = translations[lang].player
  const [isBuffering, setIsBuffering] = React.useState(true)
  const [subtitleMenuOpen, setSubtitleMenuOpen] = React.useState(false)
  const [extraMenuOpen, setExtraMenuOpen] = React.useState(false)
  const [showMediaInfo, setShowMediaInfo] = React.useState(false)
  const [hasError, setHasError] = React.useState(false)
  const [subtitles, setSubtitles] = React.useState<
    (PlayerSubtitleTrack & { previewUrl?: string })[]
  >([])
  const [activeSubtitle, setActiveSubtitle] = React.useState<number>(-1)
  const subtitleFile = React.useRef<string | null>(null)
  const clickTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    setHasError(false)
    if (fileUrl) setIsBuffering(true)
  }, [fileUrl])

  React.useEffect(
    () => () => {
      if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    },
    [],
  )

  React.useEffect(() => {
    setShowMediaInfo(false)
    const sameFile = subtitleFile.current === filePath
    if (!sameFile) {
      setSubtitles([])
      setActiveSubtitle(-1)
    }
    if (subtitlePreview) {
      // Use a temporary Blob URL for live Subtitle Studio previews and revoke it on cleanup.
      const previewUrl = URL.createObjectURL(new Blob([subtitlePreview.vtt], { type: 'text/vtt' }))
      setSubtitles([
        { label: subtitlePreview.language, language: subtitlePreview.language, previewUrl },
      ])
      setActiveSubtitle(0)
      subtitleFile.current = filePath
      return () => URL.revokeObjectURL(previewUrl)
    }
    if (filePath && window.cortexDl?.getSubtitles) {
      let cancelled = false
      window.cortexDl
        .getSubtitles(filePath, sessionId)
        .then(subs => {
          if (cancelled) return
          subtitleFile.current = filePath
          setSubtitles(prev => {
            // Retain any external subtitle tracks manually imported during this file session.
            const externals = sameFile ? prev.filter(item => item.isExternal) : []
            const merged = [...subs, ...externals]
            if (merged.length > 0) {
              // Auto-enable first sidecar subtitle; leave embedded tracks off until selected so MKVs don't spawn FFmpeg eagerly.
              const defaultIndex = merged.findIndex(item => !item.isEmbedded)
              setActiveSubtitle(previous =>
                sameFile && previous >= -1 && previous < merged.length ? previous : defaultIndex,
              )
            } else {
              setActiveSubtitle(-1)
            }
            return merged
          })
        })
        .catch(console.error)
      return () => {
        cancelled = true
      }
    }
  }, [filePath, sessionId, subtitlePreview])

  const handleLoadExternalSubtitle = React.useCallback(async () => {
    const picker = window.cortexDl?.selectExternalSubtitle
    if (!picker) return
    try {
      const picked = await picker(sessionId)
      if (!picked) return
      setSubtitles(prev => {
        const existingIndex = prev.findIndex(item => item.filePath === picked.filePath)
        if (existingIndex >= 0) {
          setActiveSubtitle(existingIndex)
          return prev
        }
        const next = [...prev, picked]
        setActiveSubtitle(next.length - 1)
        return next
      })
    } catch (error) {
      console.error('[Subtitles] Failed to load external subtitle:', error)
    }
  }, [sessionId])

  // Keep native <track> modes synchronized and shift cues for live subtitle delay / remux seek offset.
  React.useEffect(() => {
    if (!videoRef.current) return
    const video = videoRef.current
    const cueShift = subtitleDelay - streamStartOffset
    const apply = () => {
      const tracks = video.textTracks
      for (let i = 0; i < tracks.length; i++) {
        const isActive = i === activeSubtitle
        tracks[i].mode = isActive ? 'showing' : 'disabled'
        if (isActive && (cueShift !== 0 || tracks[i].cues?.length)) {
          applyCueOffset(tracks[i], cueShift)
        }
      }
    }
    apply()

    video.addEventListener('loadedmetadata', apply)
    video.textTracks.addEventListener('addtrack', apply)
    const elements = Array.from(video.querySelectorAll('track'))
    elements.forEach(track => track.addEventListener('load', apply))
    return () => {
      video.removeEventListener('loadedmetadata', apply)
      video.textTracks.removeEventListener('addtrack', apply)
      elements.forEach(track => track.removeEventListener('load', apply))
    }
  }, [activeSubtitle, subtitles, videoRef, fileUrl, sessionId, subtitleDelay, streamStartOffset])

  const handleVideoClick = () => {
    if (isFloating) return
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current)
      clickTimerRef.current = null
      toggleFullscreen()
      return
    }
    clickTimerRef.current = setTimeout(() => {
      clickTimerRef.current = null
      togglePlay()
    }, 200)
  }

  const infoAction = (
    <MediaInfoOverlay
      sessionId={sessionId}
      title={title}
      filePath={filePath}
      videoWidth={videoRef.current?.videoWidth}
      videoHeight={videoRef.current?.videoHeight}
      mediaType="video"
      mediaInfo={mediaInfo}
      playbackMode={playbackMode}
      activeAudioTrack={activeAudioTrack}
      showOverlay={showMediaInfo}
      toggleOverlay={() => setShowMediaInfo(!showMediaInfo)}
      closeOverlay={() => setShowMediaInfo(false)}
    />
  )

  const qualityBadge = React.useMemo(() => {
    const badges: string[] = []
    const h = videoRef.current?.videoHeight || mediaInfo?.height || 0
    if (h >= 2160) badges.push('4K')
    else if (h >= 1440) badges.push('2K')
    else if (h >= 1080) badges.push('1080p')
    if (mediaInfo?.isHdr) badges.push('HDR')
    if (playbackMode === 'remux') badges.push(p.modeRemux)
    else if (playbackMode === 'transcode')
      badges.push(mediaInfo?.hwEncoder ? p.modeGpuTranscode : p.modeTranscode)
    return badges.length > 0 ? badges.join(' · ') : null
  }, [mediaInfo?.height, mediaInfo?.isHdr, mediaInfo?.hwEncoder, playbackMode, p, videoRef])

  const playerActions = (
    <>
      {infoAction}
      <button
        type="button"
        className="media-player-close"
        onClick={onClose}
        title={p.close}
        aria-label={p.close}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    </>
  )

  const headerActions = (
    <>
      {qualityBadge && (
        <span className={`player-engine-badge mode-${playbackMode}`} dir="ltr">
          {qualityBadge}
        </span>
      )}
      {infoAction}
    </>
  )

  const footerVisible =
    isFloating ||
    showControls ||
    subtitleMenuOpen ||
    artworkMenuOpen ||
    extraMenuOpen ||
    showSettings

  return (
    <>
      <div
        className="player-body"
        onWheel={e => {
          if (!isFloating) onWheelVolume(e.deltaY)
        }}
      >
        <div className="video-wrapper">
          <canvas ref={ambilightRef} className="ambilight-video" />

          <video
            ref={videoRef}
            className={`main-video subtitle-size-${subtitleSize}`}
            style={getVideoAspectStyle(aspectRatio)}
            src={fileUrl || undefined}
            preload={playbackMode === 'direct' ? 'metadata' : 'auto'}
            onClick={handleVideoClick}
            onTimeUpdate={onTimeUpdate}
            onLoadedMetadata={onLoadedMetadata}
            onEnded={onEnded}
            onPlay={() => {
              setIsBuffering(false)
              onPlay()
            }}
            onPause={onPause}
            onLoadStart={() => setIsBuffering(true)}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={() => setIsBuffering(false)}
            onCanPlay={() => setIsBuffering(false)}
            onLoadedData={() => {
              setIsBuffering(false)
              setHasError(false)
            }}
            onError={e => {
              if (!fileUrl) return
              const code = e.currentTarget.error?.code
              const escalated = onPlaybackError(code)
              if (escalated) {
                setIsBuffering(true)
                setHasError(false)
              } else {
                setIsBuffering(false)
                setHasError(true)
              }
            }}
            crossOrigin="anonymous"
            playsInline
          >
            {subtitles.map((sub, i) => {
              const lowerPath = sub.filePath?.toLowerCase() ?? ''
              const needsVttConvert =
                lowerPath.endsWith('.srt') ||
                lowerPath.endsWith('.ass') ||
                lowerPath.endsWith('.ssa')
              const srcUrl =
                sub.previewUrl ??
                (sub.isEmbedded
                  ? buildMediaUrl(filePath, mediaEndpoint, {
                      session: sessionId,
                      subtitle: 'true',
                      streamIndex: sub.streamIndex,
                    })
                  : buildMediaUrl(sub.filePath, mediaEndpoint, {
                      session: sessionId,
                      ...(needsVttConvert ? { subtitle: 'true', streamIndex: 0 } : {}),
                    }))

              if (!srcUrl) return null

              return (
                <track
                  key={`${i}-${sub.label}-${sub.filePath ?? sub.streamIndex ?? ''}`}
                  kind="subtitles"
                  label={sub.label}
                  srcLang={sub.language}
                  src={srcUrl}
                />
              )
            })}
          </video>

          {osdMessage && (
            <div className="player-osd-pill" role="status" aria-live="polite">
              {osdMessage}
            </div>
          )}

          {hasError && (
            <div className="player-error-card" role="alert">
              <svg
                width="40"
                height="40"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span className="player-error-title">{p.videoErrorTitle}</span>
              <span className="player-error-desc">{p.videoErrorDesc}</span>
              <div className="player-error-actions">
                {playbackMode !== 'transcode' && (
                  <button
                    type="button"
                    className="player-error-btn primary"
                    onClick={e => {
                      e.stopPropagation()
                      setHasError(false)
                      setIsBuffering(true)
                      onRetryTranscode()
                    }}
                  >
                    <RefreshCw size={15} />
                    <span>{p.retryTranscode}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="player-error-btn"
                  onClick={e => {
                    e.stopPropagation()
                    onOpenExternal()
                  }}
                >
                  <ExternalLink size={15} />
                  <span>{p.openExternal}</span>
                </button>
              </div>
            </div>
          )}

          {(isBuffering || isPreparingStream) && !hasError && (
            <div className="buffering-overlay">
              <div className="spinner-buffering"></div>
              {isPreparingStream && <span className="buffering-label">{p.preparingStream}</span>}
            </div>
          )}
        </div>
      </div>

      {!isFloating && (
        <PlayerHeader
          title={title}
          visible={showControls || showMediaInfo}
          onClose={onClose}
          actions={headerActions}
        />
      )}

      <div
        className="player-footer"
        dir={isFloating ? 'ltr' : undefined}
        style={{
          opacity: footerVisible ? 1 : 0,
          pointerEvents: footerVisible ? 'auto' : 'none',
        }}
        onClick={e => e.stopPropagation()}
      >
        {isFloating && (
          <div className="floating-player-drag-handle" title={p.dragToMove} aria-hidden="true">
            <GripHorizontal size={16} />
          </div>
        )}
        <PlayerControls
          artworkControl={artworkControl}
          mediaRef={mediaRef}
          mediaType="video"
          isPlaying={isPlaying}
          duration={duration}
          streamStartOffset={streamStartOffset}
          volume={volume}
          maxVolume={maxVolume}
          isMuted={isMuted}
          playbackSpeed={playbackSpeed}
          showSettings={showSettings}
          isFullscreen={isFullscreen}
          subtitles={subtitles}
          activeSubtitle={activeSubtitle}
          onSubtitleChange={setActiveSubtitle}
          onSubtitleMenuChange={setSubtitleMenuOpen}
          subtitleDelay={subtitleDelay}
          onSubtitleDelayChange={onSubtitleDelayChange}
          subtitleSize={subtitleSize}
          onSubtitleSizeChange={onSubtitleSizeChange}
          onLoadExternalSubtitle={
            window.cortexDl?.selectExternalSubtitle ? handleLoadExternalSubtitle : undefined
          }
          audioTracks={mediaInfo?.audioTracks}
          activeAudioTrack={activeAudioTrack}
          onAudioTrackChange={onAudioTrackChange}
          equalizer={equalizer}
          onEqualizerChange={onEqualizerChange}
          equalizerDisabled={equalizerDisabled}
          aspectRatio={aspectRatio}
          onAspectRatioChange={onAspectRatioChange}
          abLoop={abLoop}
          onSetLoopA={onSetLoopA}
          onSetLoopB={onSetLoopB}
          onClearLoop={onClearLoop}
          chapters={mediaInfo?.chapters}
          repeatMode={repeatMode}
          onCycleRepeat={onCycleRepeat}
          hasPrevTrack={hasPrevTrack}
          hasNextTrack={hasNextTrack}
          onPrevTrack={onPrevTrack}
          onNextTrack={onNextTrack}
          onSkipBy={onSkipBy}
          onScreenshot={onScreenshot}
          onOpenExternal={onOpenExternal}
          onMenuOpenChange={setExtraMenuOpen}
          togglePlay={togglePlay}
          onSeek={onSeek}
          onVolumeChange={onVolumeChange}
          toggleMute={toggleMute}
          onSpeedChange={onSpeedChange}
          toggleSettings={toggleSettings}
          onCloseSettings={onCloseSettings}
          toggleFullscreen={isFloating ? undefined : toggleFullscreen}
          togglePiP={togglePiP}
          isFloating={isFloating}
          floatingActions={
            isFloating ? <div className="floating-player-actions">{playerActions}</div> : undefined
          }
        />
      </div>
    </>
  )
}
