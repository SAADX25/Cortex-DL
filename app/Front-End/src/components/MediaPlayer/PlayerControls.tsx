// Pro VLC-style playback transport bar: buffered timeline with hover preview/chapters/A-B loop, 200% boost, EQ, audio tracks, and queue.
import React, { useEffect, useRef, useState } from 'react'
import {
  Play,
  Pause,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  Settings2,
  PictureInPicture,
  Palette,
  SkipBack,
  SkipForward,
  RotateCcw,
  RotateCw,
  Repeat,
  Repeat1,
  Camera,
} from 'lucide-react'
import { SubtitleMenu } from './SubtitleMenu'
import { AudioTrackMenu } from './AudioTrackMenu'
import { EqualizerPanel } from './EqualizerPanel'
import { PlayerSettingsMenu, type AbLoopRange } from './PlayerSettingsMenu'
import {
  formatPlayerTime,
  type AspectRatioMode,
  type RepeatMode,
  type SubtitleSize,
} from './playerUtils'
import type { EqualizerState } from './audioEqualizer'
import type { PlayerAudioTrack, PlayerChapter, PlayerSubtitleTrack } from '../../../../Shared/types'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

interface PlayerControlsProps {
  mediaRef: React.RefObject<HTMLVideoElement | HTMLAudioElement | null>
  isPlaying: boolean
  duration: number
  streamStartOffset?: number
  volume: number
  maxVolume?: number
  isMuted: boolean
  playbackSpeed: number
  showSettings: boolean
  mediaType: 'video' | 'audio'
  isFullscreen?: boolean
  subtitles?: PlayerSubtitleTrack[]
  activeSubtitle?: number
  onSubtitleChange?: (index: number) => void
  onSubtitleMenuChange?: (open: boolean) => void
  subtitleDelay?: number
  onSubtitleDelayChange?: (delay: number) => void
  subtitleSize?: SubtitleSize
  onSubtitleSizeChange?: (size: SubtitleSize) => void
  onLoadExternalSubtitle?: () => void
  audioTracks?: PlayerAudioTrack[]
  activeAudioTrack?: number
  onAudioTrackChange?: (index: number) => void
  equalizer?: EqualizerState
  onEqualizerChange?: (next: EqualizerState) => void
  equalizerDisabled?: boolean
  aspectRatio?: AspectRatioMode
  onAspectRatioChange?: (mode: AspectRatioMode) => void
  abLoop?: AbLoopRange
  onSetLoopA?: () => void
  onSetLoopB?: () => void
  onClearLoop?: () => void
  chapters?: PlayerChapter[]
  repeatMode?: RepeatMode
  onCycleRepeat?: () => void
  hasPrevTrack?: boolean
  hasNextTrack?: boolean
  onPrevTrack?: () => void
  onNextTrack?: () => void
  onSkipBy?: (deltaSeconds: number) => void
  onScreenshot?: () => void
  onOpenExternal?: () => void
  onMenuOpenChange?: (open: boolean) => void
  togglePlay: () => void
  onSeek: (time: number) => void
  onVolumeChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  toggleMute: () => void
  onSpeedChange: (speed: number) => void
  toggleSettings: () => void
  onCloseSettings?: () => void
  toggleFullscreen?: () => void
  togglePiP?: () => void
  isFloating?: boolean
  floatingActions?: React.ReactNode
  artworkControl?: React.ReactNode
  currentTheme?: string
  onToggleTheme?: () => void
}

