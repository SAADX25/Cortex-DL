// Resolves Pinterest short links (pin.it), validates pin/board URLs, and selects playable preview streams.
import { existsSync } from 'node:fs'
import log from 'electron-log'
import { normalizeAnalysisUrl } from '../../../../Shared/platforms'
import {
  classifyPinterestError,
  isPinterestHost,
  isPinterestShortUrl,
  isPinterestUrl,
  PINTEREST_INVALID_URL_CODE,
  PINTEREST_NETWORK_ERROR_CODE,
  PINTEREST_NO_MEDIA_CODE,
  pinterestBoardRef,
  pinterestPinId,
} from '../../../../Shared/platforms/pinterest'
import { ensureEnginesReady } from '../../engines/engineManager'
import { checkJsRuntime, getJsRuntimeArgs, ytdlpCacheArgs } from '../../engines/ytdlpService'
import { getBinaryPath } from '../../paths'
import { extractAnalysis } from '../../services/analysisService'
import {
  playablePreviewStreams,
  type PreviewExtractionOptions,
  type PreviewStreams,
} from '../../services/thumbnailService'

const SHORT_LINK_TIMEOUT_MS = 10_000
const SHORT_LINK_MAX_HOPS = 6
const SHORT_LINK_CACHE_TTL_MS = 15 * 60 * 1000
const SHORT_LINK_CACHE_MAX = 100

const PINTEREST_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
}

type ShortUrlCacheEntry = { resolved: string; at: number }

const shortUrlCache = new Map<string, ShortUrlCacheEntry>()

export function clearPinterestShortUrlCache(): void {
  shortUrlCache.clear()
}

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true
  return error instanceof Error && (error.name === 'AbortError' || /abort/i.test(error.message))
}

function validateHttpMediaUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null
  try {
    const parsed = new URL(rawUrl)
    if (!['http:', 'https:'].includes(parsed.protocol)) return null
    const expires = Number(parsed.searchParams.get('expire') || parsed.searchParams.get('expires'))
    if (expires > 0 && expires * 1000 <= Date.now()) return null
    return parsed.href
  } catch {
    return null
  }
}

function isValidPinterestMediaTarget(url: string): boolean {
  return pinterestPinId(url) !== null || pinterestBoardRef(url) !== null
}

// Follows pin.it redirect headers manually so we never download /sent/ HTML pages (which return HTTP 500 to non-browsers).
export async function resolvePinterestUrl(
  inputUrl: string,
  signal?: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  signal?.throwIfAborted()
  if (!isPinterestUrl(inputUrl)) throw new Error(PINTEREST_INVALID_URL_CODE)

  const normalized = normalizeAnalysisUrl(inputUrl)
  if (!isPinterestShortUrl(normalized)) {
    if (!isValidPinterestMediaTarget(normalized)) throw new Error(PINTEREST_INVALID_URL_CODE)
    return normalized
  }

  const cached = shortUrlCache.get(normalized)
  if (cached && Date.now() - cached.at < SHORT_LINK_CACHE_TTL_MS) {
    shortUrlCache.delete(normalized)
    shortUrlCache.set(normalized, cached)
    return cached.resolved
  }
  shortUrlCache.delete(normalized)

  let current = normalized
  const controller = new AbortController()
  const onAbort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(
    () => controller.abort(new Error('Pinterest short link timed out')),
    SHORT_LINK_TIMEOUT_MS,
  )

  try {
    for (let hop = 0; hop < SHORT_LINK_MAX_HOPS; hop++) {
      signal?.throwIfAborted()
      const response = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        headers: PINTEREST_HEADERS,
        signal: controller.signal,
      })
      await response.body?.cancel().catch(() => {})

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location')
        if (!location) throw new Error(PINTEREST_INVALID_URL_CODE)
        let nextUrl: URL
        try {
          nextUrl = new URL(location, current)
        } catch {
          throw new Error(PINTEREST_INVALID_URL_CODE)
        }
        if (!['http:', 'https:'].includes(nextUrl.protocol) || !isPinterestHost(nextUrl.hostname)) {
          throw new Error(PINTEREST_INVALID_URL_CODE)
        }
        const candidate = normalizeAnalysisUrl(nextUrl.toString())
        if (isValidPinterestMediaTarget(candidate)) {
          shortUrlCache.set(normalized, { resolved: candidate, at: Date.now() })
          if (shortUrlCache.size > SHORT_LINK_CACHE_MAX) {
            shortUrlCache.delete(shortUrlCache.keys().next().value!)
          }
          return candidate
        }
        if (!isPinterestShortUrl(candidate)) {
          throw new Error(PINTEREST_INVALID_URL_CODE)
        }
        current = candidate
        continue
      }

      throw new Error(PINTEREST_INVALID_URL_CODE)
    }

    throw new Error(PINTEREST_INVALID_URL_CODE)
  } catch (error) {
    if (isAbortError(error, signal) && signal?.aborted) throw signal.reason ?? error
    if (error instanceof Error && error.message === PINTEREST_INVALID_URL_CODE) throw error
    log.warn('[pinterest] Short link resolution failed:', error)
    throw new Error(classifyPinterestError(error) ?? PINTEREST_NETWORK_ERROR_CODE)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', onAbort)
  }
}

type RawYtdlpFormat = Record<string, unknown>

