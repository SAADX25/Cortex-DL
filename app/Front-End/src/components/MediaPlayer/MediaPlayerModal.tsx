// Universal VLC-grade in-app media player: 3-tier Direct/Remux/GPU engine, 10-band EQ, 200% boost, queue, resume, floating PiP, and artwork handoff.
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { VideoPlayerView } from './VideoPlayerView'
import { AudioPlayerView } from './AudioPlayerView'
import { PlayerHeader } from './PlayerHeader'
import { buildMediaUrl, useMediaEndpoint } from '../../lib/mediaEndpoint'
import { clearMediaCanvas, releaseMediaElement, stopPlayerFrame } from './mediaSession'
import { markMediaSession } from './mediaDiagnostics'
import { useAudioVisualizer, useVideoAmbilight, useVideoAudioDsp } from './usePlayerVisuals'
import { usePlayerHotkeys } from './usePlayerHotkeys'
import {
  ASPECT_RATIO_MODES,
  clearResumePosition,
  detectClientCodecCapabilities,
  formatPlayerTime,
  isFastDirectAudioPath,
  isFastDirectVideoPath,
  isGifPath,
  loadResumePosition,
  loadSubtitleSize,
  PLAYBACK_SPEEDS,
  saveResumePosition,
  saveSubtitleSize,
  type AspectRatioMode,
  type RepeatMode,
  type SubtitleSize,
} from './playerUtils'
import { loadEqualizerState, saveEqualizerState, type EqualizerState } from './audioEqualizer'
import type { AbLoopRange } from './PlayerSettingsMenu'
import './MediaPlayer.css'
import type { SubtitlePreview } from '../../../../Shared/localSubtitles'
import { libraryMediaKind } from '../../../../Shared/mediaLibrary'
import type { PlaybackMode, PlayerMediaInfo } from '../../../../Shared/types'
import { createPortal } from 'react-dom'
import { useFloatingPlayer } from './useFloatingPlayer'
import { PlayerArtworkMenu } from './PlayerArtworkMenu'
import ArtworkProgress from '../ArtworkProgress'
import { translations } from '../../translations'
import { useUIStore } from '../../stores/useUIStore'
import { useMediaLibraryStore } from '../../stores/useMediaLibraryStore'
import { useDownloadStore } from '../../stores/downloadStore'

interface MediaPlayerModalProps {
  isOpen: boolean
  filePath: string
  title?: string
  subtitlePreview?: SubtitlePreview
  onClose: () => void
  dir?: 'ltr' | 'rtl'
}

type MediaType = 'video' | 'audio' | 'gif' | 'unknown'

function getMediaType(filePath: string): MediaType {
  if (isGifPath(filePath)) return 'gif'
  return libraryMediaKind(filePath) ?? 'unknown'
}

const normalizeKey = (p: string) => p.replace(/\\/g, '/').toLowerCase()

