// Pro full & mini-mode audio stage with FLIP vinyl motion, ambient art backdrop, 10-band EQ, 200% boost, and peak-hold 60fps spectrum.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PlayerControls } from './PlayerControls'
import { PlayerHeader } from './PlayerHeader'
import { MediaInfoOverlay } from './MediaInfoOverlay'
import { Play, Pause, Maximize, Volume2, VolumeX, X, RefreshCw, ExternalLink } from 'lucide-react'
import type { PlaybackMode, PlayerMediaInfo } from '../../../../Shared/types'
import type { EqualizerState } from './audioEqualizer'
import type { AbLoopRange } from './PlayerSettingsMenu'
import { formatBitrate, type RepeatMode } from './playerUtils'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

interface AudioViewProps {
  sessionId: string
  filePath: string
  fileUrl: string
  title: string
  mediaInfo?: PlayerMediaInfo | null
  playbackMode: PlaybackMode
  streamStartOffset: number
  isPlaying: boolean
  duration: number
  volume: number
  maxVolume: number
  isMuted: boolean
  playbackSpeed: number
  showSettings: boolean
  showControls: boolean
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
  onWheelVolume: (deltaY: number) => void
  onPlaybackError: (code: number | undefined) => boolean
  onRetryTranscode: () => void
  onOpenExternal: () => void
  osdMessage: string | null
  audioRef: React.RefObject<HTMLAudioElement>
  mediaRef: React.RefObject<HTMLVideoElement | HTMLAudioElement | null>
  canvasRef: React.RefObject<HTMLCanvasElement>
  togglePlay: () => void
  onSeek: (time: number) => void
  onVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  toggleMute: () => void
  onSpeedChange: (speed: number) => void
  toggleSettings: () => void
  onCloseSettings: () => void
  onTimeUpdate: () => void
  onLoadedMetadata: () => void
  onEnded: () => void
  onPlay: () => void
  onPause: () => void
  onClose: () => void
  isMiniMode?: boolean
  toggleMiniMode?: () => void
  currentTheme?: string
  toggleTheme?: () => void
  artworkControl?: React.ReactNode
  coverImage?: string | null
}

