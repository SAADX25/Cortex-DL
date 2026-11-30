// YouTube backend platform module: oEmbed preview, Return YouTube Dislike enrichment, error classification, and yt-dlp throttling policy.
import {
  isYouTubeUrl,
  youtubeErrorCode,
  youtubeVideoId,
} from '../../../../Shared/platforms/youtube'
import { fetchBoundedJson } from '../../services/analysisService'
import type { BackendPlatformHandler } from '../types'

export const YOUTUBE_THROTTLED_RATE = '512K'

export function isSingleYouTubeVideoUrl(url: string): boolean {
  const videoId = youtubeVideoId(url)
  if (!videoId) return false
  try {
    return !['list', 'list_id'].some(param => new URL(url).searchParams.has(param))
  } catch {
    return false
  }
}

export function fetchYouTubeOembedPreview(
  url: string,
  signal: AbortSignal,
  onTitle: (title: string) => void,
): Promise<unknown> | null {
  if (!isSingleYouTubeVideoUrl(url)) return null
  return fetchBoundedJson(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
    signal,
  )
    .then(data => {
      if (typeof data.title === 'string') onTitle(data.title)
    })
    .catch(() => {})
}

export function fetchYouTubeDislikes(
  url: string,
  signal: AbortSignal,
  onDislikes: (dislikes: number) => void,
): Promise<unknown> | null {
  const videoId = youtubeVideoId(url)
  if (!videoId) return null
  const base = process.env.RYD_API_URL || 'https://returnyoutubedislikeapi.com/votes?videoId='
  return fetchBoundedJson(`${base}${videoId}`, signal, 2000)
    .then(data => {
      if (typeof data.dislikes === 'number') onDislikes(data.dislikes)
    })
    .catch(() => {})
}

export function classifyYouTubeDownloadFailure(
  _url: string,
  stderrOrError: unknown,
): { kind: 'fatal-error'; message: string } | { kind: 'retryable-error'; message: string } | null {
  const code = youtubeErrorCode(stderrOrError)
  if (code) {
    return {
      kind: code === 'YOUTUBE_NETWORK_ERROR' ? 'retryable-error' : 'fatal-error',
      message: code,
    }
  }
  if (typeof stderrOrError === 'string' && /HTTP (?:Error )?403/i.test(stderrOrError)) {
    return { kind: 'fatal-error', message: 'YOUTUBE_FORMATS_RESTRICTED' }
  }
  return null
}

export const youtubeBackendHandler: BackendPlatformHandler = {
  id: 'youtube',
  matchesUrl: isYouTubeUrl,
  classifyDownloadFailure: classifyYouTubeDownloadFailure,
  getYtdlpPolicyOverrides: (_url, opts) => ({
    // Chunked HTTP requests work around YouTube stream throttling on non-trimmed downloads.
    useHttpChunkSize: !opts.trimming,
    throttledRate: !opts.trimming ? YOUTUBE_THROTTLED_RATE : null,
    logYoutubeDiagnostics: true,
  }),
}
