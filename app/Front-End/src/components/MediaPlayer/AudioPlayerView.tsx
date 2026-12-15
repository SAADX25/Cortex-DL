// Pro full & mini-mode audio stage with FLIP vinyl motion, ambient art backdrop, 10-band EQ, 200% boost, and peak-hold 60fps spectrum.
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { PlayerControls } from './PlayerControls'
import { PlayerHeader } from './PlayerHeader'
import { MediaInfoOverlay } from './MediaInfoOverlay'
import {
  Play,
  Pause,
  Maximize,
  Volume2,
  VolumeX,
  X,
  RefreshCw,
  ExternalLink,
  Captions,
} from 'lucide-react'
import type { PlaybackMode, PlayerMediaInfo, PlayerSubtitleTrack } from '../../../../Shared/types'
import type { SubtitlePreview } from '../../../../Shared/localSubtitles'
import { parseTimestampToSeconds } from '../../../../Shared/subtitleCues'
import { buildMediaUrl, type MediaEndpoint } from '../../lib/mediaEndpoint'
import type { EqualizerState } from './audioEqualizer'
import type { AbLoopRange } from './PlayerSettingsMenu'
import { formatBitrate, type RepeatMode } from './playerUtils'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

interface AudioViewProps {
  mediaEndpoint?: MediaEndpoint | null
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
  subtitleDelay?: number
  onSubtitleDelayChange?: (delay: number) => void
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
  subtitlePreview?: SubtitlePreview
}

type LyricLine = { start: number; end: number; text: string; subText?: string }

function splitTextIntoPhrases(text: string): string[] {
  const cleaned = text.replace(/\s+/gu, ' ').trim()
  if (cleaned.length <= 68) return [cleaned]
  // Split at sentence / clause punctuation first so Arabic & English phrases read naturally.
  const pieces = cleaned
    .split(/(?<=[.!?؟؛،,])\s+/u)
    .map(p => p.trim())
    .filter(Boolean)
  const grouped: string[] = []
  let buffer = ''
  for (const part of pieces) {
    if (!buffer) {
      buffer = part
    } else if (buffer.length + 1 + part.length <= 68) {
      buffer += ' ' + part
    } else {
      grouped.push(buffer)
      buffer = part
    }
  }
  if (buffer) grouped.push(buffer)
  // If a single piece without punctuation is still very long, split cleanly on a midpoint space.
  const finalOut: string[] = []
  for (const chunk of grouped) {
    if (chunk.length <= 84) {
      finalOut.push(chunk)
      continue
    }
    const words = chunk.split(' ')
    let line = ''
    for (const w of words) {
      if (line && line.length + 1 + w.length > 58) {
        finalOut.push(line)
        line = w
      } else {
        line = line ? `${line} ${w}` : w
      }
    }
    if (line) finalOut.push(line)
  }
  return finalOut.length ? finalOut : [cleaned]
}

function buildAudioLyricItems(preview?: SubtitlePreview): LyricLine[] {
  if (!preview) return []
  const rawItems: LyricLine[] = []
  const showBilingual = Boolean(preview.bilingual)

  if (Array.isArray(preview.cues) && preview.cues.length > 0) {
    for (const cue of preview.cues) {
      const text = cue.text.replace(/\s+/gu, ' ').trim()
      if (!text || !Number.isFinite(cue.start) || !Number.isFinite(cue.end)) continue
      const orig = cue.original?.replace(/\s+/gu, ' ').trim()
      rawItems.push({
        start: cue.start,
        end: cue.end,
        text,
        subText: showBilingual && orig && orig !== text ? orig : undefined,
      })
    }
  } else if (preview.vtt) {
    const blocks = preview.vtt
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n')
      .split(/\n{2,}/)
    for (const block of blocks) {
      const raw = block
        .split('\n')
        .map(l => l.trim())
        .filter(Boolean)
      const idx = raw.findIndex(l => l.includes('-->'))
      if (idx < 0) continue
      const match =
        /^((?:\d{1,3}:)?\d{1,2}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d{1,3}:)?\d{1,2}:\d{1,2}[.,]\d{1,3})/.exec(
          raw[idx],
        )
      if (!match) continue
      const start = parseTimestampToSeconds(match[1])
      const end = parseTimestampToSeconds(match[2])
      const lines = raw
        .slice(idx + 1)
        .map(l => l.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim())
        .filter(Boolean)
      if (Number.isFinite(start) && Number.isFinite(end) && lines.length) {
        // Only split into primary + secondary lines when lines are genuinely different scripts (e.g. Arabic + Latin bilingual sidecar).
        const hasArabic = (s: string) => /[\u0600-\u06FF]/u.test(s)
        const arLines = lines.filter(hasArabic)
        const nonArLines = lines.filter(l => !hasArabic(l))
        if (arLines.length > 0 && nonArLines.length > 0) {
          rawItems.push({
            start,
            end,
            text: arLines.join(' '),
            subText: nonArLines.join(' '),
          })
        } else {
          rawItems.push({
            start,
            end,
            text: lines.join(' '),
          })
        }
      }
    }
  }

  // Segment overly long multi-sentence Whisper blocks into crisp phrases with proportional timing.
  const expanded: LyricLine[] = []
  for (const item of rawItems) {
    const dur = Math.max(0.2, item.end - item.start)
    if (item.text.length <= 68 || dur < 3.0) {
      expanded.push(item)
      continue
    }
    const phrases = splitTextIntoPhrases(item.text)
    if (phrases.length <= 1) {
      expanded.push(item)
      continue
    }
    const origPhrases = item.subText ? splitTextIntoPhrases(item.subText) : null
    const totalChars = phrases.reduce((sum, p) => sum + Math.max(1, p.length), 0)
    let cursor = item.start
    for (let i = 0; i < phrases.length; i++) {
      const sliceDur = (Math.max(1, phrases[i].length) / totalChars) * dur
      const nextEnd = i === phrases.length - 1 ? item.end : cursor + sliceDur
      expanded.push({
        start: Math.round(cursor * 1000) / 1000,
        end: Math.round(nextEnd * 1000) / 1000,
        text: phrases[i],
        subText: origPhrases?.[i] ?? (i === 0 ? item.subText : undefined),
      })
      cursor = nextEnd
    }
  }
  return expanded
}