export default function MediaPlayerModal({
  isOpen,
  filePath,
  title,
  subtitlePreview,
  onClose,
  dir = 'ltr',
}: MediaPlayerModalProps) {
  const mediaType = getMediaType(filePath)
  const isFastDirect =
    mediaType === 'audio'
      ? isFastDirectAudioPath(filePath)
      : mediaType === 'video'
        ? isFastDirectVideoPath(filePath)
        : true

  const [isPlaying, setIsPlaying] = useState(false)
  const [isMiniMode, setIsMiniMode] = useState(false)
  const [currentTheme, setCurrentTheme] = useState('midnight')
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState<number>(() => {
    const saved = localStorage.getItem('cortexdl_media_volume')
    if (saved !== null) {
      const val = parseFloat(saved)
      if (!isNaN(val) && val >= 0 && val <= 2) return val
    }
    return 1
  })
  const [isMuted, setIsMuted] = useState<boolean>(() => {
    return localStorage.getItem('cortexdl_media_muted') === 'true'
  })
  const lastNonZeroVolumeRef = useRef<number>(volume > 0 ? volume : 0.8)
  const volumeRef = useRef<number>(volume)
  volumeRef.current = volume

  const [playbackSpeed, setPlaybackSpeed] = useState(1)
  const [showSettings, setShowSettings] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [isIdle, setIsIdle] = useState(false)
  const [safeMode, setSafeMode] = useState(false)
  const [mediaSuspended, setMediaSuspended] = useState(false)
  const [mediaRevision, setMediaRevision] = useState(0)
  const [artworkMenuOpen, setArtworkMenuOpen] = useState(false)
  const [coverImage, setCoverImage] = useState<string | null>(null)

  // Universal playback engine state.
  const [mediaInfo, setMediaInfo] = useState<PlayerMediaInfo | null>(null)
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('direct')
  const [playbackReady, setPlaybackReady] = useState<boolean>(isFastDirect)
  const [streamStartOffset, setStreamStartOffset] = useState(0)
  const [activeAudioTrack, setActiveAudioTrack] = useState(0)
  const [equalizer, setEqualizer] = useState<EqualizerState>(() => loadEqualizerState())
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>('contain')
  const [subtitleDelay, setSubtitleDelay] = useState(0)
  const [subtitleSize, setSubtitleSize] = useState<SubtitleSize>(() => loadSubtitleSize())
  const [abLoop, setAbLoop] = useState<AbLoopRange>({ start: null, end: null })
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off')
  const [osdMessage, setOsdMessage] = useState<string | null>(null)

  const osdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const streamSeekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastSavedResumeRef = useRef(0)
  const resumeAppliedRef = useRef(false)
  const resumePlaybackRef = useRef<{ time: number; playing: boolean } | null>(null)
  const playbackModeRef = useRef<PlaybackMode>(playbackMode)
  playbackModeRef.current = playbackMode
  const streamStartOffsetRef = useRef(streamStartOffset)
  streamStartOffsetRef.current = streamStartOffset

  const {
    host,
    floatingWindow,
    open: openFloating,
    restore: restoreFloating,
  } = useFloatingPlayer(title || '', dir)
  const [floatingError, setFloatingError] = useState(false)

  const playerCopy = translations[dir === 'rtl' ? 'ar' : 'en'].player

  const showOsd = useCallback((message: string) => {
    setOsdMessage(message)
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current)
    osdTimerRef.current = setTimeout(() => {
      osdTimerRef.current = null
      setOsdMessage(null)
    }, 1400)
  }, [])

  useEffect(
    () => () => {
      if (osdTimerRef.current) clearTimeout(osdTimerRef.current)
      if (streamSeekTimerRef.current) clearTimeout(streamSeekTimerRef.current)
    },
    [],
  )

  useEffect(() => {
    let active = true
    void window.cortexDl
      .getBuildInfo?.()
      .then(info => {
        if (active && info) setSafeMode(info.safeMode)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const mediaEndpoint = useMediaEndpoint()
  const maxVolume = safeMode ? 1 : 2

  useEffect(() => {
    localStorage.setItem('cortexdl_media_volume', volume.toString())
  }, [volume])

  useEffect(() => {
    localStorage.setItem('cortexdl_media_muted', isMuted.toString())
  }, [isMuted])

  const handleEqualizerChange = useCallback((next: EqualizerState) => {
    setEqualizer(next)
    saveEqualizerState(next)
  }, [])

  const handleSubtitleSizeChange = useCallback((next: SubtitleSize) => {
    setSubtitleSize(next)
    saveSubtitleSize(next)
  }, [])

  const hideTimerRef = useRef<NodeJS.Timeout | null>(null)
  const mediaRef = useRef<HTMLVideoElement | HTMLAudioElement | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const ambilightRef = useRef<HTMLCanvasElement>(null)
  const animationFrameRef = useRef<number | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null)
  const audioCleanupRef = useRef<(() => Promise<void>) | null>(null)
  const stopAmbilightRef = useRef<(() => void) | null>(null)
  const sessionClosedRef = useRef(false)
  const sessionIdRef = useRef<string>(crypto.randomUUID())
  const effectGenerationRef = useRef(0)

  // Probe media file once per open to learn exact codecs, duration, chapters, and audio tracks.
  useEffect(() => {
    if (!isOpen || (mediaType !== 'video' && mediaType !== 'audio')) return
    const probeApi = window.cortexDl?.probePlayerMedia
    if (!probeApi) {
      setPlaybackReady(true)
      return
    }
    let cancelled = false
    const caps = detectClientCodecCapabilities()
    void probeApi(filePath, sessionIdRef.current, caps)
      .then(info => {
        if (cancelled || sessionClosedRef.current) return
        if (!info) {
          setPlaybackReady(true)
          return
        }
        setMediaInfo(info)
        if (info.duration && Number.isFinite(info.duration) && info.duration > 0) {
          setDuration(prev => (prev > 0 && Number.isFinite(prev) ? prev : info.duration!))
        }
        const defaultTrack = info.audioTracks.find(t => t.isDefault) ?? info.audioTracks[0]
        if (defaultTrack) setActiveAudioTrack(defaultTrack.audioIndex)

        if (info.recommendedMode !== playbackModeRef.current) {
          const el = mediaRef.current
          const currentPos = el ? streamStartOffsetRef.current + el.currentTime : 0
          const wasPlaying = Boolean(el && !el.paused && !el.ended)
          if (currentPos > 0.25 || wasPlaying) {
            resumePlaybackRef.current = { time: currentPos, playing: wasPlaying }
          }
          if (info.recommendedMode !== 'direct' && currentPos > 0.25) {
            setStreamStartOffset(currentPos)
          }
          setPlaybackMode(info.recommendedMode)
        }
        setPlaybackReady(true)
      })
      .catch(() => {
        if (!cancelled) setPlaybackReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [filePath, isOpen, mediaType])

  // Build ordered playlist queue from Media Library or Completed Downloads for Next/Prev navigation.
  const libraryItems = useMediaLibraryStore(state => state.items)
  const downloadTasks = useDownloadStore(state => state.tasks)
  const queue = useMemo(() => {
    const currentKey = normalizeKey(filePath)
    const libList = libraryItems
      .filter(item => item.availability === 'available')
      .map(item => ({
        filePath: item.filePath,
        title: item.name.replace(/\.[^.]+$/, ''),
      }))
    if (libList.some(item => normalizeKey(item.filePath) === currentKey)) {
      return libList
    }
    const dlList = Array.from(downloadTasks.values())
      .filter(
        task =>
          task.status === 'completed' && task.filePath && getMediaType(task.filePath) !== 'unknown',
      )
      .map(task => ({
        filePath: task.filePath,
        title: task.title || task.filename?.replace(/\.[^.]+$/, '') || '',
      }))
    if (dlList.some(item => normalizeKey(item.filePath) === currentKey)) {
      return dlList
    }
    return []
  }, [filePath, libraryItems, downloadTasks])

  const currentQueueIndex = useMemo(
    () => queue.findIndex(item => normalizeKey(item.filePath) === normalizeKey(filePath)),
    [queue, filePath],
  )
  const hasPrevTrack = currentQueueIndex > 0 || (repeatMode === 'all' && queue.length > 1)
  const hasNextTrack =
    (currentQueueIndex >= 0 && currentQueueIndex < queue.length - 1) ||
    (repeatMode === 'all' && queue.length > 1)

  const openQueueIndex = useCallback(
    (index: number) => {
      if (queue.length === 0) return
      const target = queue[(index + queue.length) % queue.length]
      if (!target) return
      useUIStore.getState().setMediaPlayerFile({ filePath: target.filePath, title: target.title })
    },
    [queue],
  )

  const handleNextTrack = useCallback(() => {
    if (!hasNextTrack || currentQueueIndex < 0) return
    openQueueIndex(currentQueueIndex + 1)
  }, [hasNextTrack, currentQueueIndex, openQueueIndex])

  const handlePrevTrack = useCallback(() => {
    if (!hasPrevTrack || currentQueueIndex < 0) return
    openQueueIndex(currentQueueIndex - 1)
  }, [hasPrevTrack, currentQueueIndex, openQueueIndex])

  const selectedAudioMeta = mediaInfo?.audioTracks.find(t => t.audioIndex === activeAudioTrack)
  const copyAudioForStream =
    mediaType === 'video' &&
    Boolean(
      selectedAudioMeta &&
      ['aac', 'mp3'].includes(selectedAudioMeta.codec) &&
      selectedAudioMeta.channels <= 2,
    )

  const fileUrl =
    mediaSuspended || !playbackReady
      ? ''
      : playbackMode === 'direct'
        ? buildMediaUrl(filePath, mediaEndpoint, {
            session: sessionIdRef.current,
            revision: mediaRevision,
          })
        : buildMediaUrl(filePath, mediaEndpoint, {
            session: sessionIdRef.current,
            revision: mediaRevision,
            mode: playbackMode,
            kind: mediaType === 'audio' ? 'audio' : 'video',
            start: streamStartOffset > 0.05 ? Number(streamStartOffset.toFixed(3)) : 0,
            audioTrack: activeAudioTrack,
            copyAudio: copyAudioForStream ? 1 : 0,
          })

  const displayTitle = title || ''

  const isMiniModeRef = useRef(isMiniMode)
  isMiniModeRef.current = isMiniMode

  const toggleMiniMode = () => {
    clearHideTimer()
    setShowControls(true)
    setIsIdle(false)
    setShowSettings(false)
    setIsMiniMode(prev => !prev)
    startHideTimer()
  }

  const toggleTheme = () => {
    const themes = ['midnight', 'crimson', 'emerald', 'onyx']
    setCurrentTheme(prev => {
      const idx = themes.indexOf(prev)
      return themes[(idx + 1) % themes.length]
    })
  }

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }, [])

  const startHideTimer = useCallback(() => {
    clearHideTimer()
    hideTimerRef.current = setTimeout(() => {
      setShowControls(false)
      setIsIdle(true)
      setShowSettings(false)
    }, 2400)
  }, [clearHideTimer])

  useAudioVisualizer({
    isOpen,
    mediaType,
    safeMode,
    filePath,
    currentTheme,
    volume,
    isMuted,
    equalizer,
    audioRef,
    canvasRef,
    isMiniModeRef,
    sessionClosedRef,
    animationFrameRef,
    audioContextRef,
    analyserRef,
    sourceRef,
    audioCleanupRef,
  })

  useVideoAudioDsp({
    isOpen,
    mediaType,
    safeMode,
    volume,
    isMuted,
    equalizer,
    videoRef,
    sessionClosedRef,
    audioContextRef,
    audioCleanupRef,
  })

  const getEffectiveDuration = useCallback((): number => {
    const el = mediaRef.current
    if (
      playbackModeRef.current === 'direct' &&
      el &&
      Number.isFinite(el.duration) &&
      el.duration > 0
    ) {
      return el.duration
    }
    if (mediaInfo?.duration && Number.isFinite(mediaInfo.duration) && mediaInfo.duration > 0) {
      return mediaInfo.duration
    }
    if (el && Number.isFinite(el.duration) && el.duration > 0) return el.duration
    return duration
  }, [duration, mediaInfo?.duration])

  const getCurrentRealTime = useCallback((): number => {
    const el = mediaRef.current
    if (!el) return streamStartOffsetRef.current
    return Math.max(0, streamStartOffsetRef.current + el.currentTime)
  }, [])

  const togglePlay = useCallback(() => {
    const media = mediaRef.current
    if (!media || sessionClosedRef.current || mediaSuspended) return
    if (!media.paused) {
      media.pause()
      setIsPlaying(false)
    } else {
      if (audioContextRef.current?.state === 'suspended') {
        void audioContextRef.current.resume().catch(() => {})
      }
      void media
        .play()
        .then(() => {
          if (!sessionClosedRef.current) setIsPlaying(true)
        })
        .catch(error => {
          if (!sessionClosedRef.current) setIsPlaying(false)
          if (error?.name !== 'AbortError' && !sessionClosedRef.current) console.error(error)
        })
    }
  }, [mediaSuspended])

  const handleSeek = useCallback(
    (rawTarget: number) => {
      if (mediaSuspended || sessionClosedRef.current) return
      const total = getEffectiveDuration()
      const target =
        Number.isFinite(total) && total > 0
          ? Math.max(0, Math.min(rawTarget, Math.max(0, total - 0.1)))
          : Math.max(0, rawTarget)

      if (playbackModeRef.current === 'direct') {
        if (mediaRef.current) mediaRef.current.currentTime = target
        return
      }

      // Live remux/transcode seek: coalesce rapid scrubs and restart FFmpeg cleanly at -ss target.
      const wasPlaying = Boolean(mediaRef.current && !mediaRef.current.paused) || isPlaying
      if (streamSeekTimerRef.current) clearTimeout(streamSeekTimerRef.current)
      streamSeekTimerRef.current = setTimeout(() => {
        streamSeekTimerRef.current = null
        if (sessionClosedRef.current) return
        resumePlaybackRef.current = { time: 0, playing: wasPlaying }
        setStreamStartOffset(target)
      }, 110)
    },
    [getEffectiveDuration, isPlaying, mediaSuspended],
  )

  const seekBy = useCallback(
    (deltaSeconds: number) => {
      const next = Math.max(0, getCurrentRealTime() + deltaSeconds)
      handleSeek(next)
      showOsd(`${deltaSeconds > 0 ? '+' : ''}${deltaSeconds}s`)
    },
    [getCurrentRealTime, handleSeek, showOsd],
  )

  const handleAudioTrackChange = useCallback(
    (audioIndex: number) => {
      if (audioIndex === activeAudioTrack) return
      const currentPos = getCurrentRealTime()
      const wasPlaying = Boolean(mediaRef.current && !mediaRef.current.paused) || isPlaying
      setActiveAudioTrack(audioIndex)
      resumePlaybackRef.current = { time: 0, playing: wasPlaying }
      setStreamStartOffset(currentPos)
      // Multi-audio track switching routes through lossless video remux so the chosen stream plays cleanly.
      if (playbackModeRef.current === 'direct') {
        setPlaybackMode('remux')
      }
      const track = mediaInfo?.audioTracks.find(t => t.audioIndex === audioIndex)
      if (track) showOsd(track.label)
    },
    [activeAudioTrack, getCurrentRealTime, isPlaying, mediaInfo?.audioTracks, showOsd],
  )

  const handlePlaybackError = useCallback(
    (_code: number | undefined): boolean => {
      const currentPos = getCurrentRealTime()
      const wasPlaying = isPlaying
      if (playbackModeRef.current === 'direct') {
        const nextMode: PlaybackMode = mediaType === 'video' ? 'remux' : 'transcode'
        resumePlaybackRef.current = { time: 0, playing: wasPlaying }
        setStreamStartOffset(currentPos)
        setPlaybackMode(nextMode)
        showOsd(nextMode === 'remux' ? playerCopy.modeRemux : playerCopy.modeTranscode)
        return true
      }
      if (playbackModeRef.current === 'remux') {
        resumePlaybackRef.current = { time: 0, playing: wasPlaying }
        setStreamStartOffset(currentPos)
        setPlaybackMode('transcode')
        showOsd(mediaInfo?.hwEncoder ? playerCopy.modeGpuTranscode : playerCopy.modeTranscode)
        return true
      }
      return false
    },
    [getCurrentRealTime, isPlaying, mediaInfo?.hwEncoder, mediaType, playerCopy, showOsd],
  )

  const handleRetryTranscode = useCallback(() => {
    const currentPos = getCurrentRealTime()
    resumePlaybackRef.current = { time: 0, playing: true }
    setStreamStartOffset(currentPos)
    setPlaybackMode('transcode')
    setMediaRevision(r => r + 1)
  }, [getCurrentRealTime])

  const handleOpenExternal = useCallback(() => {
    void window.cortexDl?.openFile?.(filePath).catch(() => {})
  }, [filePath])

  const suspendForArtwork = async () => {
    const media = mediaRef.current
    if (!media || sessionClosedRef.current) throw new Error('MEDIA_LIBRARY_ARTWORK_PLAYING')
    const position = {
      time: streamStartOffsetRef.current + media.currentTime,
      playing: !media.paused && !media.ended,
    }
    setMediaSuspended(true)
    releaseMediaElement(media)
    const oldSession = sessionIdRef.current
    const reload = () => {
      if (sessionClosedRef.current) return
      sessionIdRef.current = crypto.randomUUID()
      markMediaSession(oldSession, false)
      markMediaSession(sessionIdRef.current, true)
      if (playbackModeRef.current === 'direct') {
        resumePlaybackRef.current = position
      } else {
        setStreamStartOffset(position.time)
        resumePlaybackRef.current = { time: 0, playing: position.playing }
      }
      setMediaSuspended(false)
      setMediaRevision(revision => revision + 1)
    }
    try {
      await window.cortexDl.closeMediaSession(oldSession)
    } catch (error) {
      reload()
      throw error
    }
    return reload
  }

  const releasePlayerSession = useCallback(
    (captured?: {
      video: HTMLVideoElement | null
      audio: HTMLAudioElement | null
      ambilight: HTMLCanvasElement | null
      visualizer: HTMLCanvasElement | null
    }): Promise<void> => {
      if (sessionClosedRef.current) return Promise.resolve()
      sessionClosedRef.current = true
      const video = captured?.video ?? videoRef.current
      const audio = captured?.audio ?? audioRef.current
      const activeEl = video ?? audio
      if (mediaType === 'video' && activeEl) {
        saveResumePosition(
          filePath,
          streamStartOffsetRef.current + activeEl.currentTime,
          mediaInfo?.duration || activeEl.duration,
        )
      }
      clearHideTimer()
      stopAmbilightRef.current?.()
      stopAmbilightRef.current = null
      stopPlayerFrame(animationFrameRef.current)
      animationFrameRef.current = null
      if (document.pictureInPictureElement === video)
        void document.exitPictureInPicture().catch(() => {})
      if (document.fullscreenElement === containerRef.current)
        void document.exitFullscreen().catch(() => {})
      const audioClose = audioCleanupRef.current?.() ?? Promise.resolve()
      releaseMediaElement(video)
      releaseMediaElement(audio)
      clearMediaCanvas(captured?.ambilight ?? ambilightRef.current)
      clearMediaCanvas(captured?.visualizer ?? canvasRef.current)
      mediaRef.current = null
      markMediaSession(sessionIdRef.current, false)
      void window.cortexDl.closeMediaSession(sessionIdRef.current).catch(() => {})
      return audioClose
    },
    [clearHideTimer, filePath, mediaInfo?.duration, mediaType],
  )

  const handleClose = useCallback(() => {
    restoreFloating()
    void releasePlayerSession()
    onClose()
  }, [releasePlayerSession, onClose, restoreFloating])

  const toggleMute = useCallback(() => {
    if (isMuted || volume === 0) {
      if (volume === 0) {
        setVolume(lastNonZeroVolumeRef.current > 0.02 ? lastNonZeroVolumeRef.current : 0.8)
      }
      setIsMuted(false)
      showOsd(`${Math.round((volume === 0 ? lastNonZeroVolumeRef.current || 0.8 : volume) * 100)}%`)
      return
    }
    if (volume > 0) lastNonZeroVolumeRef.current = volume
    setIsMuted(true)
    showOsd(playerCopy.mute)
  }, [isMuted, playerCopy.mute, showOsd, volume])

  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else {
      void containerRef.current.requestFullscreen().catch(() => {})
    }
  }, [])

  const handleSpeedChange = useCallback(
    (speed: number) => {
      setPlaybackSpeed(speed)
      setShowSettings(false)
      showOsd(`${speed}x`)
    },
    [showOsd],
  )

  const changeSpeedBy = useCallback(
    (direction: 1 | -1 | 0) => {
      if (direction === 0) {
        setPlaybackSpeed(1)
        showOsd('1x')
        return
      }
      setPlaybackSpeed(prev => {
        const idx = PLAYBACK_SPEEDS.findIndex(s => s >= prev)
        const currentIdx = idx === -1 ? PLAYBACK_SPEEDS.length - 1 : idx
        const next =
          PLAYBACK_SPEEDS[Math.max(0, Math.min(PLAYBACK_SPEEDS.length - 1, currentIdx + direction))]
        showOsd(`${next}x`)
        return next
      })
    },
    [showOsd],
  )

  const stepFrame = useCallback(
    (direction: 1 | -1) => {
      const video = videoRef.current
      if (!video || playbackModeRef.current !== 'direct') return
      video.pause()
      setIsPlaying(false)
      const fps = mediaInfo?.fps && mediaInfo.fps > 0 ? mediaInfo.fps : 30
      const step = 1 / fps
      video.currentTime = Math.max(0, video.currentTime + direction * step)
      showOsd(direction > 0 ? '+1 frame' : '-1 frame')
    },
    [mediaInfo?.fps, showOsd],
  )

  const cycleAspectRatio = useCallback(() => {
    setAspectRatio(prev => {
      const next =
        ASPECT_RATIO_MODES[(ASPECT_RATIO_MODES.indexOf(prev) + 1) % ASPECT_RATIO_MODES.length]
      const label =
        next === 'contain'
          ? playerCopy.aspectContain
          : next === 'cover'
            ? playerCopy.aspectCover
            : next === 'fill'
              ? playerCopy.aspectFill
              : next
      showOsd(`${playerCopy.aspectTitle}: ${label}`)
      return next
    })
  }, [playerCopy, showOsd])

  const adjustSubtitleDelay = useCallback(
    (delta: number) => {
      setSubtitleDelay(prev => {
        const next = Math.max(-10, Math.min(10, Number((prev + delta).toFixed(1))))
        showOsd(`${playerCopy.subtitlesDelay}: ${next > 0 ? `+${next}s` : `${next}s`}`)
        return next
      })
    },
    [playerCopy.subtitlesDelay, showOsd],
  )

  const captureScreenshot = useCallback(async () => {
    const video = videoRef.current
    const saveApi = window.cortexDl?.savePlayerScreenshot
    if (!video || !saveApi || video.videoWidth <= 0 || video.videoHeight <= 0) return
    try {
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/png')
      canvas.width = 0
      canvas.height = 0
      await saveApi(dataUrl, displayTitle || 'cortex-frame')
      showOsd(playerCopy.screenshotSaved)
    } catch {
      showOsd(playerCopy.screenshotFailed)
    }
  }, [displayTitle, playerCopy.screenshotFailed, playerCopy.screenshotSaved, showOsd])

  const cycleRepeat = useCallback(() => {
    setRepeatMode(prev => {
      const next: RepeatMode = prev === 'off' ? 'one' : prev === 'one' ? 'all' : 'off'
      showOsd(
        next === 'one'
          ? playerCopy.repeatOne
          : next === 'all'
            ? playerCopy.repeatAll
            : playerCopy.repeatOff,
      )
      return next
    })
  }, [playerCopy, showOsd])

  const handleWheelVolume = useCallback(
    (deltaY: number) => {
      const step = deltaY < 0 ? 0.05 : -0.05
      setVolume(prev => {
        const next = Math.max(0, Math.min(maxVolume, Number((prev + step).toFixed(2))))
        if (next > 0) {
          lastNonZeroVolumeRef.current = next
          setIsMuted(false)
        } else {
          setIsMuted(true)
        }
        showOsd(`${Math.round(next * 100)}%`)
        return next
      })
    },
    [maxVolume, showOsd],
  )

  const handleSetLoopA = useCallback(() => {
    const now = getCurrentRealTime()
    setAbLoop(prev => ({
      start: now,
      end: prev.end !== null && prev.end <= now ? null : prev.end,
    }))
    showOsd(`A: ${formatPlayerTime(now)}`)
  }, [getCurrentRealTime, showOsd])

  const handleSetLoopB = useCallback(() => {
    const now = getCurrentRealTime()
    setAbLoop(prev => {
      if (prev.start !== null && now <= prev.start) return prev
      return { start: prev.start ?? 0, end: now }
    })
    showOsd(`B: ${formatPlayerTime(now)}`)
  }, [getCurrentRealTime, showOsd])

  const handleClearLoop = useCallback(() => {
    setAbLoop({ start: null, end: null })
    showOsd(playerCopy.abLoopClear)
  }, [playerCopy.abLoopClear, showOsd])

  usePlayerHotkeys({
    isOpen,
    floatingWindow,
    mediaSuspended,
    isFullscreen,
    mediaType,
    volumeRef,
    lastNonZeroVolumeRef,
    maxVolume,
    setVolume,
    setIsMuted,
    handleClose,
    togglePlay,
    toggleMute,
    toggleFullscreen,
    seekBy,
    stepFrame,
    changeSpeedBy,
    cycleAspectRatio,
    adjustSubtitleDelay,
    captureScreenshot,
    onNextTrack: handleNextTrack,
    onPrevTrack: handlePrevTrack,
    onCycleRepeat: cycleRepeat,
    onVolumeFeedback: vol => showOsd(`${Math.round(vol * 100)}%`),
  })

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', handler)
    return () => document.removeEventListener('fullscreenchange', handler)
  }, [])

  useEffect(() => {
    markMediaSession(sessionIdRef.current, true)
    const generationRef = effectGenerationRef
    const generation = ++generationRef.current
    const captured = {
      video: videoRef.current,
      audio: audioRef.current,
      ambilight: ambilightRef.current,
      visualizer: canvasRef.current,
    }
    return () => {
      queueMicrotask(() => {
        if (generationRef.current === generation) void releasePlayerSession(captured)
      })
    }
  }, [releasePlayerSession])

  useEffect(() => {
    mediaRef.current = mediaType === 'video' ? videoRef.current : audioRef.current
  }, [mediaType, filePath, isOpen])

  useEffect(() => {
    const el = mediaRef.current || (mediaType === 'video' ? videoRef.current : audioRef.current)
    if (el) {
      el.muted = isMuted
      el.volume = isMuted ? 0 : Math.min(1, volume)
      el.playbackRate = playbackSpeed
    }
  }, [volume, isMuted, playbackSpeed, filePath, isOpen, mediaType, isPlaying])

  useEffect(() => {
    clearHideTimer()
    startHideTimer()
  }, [isPlaying, clearHideTimer, startHideTimer])

  useVideoAmbilight({
    mediaType,
    safeMode,
    floatingWindow,
    isPlaying,
    videoRef,
    ambilightRef,
    stopAmbilightRef,
  })

  const handleTimeUpdate = useCallback(() => {
    const realTime = getCurrentRealTime()
    if (abLoop.start !== null && abLoop.end !== null && realTime >= abLoop.end) {
      handleSeek(abLoop.start)
      return
    }
    if (mediaType === 'video') {
      const now = Date.now()
      if (now - lastSavedResumeRef.current > 5000) {
        lastSavedResumeRef.current = now
        saveResumePosition(filePath, realTime, getEffectiveDuration())
      }
    }
  }, [
    abLoop.end,
    abLoop.start,
    filePath,
    getCurrentRealTime,
    getEffectiveDuration,
    handleSeek,
    mediaType,
  ])

  const handleLoadedMetadata = () => {
    const el = mediaRef.current || (mediaType === 'video' ? videoRef.current : audioRef.current)
    if (!el) return
    const probedDuration = mediaInfo?.duration
    const resolvedDuration =
      playbackModeRef.current === 'direct' && Number.isFinite(el.duration) && el.duration > 0
        ? el.duration
        : probedDuration && Number.isFinite(probedDuration) && probedDuration > 0
          ? probedDuration
          : Number.isFinite(el.duration) && el.duration > 0
            ? el.duration
            : duration
    if (resolvedDuration > 0) setDuration(resolvedDuration)

    el.muted = isMuted
    el.volume = isMuted ? 0 : Math.min(1, volume)
    el.playbackRate = playbackSpeed

    const resume = resumePlaybackRef.current
    if (resume) {
      resumePlaybackRef.current = null
      if (playbackModeRef.current === 'direct' && resume.time > 0) {
        el.currentTime = Math.min(
          resume.time,
          Number.isFinite(el.duration) ? Math.max(0, el.duration - 0.01) : resume.time,
        )
      }
      if (resume.playing) {
        void audioContextRef.current?.resume().catch(() => {})
        void el.play().catch(() => {})
      }
      return
    }

    // Resume long videos from their saved playback position once on initial load.
    if (!resumeAppliedRef.current && mediaType === 'video' && resolvedDuration >= 60) {
      resumeAppliedRef.current = true
      const savedPos = loadResumePosition(filePath, resolvedDuration)
      if (savedPos !== null) {
        handleSeek(savedPos)
        showOsd(`${playerCopy.resumedAt} ${formatPlayerTime(savedPos)}`)
      }
    }
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const vol = Math.min(maxVolume, parseFloat(e.target.value))
    if (vol > 0) lastNonZeroVolumeRef.current = vol
    setVolume(vol)
    setIsMuted(vol === 0)
  }

  const toggleSettings = () => setShowSettings(prev => !prev)

  const togglePiP = async () => {
    if (!videoRef.current) return
    try {
      setFloatingError(false)
      if (floatingWindow) {
        restoreFloating()
        return
      }
      if (document.fullscreenElement) await document.exitFullscreen()
      if (document.pictureInPictureElement) await document.exitPictureInPicture()
      openFloating()
      handleMouseMove()
    } catch (err) {
      setFloatingError(true)
      console.warn('Floating player failed to start', err)
    }
  }

  const handleMouseMove = () => {
    clearHideTimer()
    setShowControls(true)
    setIsIdle(false)
    startHideTimer()
  }

  const handleMouseLeave = () => {
    if (artworkMenuOpen || showSettings) return
    clearHideTimer()
    setShowControls(false)
    setIsIdle(true)
  }

  const handleEnded = () => {
    clearResumePosition(filePath)
    if (repeatMode === 'one') {
      if (playbackModeRef.current === 'direct' && mediaRef.current) {
        mediaRef.current.currentTime = 0
        void mediaRef.current.play().catch(() => {})
      } else {
        resumePlaybackRef.current = { time: 0, playing: true }
        setStreamStartOffset(0)
        setMediaRevision(r => r + 1)
      }
      return
    }
    if (hasNextTrack && (repeatMode === 'all' || mediaType === 'audio')) {
      handleNextTrack()
      return
    }
    setIsPlaying(false)
    if (playbackModeRef.current === 'direct' && mediaRef.current) {
      mediaRef.current.currentTime = 0
    }
  }

  if (!isOpen) return null

  const artworkControl = (
    <PlayerArtworkMenu
      filePath={filePath}
      suspend={suspendForArtwork}
      onOpenChange={setArtworkMenuOpen}
      onImage={setCoverImage}
    />
  )

  return (
    <>
      {floatingWindow && (
        <div className="floating-player-return" dir={dir} role="status">
          <span>{playerCopy.floatingActive}</span>
          <button onClick={restoreFloating}>{playerCopy.returnPlayer}</button>
          <button onClick={handleClose} aria-label={playerCopy.close}>
            ×
          </button>
        </div>
      )}
      {createPortal(
        <div
          className={`media-player-overlay ${window.cortexDl.customTitleBar && !floatingWindow ? 'below-titlebar' : ''} ${mediaType === 'audio' ? 'audio-player-overlay' : ''} ${isMiniMode ? 'mini-mode-overlay' : ''} ${floatingWindow ? 'floating-player-overlay' : ''}`}
          onClick={e => {
            if (e.target === e.currentTarget && !isMiniMode) handleClose()
          }}
          dir={dir}
        >
          <div
            ref={containerRef}
            className={`media-player-container ${mediaType} ${isIdle && !isMiniMode ? 'idle-hide' : ''} ${isMiniMode ? 'mini-mode-container' : ''}`}
            onMouseMove={isMiniMode ? undefined : handleMouseMove}
            onMouseLeave={isMiniMode ? undefined : handleMouseLeave}
          >
            {mediaType === 'video' && (
              <VideoPlayerView
                artworkControl={artworkControl}
                artworkMenuOpen={artworkMenuOpen}
                mediaEndpoint={mediaEndpoint}
                sessionId={sessionIdRef.current}
                fileUrl={fileUrl}
                title={displayTitle}
                filePath={filePath}
                subtitlePreview={subtitlePreview}
                mediaInfo={mediaInfo}
                playbackMode={playbackMode}
                isPreparingStream={!playbackReady}
                streamStartOffset={streamStartOffset}
                isPlaying={isPlaying}
                duration={duration}
                volume={volume}
                maxVolume={maxVolume}
                isMuted={isMuted}
                playbackSpeed={playbackSpeed}
                showSettings={showSettings}
                isFullscreen={isFullscreen}
                showControls={showControls}
                isFloating={!!floatingWindow}
                aspectRatio={aspectRatio}
                onAspectRatioChange={setAspectRatio}
                subtitleDelay={subtitleDelay}
                onSubtitleDelayChange={setSubtitleDelay}
                subtitleSize={subtitleSize}
                onSubtitleSizeChange={handleSubtitleSizeChange}
                activeAudioTrack={activeAudioTrack}
                onAudioTrackChange={handleAudioTrackChange}
                equalizer={equalizer}
                onEqualizerChange={handleEqualizerChange}
                equalizerDisabled={safeMode}
                abLoop={abLoop}
                onSetLoopA={handleSetLoopA}
                onSetLoopB={handleSetLoopB}
                onClearLoop={handleClearLoop}
                repeatMode={repeatMode}
                onCycleRepeat={cycleRepeat}
                hasPrevTrack={hasPrevTrack}
                hasNextTrack={hasNextTrack}
                onPrevTrack={handlePrevTrack}
                onNextTrack={handleNextTrack}
                onSkipBy={seekBy}
                onScreenshot={captureScreenshot}
                onWheelVolume={handleWheelVolume}
                onPlaybackError={handlePlaybackError}
                onRetryTranscode={handleRetryTranscode}
                onOpenExternal={handleOpenExternal}
                osdMessage={osdMessage}
                videoRef={videoRef}
                mediaRef={mediaRef}
                ambilightRef={ambilightRef}
                togglePlay={togglePlay}
                onSeek={handleSeek}
                onVolumeChange={handleVolumeChange}
                toggleMute={toggleMute}
                onSpeedChange={handleSpeedChange}
                toggleSettings={toggleSettings}
                onCloseSettings={() => setShowSettings(false)}
                toggleFullscreen={toggleFullscreen}
                togglePiP={togglePiP}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onEnded={handleEnded}
                onPlay={() => {
                  if (audioContextRef.current?.state === 'suspended') {
                    void audioContextRef.current.resume().catch(() => {})
                  }
                  setIsPlaying(true)
                }}
                onPause={() => setIsPlaying(false)}
                onClose={handleClose}
              />
            )}

            {mediaType === 'audio' && (
              <AudioPlayerView
                mediaEndpoint={mediaEndpoint}
                sessionId={sessionIdRef.current}
                filePath={filePath}
                subtitlePreview={subtitlePreview}
                subtitleDelay={subtitleDelay}
                onSubtitleDelayChange={setSubtitleDelay}
                artworkControl={artworkControl}
                coverImage={coverImage}
                fileUrl={fileUrl}
                title={displayTitle}
                mediaInfo={mediaInfo}
                playbackMode={playbackMode}
                streamStartOffset={streamStartOffset}
                isPlaying={isPlaying}
                duration={duration}
                volume={volume}
                maxVolume={maxVolume}
                isMuted={isMuted}
                playbackSpeed={playbackSpeed}
                showSettings={showSettings}
                showControls={showControls || artworkMenuOpen}
                equalizer={equalizer}
                onEqualizerChange={handleEqualizerChange}
                equalizerDisabled={safeMode}
                abLoop={abLoop}
                onSetLoopA={handleSetLoopA}
                onSetLoopB={handleSetLoopB}
                onClearLoop={handleClearLoop}
                repeatMode={repeatMode}
                onCycleRepeat={cycleRepeat}
                hasPrevTrack={hasPrevTrack}
                hasNextTrack={hasNextTrack}
                onPrevTrack={handlePrevTrack}
                onNextTrack={handleNextTrack}
                onSkipBy={seekBy}
                onWheelVolume={handleWheelVolume}
                onPlaybackError={handlePlaybackError}
                onRetryTranscode={handleRetryTranscode}
                onOpenExternal={handleOpenExternal}
                osdMessage={osdMessage}
                audioRef={audioRef}
                mediaRef={mediaRef}
                canvasRef={canvasRef}
                togglePlay={togglePlay}
                onSeek={handleSeek}
                onVolumeChange={handleVolumeChange}
                toggleMute={toggleMute}
                onSpeedChange={handleSpeedChange}
                toggleSettings={toggleSettings}
                onCloseSettings={() => setShowSettings(false)}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onEnded={handleEnded}
                onPlay={() => {
                  if (audioContextRef.current?.state === 'suspended') {
                    void audioContextRef.current.resume().catch(() => {})
                  }
                  setIsPlaying(true)
                }}
                onPause={() => setIsPlaying(false)}
                onClose={handleClose}
                isMiniMode={isMiniMode}
                toggleMiniMode={toggleMiniMode}
                currentTheme={currentTheme}
                toggleTheme={toggleTheme}
              />
            )}

            {mediaType === 'gif' && (
              <div className="gif-viewer-stage">
                <PlayerHeader title={displayTitle} visible onClose={handleClose} />
                {fileUrl && <img className="gif-viewer-image" src={fileUrl} alt={displayTitle} />}
              </div>
            )}

            {mediaType === 'unknown' && (
              <div
                className="unsupported-media"
                style={{ color: 'white', textAlign: 'center', marginTop: '20%' }}
              >
                <p>{translations[dir === 'rtl' ? 'ar' : 'en'].unsupported_format}</p>
              </div>
            )}
            {floatingError && (
              <div className="floating-player-error" role="alert">
                {playerCopy.floatingError}
                <button onClick={() => setFloatingError(false)}>×</button>
              </div>
            )}
            {mediaSuspended && (
              <div className="player-artwork-saving" aria-hidden="true">
                <ArtworkProgress />
              </div>
            )}
          </div>
        </div>,
        host,
      )}
    </>
  )
}
