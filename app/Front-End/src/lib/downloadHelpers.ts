// Engine routing heuristics and user-facing IPC error normalization backed by Shared/platforms and Front-End/src/platforms.
import { isYtdlpPlatformUrl } from '../../../Shared/platforms'
import { getErrorText } from '../../../Shared/platforms/youtube'
import {
  pinterestErrorMessage,
  platformAuthErrorMessage,
  platformErrorMessage,
  threadsErrorMessage,
  youtubeErrorMessage,
  type PlatformErrorMessages,
} from '../platforms/errors'
import { type DownloadPhase, type DownloadTask } from '../../../Shared/types'
import { type Language, translations, type Translations } from '../translations'

export {
  pinterestErrorMessage,
  platformAuthErrorMessage,
  platformErrorMessage,
  threadsErrorMessage,
  youtubeErrorMessage,
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  const precision = unit === 0 ? 0 : value < 10 ? 2 : value < 100 ? 1 : 0
  return `${value.toFixed(precision)} ${units[unit]}`
}

export function formatSpeed(bytesPerSec: number | null, lang: Language): string {
  if (bytesPerSec == null || bytesPerSec <= 0) return '-'
  return `${formatBytes(bytesPerSec)}/${translations[lang].speed_unit}`
}

export function formatEta(remainingSeconds: number, divisor = 1): string {
  if (divisor <= 0 || remainingSeconds <= 0) return '--:--'
  const secs = Math.ceil(remainingSeconds / divisor)
  if (secs > 86400) return '>1d'
  const h = Math.floor(secs / 3600)
  const m = Math.floor((secs % 3600) / 60)
  const s = secs % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatTaskSize(task: DownloadTask, phase: DownloadPhase): string {
  if (task.status === 'completed' && task.outputBytes != null) {
    return formatBytes(task.outputBytes)
  }
  const isActivePhase =
    phase === 'downloading' || phase === 'merging' || phase === 'converting' || phase === 'trimming'
  if (isActivePhase || task.status === 'completed') {
    if (task.totalBytes != null && task.totalBytes > 0) {
      return `${formatBytes(task.downloadedBytes)} / ${formatBytes(task.totalBytes)}`
    }
    if (task.downloadedBytes > 0) {
      return formatBytes(task.downloadedBytes)
    }
  }
  return ''
}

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