export function AudioPlayerView({
  mediaEndpoint = null,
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
  subtitleDelay = 0,
  onSubtitleDelayChange,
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
  subtitlePreview,
}: AudioViewProps) {
  const [hasError, setHasError] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [showMediaInfo, setShowMediaInfo] = useState(false)
  const [extraMenuOpen, setExtraMenuOpen] = useState(false)
  const [activeLyricIndex, setActiveLyricIndex] = useState(-1)
  const [lyricScale, setLyricScale] = useState(1)
  const [subtitles, setSubtitles] = useState<PlayerSubtitleTrack[]>([])
  const [activeSubtitle, setActiveSubtitle] = useState<number>(-1)
  const [loadedVtt, setLoadedVtt] = useState<string>('')
  const subtitleFileRef = useRef<string | null>(null)
  const lang = useLang()
  const labels = translations[lang].player

  // Discover sidecar .lrc / .srt / .vtt / .ass files next to the audio file automatically (Media Library & Downloads).
  useEffect(() => {
    const sameFile = subtitleFileRef.current === filePath
    if (!sameFile) {
      setSubtitles([])
      setActiveSubtitle(-1)
      setLoadedVtt('')
    }
    if (subtitlePreview) {
      setSubtitles([
        {
          label: subtitlePreview.language.toUpperCase(),
          language: subtitlePreview.language,
        },
      ])
      setActiveSubtitle(0)
      subtitleFileRef.current = filePath
      return
    }
    if (filePath && window.cortexDl?.getSubtitles) {
      let cancelled = false
      window.cortexDl
        .getSubtitles(filePath, sessionId)
        .then(subs => {
          if (cancelled) return
          subtitleFileRef.current = filePath
          setSubtitles(prev => {
            const externals = sameFile ? prev.filter(item => item.isExternal) : []
            const merged = [...subs, ...externals]
            if (merged.length > 0) {
              const defaultIndex = merged.findIndex(item => !item.isEmbedded)
              setActiveSubtitle(previous =>
                sameFile && previous >= -1 && previous < merged.length
                  ? previous
                  : defaultIndex >= 0
                    ? defaultIndex
                    : 0,
              )
            } else {
              setActiveSubtitle(-1)
            }
            return merged
          })
        })
        .catch(() => {})
      return () => {
        cancelled = true
      }
    }
  }, [filePath, sessionId, subtitlePreview])

  // Fetch WebVTT content for the active sidecar or externally loaded subtitle/lyrics track.
  useEffect(() => {
    if (subtitlePreview) {
      setLoadedVtt('')
      return
    }
    const track = activeSubtitle >= 0 ? subtitles[activeSubtitle] : undefined
    if (!track?.filePath || !mediaEndpoint) {
      setLoadedVtt('')
      return
    }
    const url = buildMediaUrl(track.filePath, mediaEndpoint, {
      subtitle: 'true',
      session: sessionId,
    })
    if (!url) {
      setLoadedVtt('')
      return
    }
    const controller = new AbortController()
    fetch(url, { signal: controller.signal })
      .then(res => (res.ok ? res.text() : ''))
      .then(text => {
        if (!controller.signal.aborted) setLoadedVtt(text)
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadedVtt('')
      })
    return () => controller.abort()
  }, [activeSubtitle, subtitles, mediaEndpoint, sessionId, subtitlePreview])

  const handleLoadExternalSubtitle = useCallback(async () => {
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
      console.error('[AudioSubtitles] Failed to load external lyrics/subtitle:', error)
    }
  }, [sessionId])

  const effectivePreview = useMemo<SubtitlePreview | undefined>(() => {
    if (activeSubtitle < 0) return undefined
    if (subtitlePreview) return subtitlePreview
    if (!loadedVtt.trim()) return undefined
    const track = subtitles[activeSubtitle]
    return {
      language: track?.language || 'und',
      vtt: loadedVtt,
    }
  }, [activeSubtitle, subtitlePreview, loadedVtt, subtitles])

  const lyricCues = useMemo(() => buildAudioLyricItems(effectivePreview), [effectivePreview])
  const hasLyrics = !isMiniMode && lyricCues.length > 0
  const lyricsScrollRef = useRef<HTMLDivElement>(null)
  const activeLyricRef = useRef<HTMLButtonElement>(null)

  const syncLyricIndex = useCallback(() => {
    if (!lyricCues.length || !audioRef.current) return
    const now = audioRef.current.currentTime + streamStartOffset - subtitleDelay
    let found = -1
    for (let i = 0; i < lyricCues.length; i++) {
      if (now >= lyricCues[i].start && now <= lyricCues[i].end + 0.15) {
        found = i
        break
      }
      if (now > lyricCues[i].end) found = i
    }
    setActiveLyricIndex(prev => (prev === found ? prev : found))
  }, [lyricCues, audioRef, streamStartOffset, subtitleDelay])

  useEffect(() => {
    setActiveLyricIndex(-1)
  }, [effectivePreview])

  useEffect(() => {
    if (!hasLyrics) return
    const container = lyricsScrollRef.current
    const activeEl = activeLyricRef.current
    if (!container || !activeEl) return
    const targetTop = activeEl.offsetTop - container.clientHeight / 2 + activeEl.clientHeight / 2
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }, [activeLyricIndex, hasLyrics])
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
        onTimeUpdate={() => {
          syncLyricIndex()
          onTimeUpdate()
        }}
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

      <div className={`audio-player-body theme-${currentTheme} ${hasLyrics ? 'has-lyrics' : ''}`}>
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
          <div className={`audio-center-stage ${hasLyrics ? 'has-lyrics' : ''}`}>
            <div className="audio-stage-disc">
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
            {hasLyrics && (
              <div
                className="audio-live-lyrics"
                aria-label={translations[lang].subtitles.studio.liveLyricsLabel}
                onClick={e => e.stopPropagation()}
                onWheel={e => e.stopPropagation()}
              >
                <div className="audio-lyrics-toolbar">
                  <span className="audio-lyrics-title">
                    <Captions size={14} aria-hidden="true" />
                    <span>{translations[lang].subtitles.studio.liveLyricsLabel}</span>
                  </span>
                  <div className="audio-lyrics-zoom" dir="ltr">
                    <button
                      type="button"
                      className="audio-lyrics-zoom-btn"
                      disabled={lyricScale <= 0.85}
                      onClick={() =>
                        setLyricScale(s => Math.max(0.85, Math.round((s - 0.15) * 100) / 100))
                      }
                      aria-label="Decrease lyrics size"
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      className="audio-lyrics-zoom-btn"
                      disabled={lyricScale >= 1.45}
                      onClick={() =>
                        setLyricScale(s => Math.min(1.45, Math.round((s + 0.15) * 100) / 100))
                      }
                      aria-label="Increase lyrics size"
                    >
                      A+
                    </button>
                  </div>
                </div>
                <div
                  ref={lyricsScrollRef}
                  className="audio-lyrics-scroll custom-scrollbar"
                  style={{ '--lyric-scale': lyricScale } as React.CSSProperties}
                >
                  {lyricCues.map((cue, idx) => {
                    const currentIdx = activeLyricIndex < 0 ? 0 : activeLyricIndex
                    const isCurrent = idx === currentIdx
                    const stateClass = isCurrent ? 'active' : idx < currentIdx ? 'past' : 'upcoming'
                    return (
                      <button
                        key={`${idx}-${cue.start}`}
                        ref={isCurrent ? activeLyricRef : undefined}
                        type="button"
                        className={`audio-lyric-slot ${stateClass}`}
                        onClick={() => onSeek(cue.start)}
                      >
                        <span dir="auto" className="audio-lyric-main">
                          {cue.text}
                        </span>
                        {cue.subText && (
                          <span dir="auto" className="audio-lyric-sub">
                            {cue.subText}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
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
          subtitles={subtitles}
          activeSubtitle={activeSubtitle}
          onSubtitleChange={setActiveSubtitle}
          onSubtitleMenuChange={setExtraMenuOpen}
          subtitleDelay={subtitleDelay}
          onSubtitleDelayChange={onSubtitleDelayChange}
          onLoadExternalSubtitle={
            typeof window.cortexDl?.selectExternalSubtitle === 'function'
              ? handleLoadExternalSubtitle
              : undefined
          }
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
