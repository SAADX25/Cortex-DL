// Engine routing heuristics and user-facing IPC error normalization backed by Shared/platforms and Front-End/src/platforms.
import { isYtdlpPlatformUrl } from '../../../Shared/platforms'
import { getErrorText } from '../../../Shared/platforms/youtube'
import {
  pinterestErrorMessage,
  platformErrorMessage,
  threadsErrorMessage,
  youtubeErrorMessage,
  type PlatformErrorMessages,
} from '../platforms/errors'
import { type Translations } from '../translations'

export { pinterestErrorMessage, platformErrorMessage, threadsErrorMessage, youtubeErrorMessage }

export function isYtdlpUrl(url: string): boolean {
  if (isYtdlpPlatformUrl(url)) return true

  // Direct media links bypass yt-dlp; unknown webpage URLs default to yt-dlp extractors.
  if (/\.(mp4|mp3|m4a|webm|mkv|avi|m3u8)(\?|#|$)/i.test(url.toLowerCase())) {
    return false
  }
  return true
}

type ProviderMessages = PlatformErrorMessages & Pick<Translations, 'download_retry_required'>

export function normalizeIpcError(
  error: unknown,
  fallback: string,
  messages: ProviderMessages,
): string {
  const rawMessage = getErrorText(error)
  if (rawMessage.includes('DOWNLOAD_RETRY_REQUIRED')) return messages.download_retry_required
  const platformMessage = platformErrorMessage(error, messages)
  if (platformMessage) return platformMessage

  // Strip Electron's IPC wrapper prefix so the UI displays the underlying reason.
  const cleaned = rawMessage
    .replace(/^Error invoking remote method ['"][^'"]+['"]:\s*/i, '')
    .replace(/^(?:Error|YouTubeAuthRequiredError):\s*/i, '')
    .trim()

  if (!cleaned || /Error invoking remote method/i.test(cleaned)) return fallback
  return cleaned
}
