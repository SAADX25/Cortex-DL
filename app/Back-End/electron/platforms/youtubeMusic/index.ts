// YouTube Music backend platform module (shares YouTube yt-dlp throttling/error rules).
import { isYouTubeMusicUrl } from '../../../../Shared/platforms/youtubeMusic'
import type { BackendPlatformHandler } from '../types'
import { YOUTUBE_THROTTLED_RATE, classifyYouTubeDownloadFailure } from '../youtube'

export const youtubeMusicBackendHandler: BackendPlatformHandler = {
  id: 'ytmusic',
  matchesUrl: isYouTubeMusicUrl,
  classifyDownloadFailure: classifyYouTubeDownloadFailure,
  getYtdlpPolicyOverrides: (_url, opts) => ({
    useHttpChunkSize: !opts.trimming,
    throttledRate: !opts.trimming ? YOUTUBE_THROTTLED_RATE : null,
    logYoutubeDiagnostics: true,
  }),
}