export function PlayerControls({
  mediaRef,
  isPlaying,
  duration,
  streamStartOffset = 0,
  volume,
  maxVolume = 2,
  isMuted,
  playbackSpeed,
  showSettings,
  mediaType,
  isFullscreen,
  subtitles,
  activeSubtitle,
  onSubtitleChange,
  onSubtitleMenuChange,
  subtitleDelay = 0,
  onSubtitleDelayChange,
  subtitleSize = 'md',
  onSubtitleSizeChange,
  onLoadExternalSubtitle,
  audioTracks,
  activeAudioTrack = 0,
  onAudioTrackChange,
  equalizer,
  onEqualizerChange,
  equalizerDisabled,
  aspectRatio = 'contain',
  onAspectRatioChange,
  abLoop,
  onSetLoopA,
  onSetLoopB,
  onClearLoop,
  chapters,
  repeatMode = 'off',
  onCycleRepeat,
  hasPrevTrack,
  hasNextTrack,
  onPrevTrack,
  onNextTrack,
  onSkipBy,
  onScreenshot,
  onOpenExternal,
  onMenuOpenChange,
  togglePlay,
  onSeek,
  onVolumeChange,
  toggleMute,
  onSpeedChange,
  toggleSettings,
  onCloseSettings,
  toggleFullscreen,
  togglePiP,
  isFloating,
  floatingActions,
  artworkControl,
  currentTheme,
  onToggleTheme,
}: PlayerControlsProps) {
  const playerCopy = translations[useLang()].player
  const floatingLabel = isFloating ? playerCopy.returnPlayer : playerCopy.floatingWithSubtitles
  const miniLabel = playerCopy.minimizeAudio
  const progressRef = useRef<HTMLInputElement>(null)
  const bufferedBarRef = useRef<HTMLDivElement>(null)
  const timeDisplayRef = useRef<HTMLSpanElement>(null)
  const [hoverInfo, setHoverInfo] = useState<{
    percent: number
    time: number
    chapter?: string
  } | null>(null)
  const isScrubbingRef = useRef(false)

  useEffect(() => {
    const media = mediaRef.current
    if (!media) return

    const updateTime = () => {
      const realTime = Math.max(0, streamStartOffset + media.currentTime)
      const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0
      if (!isScrubbingRef.current && progressRef.current) {
        progressRef.current.value = realTime.toString()
        const progress = safeDuration > 0 ? Math.min(100, (realTime / safeDuration) * 100) : 0
        progressRef.current.style.setProperty('--progress', `${progress}%`)
      }
      if (bufferedBarRef.current && safeDuration > 0) {
        let bufferedEnd = realTime
        try {
          const ranges = media.buffered
          for (let i = 0; i < ranges.length; i++) {
            const end = streamStartOffset + ranges.end(i)
            if (end > bufferedEnd) bufferedEnd = end
          }
        } catch {
          // Ignore buffered read failures while unloading.
        }
        bufferedBarRef.current.style.width = `${Math.min(100, (bufferedEnd / safeDuration) * 100)}%`
      }
      if (timeDisplayRef.current) {
        timeDisplayRef.current.textContent = `${formatPlayerTime(realTime)} / ${formatPlayerTime(safeDuration)}`
      }
    }

    media.addEventListener('timeupdate', updateTime)
    media.addEventListener('progress', updateTime)
    media.addEventListener('seeked', updateTime)
    updateTime()

    return () => {
      media.removeEventListener('timeupdate', updateTime)
      media.removeEventListener('progress', updateTime)
      media.removeEventListener('seeked', updateTime)
    }
  }, [mediaRef, duration, streamStartOffset])

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = parseFloat(e.target.value)
    if (progressRef.current && duration > 0) {
      progressRef.current.style.setProperty(
        '--progress',
        `${Math.min(100, (next / duration) * 100)}%`,
      )
    }
    if (timeDisplayRef.current) {
      timeDisplayRef.current.textContent = `${formatPlayerTime(next)} / ${formatPlayerTime(duration)}`
    }
    onSeek(next)
  }

  const handleTimelineMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!duration || duration <= 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const time = ratio * duration
    const chapter = chapters?.find(c => time >= c.startSeconds && time <= c.endSeconds)?.title
    setHoverInfo({ percent: ratio * 100, time, chapter })
  }

  const effectiveVol = isMuted ? 0 : volume
  const volPercent = Math.round(effectiveVol * 100)
  const volSliderFill = Math.min(100, (effectiveVol / maxVolume) * 100)
  const isBoosted = !isMuted && volume > 1.005
  const showSubtitleControl =
    Boolean(onSubtitleChange) &&
    ((subtitles && subtitles.length > 0) || Boolean(onLoadExternalSubtitle))

  const repeatTitle =
    repeatMode === 'one'
      ? playerCopy.repeatOne
      : repeatMode === 'all'
        ? playerCopy.repeatAll
        : playerCopy.repeatOff

  const abStartPct =
    abLoop && abLoop.start !== null && duration > 0
      ? Math.max(0, Math.min(100, (abLoop.start / duration) * 100))
      : null
  const abEndPct =
    abLoop && abLoop.end !== null && duration > 0
      ? Math.max(0, Math.min(100, (abLoop.end / duration) * 100))
      : null

  return (
    <>
      <div
        className="progress-container"
        dir="ltr"
        onMouseMove={handleTimelineMove}
        onMouseLeave={() => setHoverInfo(null)}
      >
        <div className="progress-track-decor" aria-hidden="true">
          <div ref={bufferedBarRef} className="progress-buffered" />
          {abStartPct !== null && abEndPct !== null && abEndPct > abStartPct && (
            <div
              className="progress-ab-segment"
              style={{ left: `${abStartPct}%`, width: `${abEndPct - abStartPct}%` }}
            />
          )}
          {abStartPct !== null && (
            <span className="progress-ab-pin" style={{ left: `${abStartPct}%` }} />
          )}
          {abEndPct !== null && (
            <span className="progress-ab-pin" style={{ left: `${abEndPct}%` }} />
          )}
          {duration > 0 &&
            chapters &&
            chapters.length > 1 &&
            chapters.slice(1).map(chapter => {
              const pct = (chapter.startSeconds / duration) * 100
              if (pct <= 0 || pct >= 100) return null
              return (
                <span
                  key={chapter.id}
                  className="progress-chapter-tick"
                  style={{ left: `${pct}%` }}
                />
              )
            })}
        </div>

        {hoverInfo && (
          <div
            className="progress-hover-tooltip"
            style={{ left: `${Math.max(4, Math.min(96, hoverInfo.percent))}%` }}
          >
            <span className="progress-hover-time">{formatPlayerTime(hoverInfo.time)}</span>
            {hoverInfo.chapter && (
              <span className="progress-hover-chapter" dir="auto">
                {hoverInfo.chapter}
              </span>
            )}
          </div>
        )}

        <input
          ref={progressRef}
          type="range"
          className="progress-slider"
          min={0}
          max={duration || 0}
          step={0.1}
          defaultValue={0}
          onPointerDown={() => {
            isScrubbingRef.current = true
          }}
          onPointerUp={() => {
            isScrubbingRef.current = false
          }}
          onChange={handleSeekChange}
        />
      </div>

      <div className="controls-row">
        <div className="controls-left">
          {!isFloating && (hasPrevTrack || hasNextTrack) && onPrevTrack && (
            <button
              type="button"
              className="control-btn transport-skip-btn"
              disabled={!hasPrevTrack}
              onClick={onPrevTrack}
              title={playerCopy.previousTrack}
              aria-label={playerCopy.previousTrack}
            >
              <SkipBack size={18} />
            </button>
          )}

          {!isFloating && onSkipBy && (
            <button
              type="button"
              className="control-btn transport-jump-btn"
              onClick={() => onSkipBy(-10)}
              title={playerCopy.skipBackward}
              aria-label={playerCopy.skipBackward}
            >
              <RotateCcw size={17} />
            </button>
          )}

          <button
            type="button"
            className="control-btn play-btn"
            onClick={togglePlay}
            title={isPlaying ? playerCopy.pause : playerCopy.play}
            aria-label={isPlaying ? playerCopy.pause : playerCopy.play}
          >
            {isPlaying ? <Pause size={22} /> : <Play size={22} />}
          </button>

          {!isFloating && onSkipBy && (
            <button
              type="button"
              className="control-btn transport-jump-btn"
              onClick={() => onSkipBy(10)}
              title={playerCopy.skipForward}
              aria-label={playerCopy.skipForward}
            >
              <RotateCw size={17} />
            </button>
          )}

          {!isFloating && (hasPrevTrack || hasNextTrack) && onNextTrack && (
            <button
              type="button"
              className="control-btn transport-skip-btn"
              disabled={!hasNextTrack}
              onClick={onNextTrack}
              title={playerCopy.nextTrack}
              aria-label={playerCopy.nextTrack}
            >
              <SkipForward size={18} />
            </button>
          )}

          <div className={`volume-group ${isBoosted ? 'is-boosted' : ''}`} dir="ltr">
            <button
              type="button"
              className="control-btn"
              onClick={toggleMute}
              title={isMuted || volume === 0 ? playerCopy.unmute : playerCopy.mute}
              aria-label={isMuted || volume === 0 ? playerCopy.unmute : playerCopy.mute}
            >
              {isMuted || volume === 0 ? (
                <VolumeX size={19} />
              ) : volume < 0.5 ? (
                <Volume1 size={19} />
              ) : (
                <Volume2 size={19} />
              )}
            </button>
            <input
              type="range"
              className={`volume-slider ${isBoosted ? 'boosted' : ''}`}
              min={0}
              max={maxVolume}
              step={0.01}
              value={effectiveVol}
              onChange={onVolumeChange}
              style={{ '--volume': `${volSliderFill}%` } as React.CSSProperties}
              title={`${playerCopy.volume}: ${volPercent}%`}
              aria-label={`${playerCopy.volume}: ${volPercent}%`}
            />
            {!isFloating && (
              <span className={`volume-badge ${isBoosted ? 'boosted' : ''}`}>{volPercent}%</span>
            )}
          </div>

          <span className="time-display" ref={timeDisplayRef} dir="ltr">
            0:00 / {formatPlayerTime(duration)}
          </span>
        </div>

        <div className="controls-right">
          {!isFloating && onCycleRepeat && (
            <button
              type="button"
              className={`control-btn ${repeatMode !== 'off' ? 'active' : ''}`}
              onClick={onCycleRepeat}
              title={repeatTitle}
              aria-label={repeatTitle}
            >
              {repeatMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
            </button>
          )}

          {!isFloating && mediaType === 'video' && onScreenshot && (
            <button
              type="button"
              className="control-btn screenshot-btn"
              onClick={onScreenshot}
              title={playerCopy.screenshot}
              aria-label={playerCopy.screenshot}
            >
              <Camera size={18} />
            </button>
          )}

          {!isFloating &&
            mediaType === 'video' &&
            audioTracks &&
            audioTracks.length > 1 &&
            onAudioTrackChange && (
              <AudioTrackMenu
                tracks={audioTracks}
                activeTrackIndex={activeAudioTrack}
                onChange={onAudioTrackChange}
                onOpenChange={onMenuOpenChange}
              />
            )}

          {!isFloating && equalizer && onEqualizerChange && (
            <EqualizerPanel
              state={equalizer}
              onChange={onEqualizerChange}
              onOpenChange={onMenuOpenChange}
              disabled={equalizerDisabled}
            />
          )}

          {artworkControl}

          {showSubtitleControl && onSubtitleChange && (
            <SubtitleMenu
              tracks={subtitles ?? []}
              active={activeSubtitle ?? -1}
              onChange={onSubtitleChange}
              onOpenChange={onSubtitleMenuChange}
              isFloating={isFloating}
              subtitleDelay={subtitleDelay}
              onSubtitleDelayChange={onSubtitleDelayChange}
              subtitleSize={subtitleSize}
              onSubtitleSizeChange={onSubtitleSizeChange}
              onLoadExternalSubtitle={onLoadExternalSubtitle}
            />
          )}

          <div className="settings-wrapper">
            <button
              type="button"
              className={`control-btn ${showSettings ? 'active' : ''}`}
              onClick={toggleSettings}
              title={playerCopy.settingsTitle}
              aria-label={playerCopy.settingsTitle}
            >
              <Settings2 size={19} />
            </button>
            <PlayerSettingsMenu
              open={showSettings}
              onClose={onCloseSettings ?? toggleSettings}
              mediaType={mediaType}
              playbackSpeed={playbackSpeed}
              onSpeedChange={onSpeedChange}
              aspectRatio={aspectRatio}
              onAspectRatioChange={onAspectRatioChange}
              abLoop={abLoop}
              onSetLoopA={onSetLoopA}
              onSetLoopB={onSetLoopB}
              onClearLoop={onClearLoop}
              chapters={chapters}
              onSeekChapter={onSeek}
              onOpenExternal={onOpenExternal}
            />
          </div>

          {mediaType === 'audio' && onToggleTheme && (
            <button
              type="button"
              className="control-btn"
              onClick={onToggleTheme}
              title={`${playerCopy.themeLabel}: ${currentTheme}`}
              aria-label={`${playerCopy.themeLabel}: ${currentTheme}`}
            >
              <Palette size={19} />
            </button>
          )}

          {togglePiP && (
            <button
              type="button"
              className="control-btn player-floating-toggle"
              onClick={togglePiP}
              aria-pressed={!!isFloating}
              aria-label={mediaType === 'video' ? floatingLabel : miniLabel}
              title={mediaType === 'video' ? floatingLabel : miniLabel}
            >
              <PictureInPicture size={19} />
            </button>
          )}

          {mediaType === 'video' && toggleFullscreen && (
            <button
              type="button"
              className="control-btn"
              onClick={toggleFullscreen}
              title={isFullscreen ? playerCopy.exitFullscreen : playerCopy.fullscreen}
              aria-label={isFullscreen ? playerCopy.exitFullscreen : playerCopy.fullscreen}
            >
              {isFullscreen ? <Minimize size={19} /> : <Maximize size={19} />}
            </button>
          )}
          {isFloating && floatingActions}
        </div>
      </div>
    </>
  )
}