export function AudioPlayerView({
  sessionId,
  filePath,
  fileUrl,
  title,
  mediaInfo,
  playbackMode,
  streamStartOffset,
  isPlaying,
  duration,
  volume,
  maxVolume,
  isMuted,
  playbackSpeed,
  showSettings,
  showControls,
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
  onWheelVolume,
  onPlaybackError,
  onRetryTranscode,
  onOpenExternal,
  osdMessage,
  audioRef,
  mediaRef,
  canvasRef,
  togglePlay,
  onSeek,
  onVolumeChange,
  toggleMute,
  onSpeedChange,
  toggleSettings,
  onCloseSettings,
  onTimeUpdate,
  onLoadedMetadata,
  onEnded,
  onPlay,
  onPause,
  onClose,
  isMiniMode,
  toggleMiniMode,
  currentTheme = 'midnight',
  toggleTheme,
  artworkControl,
  coverImage,
}: AudioViewProps) {
  const [hasError, setHasError] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [showMediaInfo, setShowMediaInfo] = useState(false)
  const [extraMenuOpen, setExtraMenuOpen] = useState(false)
  const lang = useLang()
  const labels = translations[lang].player
  const wrapperRef = useRef<HTMLDivElement>(null)
  const recordRef = useRef<HTMLDivElement>(null)
  const previousRecord = useRef<DOMRect | null>(null)
  const animations = useRef<Animation[]>([])
  const closingRef = useRef(false)

  useEffect(() => {
    setHasError(false)
  }, [fileUrl])

  const cancelAnimations = useCallback(() => {
    animations.current.forEach(animation => animation.cancel())
    animations.current = []
  }, [])
  const changeMode = () => {
    if (closingRef.current) return
    previousRecord.current = recordRef.current?.getBoundingClientRect() ?? null
    cancelAnimations()
    toggleMiniMode?.()
  }

  useLayoutEffect(() => {
    cancelAnimations()
    const before = previousRecord.current
    previousRecord.current = null
    const record = recordRef.current,
      wrapper = wrapperRef.current
    if (
      before &&
      record &&
      wrapper &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const after = record.getBoundingClientRect()
      if (before.width && after.width) {
        const x = before.left + before.width / 2 - after.left - after.width / 2
        const y = before.top + before.height / 2 - after.top - after.height / 2
        animations.current.push(
          record.animate(
            [
              { transform: `translate(${x}px, ${y}px) scale(${before.width / after.width})` },
              { transform: 'translate(0, 0) scale(1)' },
            ],
            { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          ),
        )
      }
      const controls = wrapper.querySelector(
        isMiniMode ? '.mini-player-controls' : '.player-footer',
      )
      if (controls)
        animations.current.push(
          controls.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: 220,
            delay: 80,
            fill: 'backwards',
            easing: 'ease-out',
          }),
        )
    }
    return cancelAnimations
  }, [isMiniMode, cancelAnimations])

  const closeMini = () => {
    if (closingRef.current) return
    closingRef.current = true
    audioRef.current?.pause()
    setIsClosing(true)
    cancelAnimations()
    if (!wrapperRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onClose()
      return
    }
    const animation = wrapperRef.current.animate(
      [
        { opacity: 1, transform: 'translateY(0) scale(1)' },
        { opacity: 0, transform: 'translateY(10px) scale(0.96)' },
      ],
      { duration: 140, fill: 'forwards', easing: 'ease-in' },
    )
    animations.current.push(animation)
    void animation.finished.then(onClose).catch(() => {})
  }

  const primaryAudio = mediaInfo?.audioTracks?.[0]
  const ext = filePath.split('.').pop()?.toUpperCase() || ''
  const audioMetaPill = [
    primaryAudio?.codec?.toUpperCase() || ext,
    formatBitrate(primaryAudio?.bitrate ?? mediaInfo?.bitrate),
    primaryAudio?.sampleRate ? `${(primaryAudio.sampleRate / 1000).toFixed(1)} kHz` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const infoAction = (
    <MediaInfoOverlay
      sessionId={sessionId}
      title={title}
      filePath={filePath}
      mediaType="audio"
      mediaInfo={mediaInfo}
      playbackMode={playbackMode}
      showOverlay={showMediaInfo}
      toggleOverlay={() => setShowMediaInfo(v => !v)}
      closeOverlay={() => setShowMediaInfo(false)}
    />
  )

  const footerVisible = showControls || extraMenuOpen || showSettings

  return (
    <div
      ref={wrapperRef}
      className={`audio-view-wrapper ${isMiniMode ? 'mini-mode' : 'fullscreen-mode'} ${isClosing ? 'is-closing' : ''}`}
      onWheel={e => {
        if (!isMiniMode) onWheelVolume(e.deltaY)
      }}
    >
      <audio
        ref={audioRef}
        src={fileUrl || undefined}
        preload={playbackMode === 'direct' ? 'metadata' : 'auto'}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={() => {
          setHasError(false)
          onLoadedMetadata()
        }}
        onEnded={onEnded}
        onPlay={() => {
          setHasError(false)
          onPlay()
        }}
        onPause={onPause}
        onError={e => {
          if (!fileUrl) return
          const code = e.currentTarget.error?.code
          const escalated = onPlaybackError(code)
          if (!escalated) setHasError(true)
        }}
        crossOrigin="anonymous"
      />

      <PlayerHeader
        title={title}
        visible={showControls || showMediaInfo}
        onClose={onClose}
        actions={infoAction}
      />

      <div className={`audio-player-body theme-${currentTheme}`}>
        {coverImage && (
          <div
            className="audio-cover-ambient"
            style={{ backgroundImage: `url(${coverImage})` }}
            aria-hidden="true"
          />
        )}
        <div className={`audio-ambient-bg ${isPlaying ? 'active' : ''}`} />

        {osdMessage && !isMiniMode && (
          <div className="player-osd-pill" role="status" aria-live="polite">
            {osdMessage}
          </div>
        )}

        {hasError ? (
          <div className="player-error-card" role="alert">
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span className="player-error-title">{labels.audioErrorTitle}</span>
            <span className="player-error-desc">{labels.audioErrorDesc}</span>
            <div className="player-error-actions">
              {playbackMode !== 'transcode' && (
                <button
                  type="button"
                  className="player-error-btn primary"
                  onClick={e => {
                    e.stopPropagation()
                    setHasError(false)
                    onRetryTranscode()
                  }}
                >
                  <RefreshCw size={15} />
                  <span>{labels.retryTranscode}</span>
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
                <span>{labels.openExternal}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="audio-center-stage">
            <div ref={recordRef} className="audio-record-motion">
              <div className={`vinyl-record ${isPlaying ? 'is-spinning' : ''}`}>
                {coverImage && <img className="audio-cover-image" src={coverImage} alt="" />}
                <div className="vinyl-groove vinyl-groove-1" />
                <div className="vinyl-groove vinyl-groove-2" />
                <div className="vinyl-groove vinyl-groove-3" />
                <div className="vinyl-groove vinyl-groove-4" />
                <div className="vinyl-label" />
              </div>
            </div>
            {!isMiniMode && (
              <div className="audio-stage-meta">
                {title && (
                  <h3 className="audio-stage-title" dir="auto" title={title}>
                    {title}
                  </h3>
                )}
                {audioMetaPill && (
                  <span className="audio-quality-pill" dir="ltr">
                    {audioMetaPill}
                    {equalizer.enabled ? ' · EQ' : ''}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mini-player-controls" dir="ltr" role="group" aria-label={labels.mini}>
        <button
          type="button"
          className="mini-control-btn mini-play"
          disabled={isClosing}
          onClick={e => {
            e.stopPropagation()
            togglePlay()
          }}
          aria-label={isPlaying ? labels.pause : labels.play}
          title={isPlaying ? labels.pause : labels.play}
        >
          {isPlaying ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <div className="mini-volume-group">
          <button
            type="button"
            className="mini-control-btn mini-mute"
            disabled={isClosing}
            onClick={toggleMute}
            aria-label={isMuted || volume === 0 ? labels.unmute : labels.mute}
            aria-pressed={isMuted || volume === 0}
            title={isMuted || volume === 0 ? labels.unmute : labels.mute}
          >
            {isMuted || volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <input
            className="mini-volume-slider"
            type="range"
            min={0}
            max={maxVolume}
            step={0.01}
            value={isMuted ? 0 : volume}
            disabled={isClosing}
            onChange={onVolumeChange}
            aria-label={labels.volume}
            aria-valuetext={`${Math.round((isMuted ? 0 : volume) * 100)}%`}
            title={`${labels.volume}: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
            style={
              {
                '--volume': `${Math.min(100, ((isMuted ? 0 : volume) / maxVolume) * 100)}%`,
              } as React.CSSProperties
            }
          />
        </div>
        <button
          type="button"
          className="mini-control-btn mini-expand"
          disabled={isClosing}
          onClick={e => {
            e.stopPropagation()
            changeMode()
          }}
          aria-label={labels.expand}
          title={labels.expand}
        >
          <Maximize size={20} />
        </button>
        <button
          type="button"
          className="mini-control-btn close"
          disabled={isClosing}
          onClick={e => {
            e.stopPropagation()
            closeMini()
          }}
          aria-label={labels.close}
          title={labels.close}
        >
          <X size={20} />
        </button>
      </div>

      <div className="audio-visualizer-strip">
        <canvas ref={canvasRef} className="audio-visualizer" width={800} height={84} />
      </div>

      <div
        className="player-footer"
        style={{
          opacity: footerVisible ? 1 : 0,
          pointerEvents: footerVisible ? 'auto' : 'none',
        }}
        onClick={e => e.stopPropagation()}
      >
        <PlayerControls
          artworkControl={artworkControl}
          mediaRef={mediaRef}
          mediaType="audio"
          isPlaying={isPlaying}
          duration={duration}
          streamStartOffset={streamStartOffset}
          volume={volume}
          maxVolume={maxVolume}
          isMuted={isMuted}
          playbackSpeed={playbackSpeed}
          showSettings={showSettings}
          equalizer={equalizer}
          onEqualizerChange={onEqualizerChange}
          equalizerDisabled={equalizerDisabled}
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
          onOpenExternal={onOpenExternal}
          onMenuOpenChange={setExtraMenuOpen}
          togglePlay={togglePlay}
          onSeek={onSeek}
          onVolumeChange={onVolumeChange}
          toggleMute={toggleMute}
          onSpeedChange={onSpeedChange}
          toggleSettings={toggleSettings}
          onCloseSettings={onCloseSettings}
          togglePiP={changeMode}
          currentTheme={currentTheme}
          onToggleTheme={toggleTheme}
        />
      </div>
    </div>
  )
}
