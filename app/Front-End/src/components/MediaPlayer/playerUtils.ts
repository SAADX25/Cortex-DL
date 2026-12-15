// Shared player formatting, codec capability probing, resume history, and display presets.
import type { PlayerClientCapabilities } from '../../../../Shared/types'

export type AspectRatioMode = 'contain' | 'cover' | '16:9' | '4:3' | '21:9' | 'fill'
export type SubtitleSize = 'sm' | 'md' | 'lg' | 'xl'
export type RepeatMode = 'off' | 'one' | 'all'

export const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3] as const
export const ASPECT_RATIO_MODES: readonly AspectRatioMode[] = [
  'contain',
  'cover',
  '16:9',
  '4:3',
  '21:9',
  'fill',
]

const FAST_DIRECT_VIDEO_EXTS = new Set(['mp4', 'm4v', 'webm', 'ogv'])
const FAST_DIRECT_AUDIO_EXTS = new Set(['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac'])

export function isGifPath(filePath: string): boolean {
  return /\.gif$/i.test(filePath)
}

export function isFastDirectVideoPath(filePath: string): boolean {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? ''
  return FAST_DIRECT_VIDEO_EXTS.has(ext)
}

export function isFastDirectAudioPath(filePath: string): boolean {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? ''
  return FAST_DIRECT_AUDIO_EXTS.has(ext)
}

// Formats durations cleanly as M:SS under an hour and H:MM:SS for long videos.
export function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${hours}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`
}

export function formatBitrate(bps: number | null | undefined): string | null {
  if (!bps || !Number.isFinite(bps) || bps <= 0) return null
  if (bps >= 1_000_000) return `${(bps / 1_000_000).toFixed(1)} Mbps`
  return `${Math.round(bps / 1000)} kbps`
}

export function formatFileSize(bytes: number | null | undefined): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / 1024 ** idx).toFixed(idx >= 2 ? 2 : idx === 1 ? 1 : 0)} ${units[idx]}`
}

export function formatAudioChannels(channels?: number): string {
  if (!channels || channels <= 0) return ''
  if (channels === 1) return 'Mono'
  if (channels === 2) return 'Stereo'
  if (channels === 6) return '5.1'
  if (channels === 8) return '7.1'
  return `${channels}ch`
}

let cachedCaps: PlayerClientCapabilities | null = null

export function detectClientCodecCapabilities(): PlayerClientCapabilities {
  if (cachedCaps) return cachedCaps
  if (typeof document === 'undefined') {
    return { hevc: false, av1: true, vp9: true, ac3: false, eac3: false }
  }
  const video = document.createElement('video')
  const check = (mime: string): boolean => {
    try {
      const res = video.canPlayType(mime)
      return res === 'probably' || res === 'maybe'
    } catch {
      return false
    }
  }
  cachedCaps = {
    hevc:
      check('video/mp4; codecs="hvc1.1.6.L120.90"') ||
      check('video/mp4; codecs="hev1.1.6.L120.90"'),
    av1: check('video/mp4; codecs="av01.0.08M.08"'),
    vp9: check('video/webm; codecs="vp9"'),
    ac3: check('audio/mp4; codecs="ac-3"'),
    eac3: check('audio/mp4; codecs="ec-3"'),
  }
  return cachedCaps
}

const RESUME_STORAGE_KEY = 'cortexdl_player_resume_v1'
const RESUME_MAX_ENTRIES = 200

function normalizePathKey(filePath: string): string {
  return filePath.replace(/\\/g, '/').toLowerCase()
}

function readResumeMap(): Record<string, { time: number; updatedAt: number }> {
  try {
    const raw = localStorage.getItem(RESUME_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function loadResumePosition(filePath: string, duration: number): number | null {
  if (!filePath || !Number.isFinite(duration) || duration < 60) return null
  const entry = readResumeMap()[normalizePathKey(filePath)]
  if (!entry || !Number.isFinite(entry.time)) return null
  // Ignore near-start (<5s) or nearly-finished (>95% or <8s left) positions.
  if (entry.time < 5 || entry.time > duration - 8 || entry.time / duration > 0.95) return null
  return entry.time
}

export function saveResumePosition(filePath: string, time: number, duration: number): void {
  if (!filePath || !Number.isFinite(duration) || duration < 60 || !Number.isFinite(time)) return
  try {
    const map = readResumeMap()
    const key = normalizePathKey(filePath)
    if (time < 5 || time > duration - 8 || time / duration > 0.95) {
      if (key in map) {
        delete map[key]
        localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(map))
      }
      return
    }
    map[key] = { time: Math.floor(time), updatedAt: Date.now() }
    const keys = Object.keys(map)
    if (keys.length > RESUME_MAX_ENTRIES) {
      keys
        .sort((a, b) => (map[a]?.updatedAt ?? 0) - (map[b]?.updatedAt ?? 0))
        .slice(0, keys.length - RESUME_MAX_ENTRIES)
        .forEach(oldest => delete map[oldest])
    }
    localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota errors.
  }
}

export function clearResumePosition(filePath: string): void {
  if (!filePath) return
  try {
    const map = readResumeMap()
    const key = normalizePathKey(filePath)
    if (key in map) {
      delete map[key]
      localStorage.setItem(RESUME_STORAGE_KEY, JSON.stringify(map))
    }
  } catch {
    // Ignore storage errors.
  }
}

const SUB_SIZE_KEY = 'cortexdl_player_subtitle_size'

export function loadSubtitleSize(): SubtitleSize {
  try {
    const saved = localStorage.getItem(SUB_SIZE_KEY)
    if (saved === 'sm' || saved === 'md' || saved === 'lg' || saved === 'xl') return saved
  } catch {
    // Ignore storage errors.
  }
  return 'md'
}

export function saveSubtitleSize(size: SubtitleSize): void {
  try {
    localStorage.setItem(SUB_SIZE_KEY, size)
  } catch {
    // Ignore storage errors.
  }
}

export function getVideoAspectStyle(mode: AspectRatioMode): React.CSSProperties {
  switch (mode) {
    case 'cover':
      return { width: '100%', height: '100%', objectFit: 'cover' }
    case 'fill':
      return { width: '100%', height: '100%', objectFit: 'fill' }
    case '16:9':
      return {
        aspectRatio: '16 / 9',
        width: '100%',
        height: 'auto',
        maxHeight: '100%',
        objectFit: 'fill',
      }
    case '4:3':
      return {
        aspectRatio: '4 / 3',
        height: '100%',
        width: 'auto',
        maxWidth: '100%',
        objectFit: 'fill',
      }
    case '21:9':
      return {
        aspectRatio: '21 / 9',
        width: '100%',
        height: 'auto',
        maxHeight: '100%',
        objectFit: 'fill',
      }
    case 'contain':
    default:
      return { objectFit: 'contain' }
  }
}
