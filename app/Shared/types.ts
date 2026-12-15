// Shared IPC channel names and domain types used by Electron main, preload, and renderer.
import type { AuthSource } from './cookieVault'

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'merging'
  | 'converting'
  | 'pausing'
  | 'paused'
  | 'completed'
  | 'error'
  | 'canceled'

export type DownloadEngine = 'direct' | 'ffmpeg' | 'ytdlp'
export type DownloadPhase =
  DownloadStatus | 'starting' | 'preparing' | 'trimming' | 'validating' | 'finalizing'

export type VideoFormat = 'mp4' | 'mkv' | 'avi' | 'mov' | 'webm' | 'ogv' | 'm4v' | 'gif'
export type AudioFormat = 'mp3' | 'wav' | 'm4a' | 'ogg' | 'flac' | 'aac' | 'opus' | 'wma'
export type TargetFormat = VideoFormat | AudioFormat
export type ThumbnailDataUrl = string

export type TrimSelection = {
  startSeconds: number
  endSeconds: number
  startTime: string
  endTime: string
}

export const VIDEO_FORMATS: VideoFormat[] = [
  'mp4',
  'mkv',
  'avi',
  'mov',
  'webm',
  'ogv',
  'm4v',
  'gif',
]
export const AUDIO_FORMATS: AudioFormat[] = [
  'mp3',
  'wav',
  'm4a',
  'ogg',
  'flac',
  'aac',
  'opus',
  'wma',
]

export const UPDATE_CHANNEL = 'cortexdl:download-updated'
export const PROGRESS_CHANNEL = 'cortexdl:download-progress'
export const STATS_CHANNEL = 'cortexdl:download-stats-updated'

export type DownloadTask = {
  // Records which attempt passed final validation so restart recovery trusts the output file.
  validatedAttemptId?: string
  attemptId?: string
  resumeDirectory?: string
  etag?: string
  lastModified?: string
  // Tracks files promoted by this task so deletion never touches unrelated files.
  ownedFiles?: string[]
  etaSeconds?: number | null
  outputBytes?: number
  id: string
  url: string
  directory: string
  filename: string
  filePath: string
  engine: DownloadEngine
  targetFormat: TargetFormat
  status: DownloadStatus
  phase?: DownloadPhase
  phaseProgress?: number | null
  overallProgress?: number | null
  hasPostProcessing?: boolean
  totalBytes: number | null
  downloadedBytes: number
  speedBytesPerSec: number | null
  errorMessage: string | null
  createdAtMs: number
  updatedAtMs: number
  title?: string
  thumbnail?: string
  username?: string
  password?: string
  speedLimit?: string
  startTime?: string
  endTime?: string
  trimMode?: 'fast' | 'exact'
  convertingPercent?: number
  downloadPercent?: number
  ytdlpFormatId?: string
  authSource?: AuthSource
  fps?: number | string
  isLive?: boolean
  ytdlpExpectedBytes?: number
  ytdlpExpectedStreamCount?: number

  // Per-stream counters so multi-stream yt-dlp downloads (video + audio) aggregate cleanly.
  ytdlpStreams?: Record<string, { downloaded: number; total: number | null }>

  resumeChunks?: { start: number; end: number; downloaded: number; completed: boolean }[]

  supportsRanges?: boolean
}

export type HlsVariant = {
  bandwidth: number | null
  resolution: { width: number; height: number } | null
  url: string
}

export type YtdlpFormat = {
  formatId: string
  vcodec?: string
  acodec?: string
  ext: string
  protocol?: string
  resolution: string
  filesize: number | null
  description: string
  url?: string
  fps?: number
  height?: number
  tbr?: number
}

export type AnalyzeResult =
  | { kind: 'unknown' }
  | { kind: 'direct' }
  | { kind: 'hls-media'; url: string }
  | { kind: 'hls-master'; variants: HlsVariant[] }
  | {
      kind: 'ytdlp'
      preview?: boolean
      title: string
      thumbnail?: string
      formats: YtdlpFormat[]
      views?: number
      likes?: number
      dislikes?: number
      duration?: number
      isLive?: boolean
      wasLive?: boolean
      qualityStatus?: 'restricted' | 'limited' | 'available'
      authSource?: AuthSource
      comments?: { author: string; text: string; likeCount: number }[]
    }
  | {
      kind: 'playlist'
      title: string
      authSource?: AuthSource
      items: { id: string; title: string; url: string; thumbnail?: string }[]
    }

export type JsRuntimeStatus = {
  available: boolean
  name: string
}

export type AppHealthCheck = {
  checkedAt: number
  healthy: boolean
  ytDlp: { available: boolean; version: string }
  ffmpeg: { available: boolean; path: string; version?: string }
  ffprobe?: { available: boolean; version: string; message: string }
  database?: { healthy: boolean }
  mediaServer?: { healthy: boolean }
  updateService?: 'reachable' | 'unavailable'
  build?: { version: string; commit: string }
  jsRuntime: JsRuntimeStatus
  downloadDirectory: { writable: boolean; path: string }
}

export type PlayerSubtitleTrack = {
  label: string
  language: string
  filePath?: string
  isEmbedded?: boolean
  isExternal?: boolean
  streamIndex?: number
  format?: 'vtt' | 'srt' | 'ass' | 'ssa' | 'lrc' | 'embedded'
}

export type PlaybackMode = 'direct' | 'remux' | 'transcode'

export type PlayerAudioTrack = {
  streamIndex: number
  audioIndex: number
  language: string
  label: string
  codec: string
  channels: number
  channelLayout?: string
  sampleRate?: number
  bitrate?: number
  isDefault?: boolean
}

export type PlayerChapter = {
  id: number
  title: string
  startSeconds: number
  endSeconds: number
}

export type PlayerClientCapabilities = {
  hevc?: boolean
  av1?: boolean
  vp9?: boolean
  ac3?: boolean
  eac3?: boolean
}

export type PlayerMediaInfo = {
  container: string
  duration: number | null
  sizeBytes: number | null
  bitrate: number | null
  videoCodec: string | null
  videoProfile: string | null
  width: number | null
  height: number | null
  fps: number | null
  pixelFormat: string | null
  isHdr: boolean
  audioTracks: PlayerAudioTrack[]
  chapters: PlayerChapter[]
  recommendedMode: PlaybackMode
  needsAudioTranscode: boolean
  needsVideoTranscode: boolean
  hwEncoder: string | null
}