function isChromiumProgressivePinterestMp4(format: RawYtdlpFormat): boolean {
  if (format.has_drm) return false
  if (format.ext !== 'mp4') return false
  if (!['http', 'https'].includes(String(format.protocol ?? ''))) return false
  if (format.vcodec === 'none' || format.acodec === 'none') return false
  const url = validateHttpMediaUrl(format.url)
  if (!url) return false

  const vcodec = typeof format.vcodec === 'string' ? format.vcodec : ''
  const acodec = typeof format.acodec === 'string' ? format.acodec : ''
  const formatId = String(format.format_id ?? '')

  if (vcodec && !/^(?:avc1|avc3|h264)/i.test(vcodec)) return false
  if (acodec && !/^(?:mp4a|aac)/i.test(acodec)) return false
  if (!vcodec && (/hevc|h265|av01|av1|vp9/i.test(formatId) || /hevc/i.test(url))) return false

  return true
}

function isMuxedHlsFormat(format: RawYtdlpFormat): boolean {
  if (format.has_drm) return false
  if (!['m3u8', 'm3u8_native'].includes(String(format.protocol ?? ''))) return false
  if (format.vcodec === 'none' || format.acodec === 'none') return false
  const url = validateHttpMediaUrl(format.url)
  if (!url) return false

  const vcodec = typeof format.vcodec === 'string' ? format.vcodec : ''
  const acodec = typeof format.acodec === 'string' ? format.acodec : ''
  if (vcodec && !/^(?:avc1|avc3|h264|vp09|vp9|vp08|vp8)/i.test(vcodec)) return false
  if (acodec && !/^(?:mp4a|aac|opus|vorbis)/i.test(acodec)) return false
  return true
}

export function selectPinterestPreviewStreams(info: Record<string, unknown>): PreviewStreams {
  const duration =
    typeof info.duration === 'number' && Number.isFinite(info.duration) && info.duration > 0
      ? info.duration
      : undefined
  const formats = Array.isArray(info.formats) ? (info.formats as RawYtdlpFormat[]) : []

  // Prefer Pinterest's progressive H.264 MP4 (e.g. V_720P) because Chromium plays it natively with audio.
  const progressiveMp4s = formats.filter(isChromiumProgressivePinterestMp4).sort((a, b) => {
    const aV720 = String(a.format_id ?? '').toUpperCase() === 'V_720P' ? 1 : 0
    const bV720 = String(b.format_id ?? '').toUpperCase() === 'V_720P' ? 1 : 0
    if (aV720 !== bV720) return bV720 - aV720
    return Number(b.height ?? 0) - Number(a.height ?? 0)
  })
  if (progressiveMp4s[0]) {
    const videoUrl = validateHttpMediaUrl(progressiveMp4s[0].url)
    if (videoUrl) {
      return {
        videoUrl,
        streamType: 'progressive',
        ...(duration !== undefined ? { duration } : {}),
      }
    }
  }

  // Fallback to muxed HLS (preferring <=720p) when no safe progressive H.264 MP4 is present.
  const hlsFormats = formats.filter(isMuxedHlsFormat).sort((a, b) => {
    const aPreferred = Number(a.height ?? 0) <= 720 ? 1 : 0
    const bPreferred = Number(b.height ?? 0) <= 720 ? 1 : 0
    if (aPreferred !== bPreferred) return bPreferred - aPreferred
    return Number(b.height ?? 0) - Number(a.height ?? 0)
  })
  if (hlsFormats[0]) {
    const videoUrl = validateHttpMediaUrl(hlsFormats[0].url)
    if (videoUrl) {
      return {
        videoUrl,
        streamType: 'hls',
        ...(duration !== undefined ? { duration } : {}),
      }
    }
  }

  if (formats.length === 0 && !info.url && !info.requested_formats) {
    throw new Error(PINTEREST_NO_MEDIA_CODE)
  }

  return playablePreviewStreams(info)
}

export async function getPinterestPreviewStreams(
  inputUrl: string,
  options: PreviewExtractionOptions = {},
): Promise<PreviewStreams | null> {
  if (options.isClosed?.()) return null
  const controller = new AbortController()
  const untrack =
    options.track?.(() => controller.abort(new Error('Preview extraction cancelled'))) ?? (() => {})
  try {
    const resolvedUrl = await resolvePinterestUrl(inputUrl, controller.signal)
    if (options.isClosed?.() || controller.signal.aborted) return null

    await ensureEnginesReady(['yt-dlp', 'deno'])
    await checkJsRuntime()
    if (options.isClosed?.() || controller.signal.aborted) return null

    const binary = getBinaryPath('yt-dlp')
    if (!existsSync(binary)) throw new Error('yt-dlp binary not found in the bin directory')

    const stdout = await extractAnalysis(
      binary,
      [
        '--ignore-config',
        '--dump-single-json',
        '--no-playlist',
        '--geo-bypass',
        ...ytdlpCacheArgs(),
        '--force-ipv4',
        '--socket-timeout',
        '15',
        ...getJsRuntimeArgs(),
        resolvedUrl,
      ],
      controller.signal,
      8 * 1024 * 1024,
      30_000,
    )

    const info = JSON.parse(stdout) as Record<string, unknown>
    return selectPinterestPreviewStreams(info)
  } catch (error) {
    if (
      options.isClosed?.() ||
      (error instanceof Error && error.message === 'Preview extraction cancelled')
    ) {
      return null
    }
    log.error('[pinterest] Preview extraction failed:', error)
    const classified = classifyPinterestError(error)
    if (classified) throw new Error(classified)
    throw error
  } finally {
    untrack()
  }
}

export async function getPinterestDirectStreamUrl(
  inputUrl: string,
  options: PreviewExtractionOptions = {},
): Promise<string> {
  const streams = await getPinterestPreviewStreams(inputUrl, options)
  if (!streams?.videoUrl) throw new Error(PINTEREST_NO_MEDIA_CODE)
  return streams.videoUrl
}
