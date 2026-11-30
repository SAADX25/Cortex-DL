// YouTube platform rules: URL matching, video ID extraction, canonicalization, CORS, and error mapping.
import type { PlatformConfig } from './types'

export const YOUTUBE_AUTH_REQUIRED_CODE = 'YOUTUBE_AUTH_REQUIRED'
export const YOUTUBE_RATE_LIMITED_CODE = 'YOUTUBE_RATE_LIMITED'
export const YOUTUBE_BOT_VERIFICATION_CODE = 'YOUTUBE_BOT_VERIFICATION'
export const YOUTUBE_FORMATS_RESTRICTED_CODE = 'YOUTUBE_FORMATS_RESTRICTED'
export const YOUTUBE_PO_TOKEN_REQUIRED_CODE = 'YOUTUBE_PO_TOKEN_REQUIRED'
export const YOUTUBE_NETWORK_ERROR_CODE = 'YOUTUBE_NETWORK_ERROR'

const YOUTUBE_VIDEO_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
])

const SAFE_SINGLE_VIDEO_PARAMS = ['v', 'si', 't', 'start', 'feature', 'app']

export function getErrorText(value: unknown): string {
  if (typeof value === 'string') return value
  if (value instanceof Error) {
    const cause = 'cause' in value ? getErrorText(value.cause) : ''
    return [value.name, value.message, cause].filter(Boolean).join('\n')
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return ['code', 'message', 'stderr', 'stdout']
      .map(key => record[key])
      .filter((item): item is string => typeof item === 'string')
      .join('\n')
  }
  return String(value ?? '')
}

export function youtubeErrorCode(value: unknown): string | null {
  const text = getErrorText(value)

  // Rate limits and network errors take precedence over generic auth/format hints in stderr.
  if (
    /YOUTUBE_RATE_LIMITED|HTTP (?:Error )?429|too many requests|rate[-_\s]?limit(?:ed|ing)?|requests?[^\r\n]{0,40}limit exceeded|temporarily blocked[^\r\n]{0,40}(?:request|traffic|youtube)/i.test(
      text,
    )
  ) {
    return YOUTUBE_RATE_LIMITED_CODE
  }
  if (
    /YOUTUBE_NETWORK_ERROR|Failed to resolve|Name or service not known|Temporary failure in name resolution|Connection (?:reset|refused)|network is unreachable|timed out|TLS|SSL:|certificate verify failed/i.test(
      text,
    )
  )
    return YOUTUBE_NETWORK_ERROR_CODE
  if (/YOUTUBE_BOT_VERIFICATION|not a bot|confirm[^\r\n]*bot|CAPTCHA/i.test(text))
    return YOUTUBE_BOT_VERIFICATION_CODE
  if (
    /YOUTUBE_AUTH_REQUIRED|sign in to confirm|LOGIN_REQUIRED|age[- ]restricted|login required|members.only|private video/i.test(
      text,
    )
  )
    return YOUTUBE_AUTH_REQUIRED_CODE
  if (
    /YOUTUBE_PO_TOKEN_REQUIRED|(?:PO|proof.of.origin) token[^\r\n]*(?:required|not provided|missing)|require[^\r\n]*(?:PO|proof.of.origin) token/i.test(
      text,
    )
  )
    return YOUTUBE_PO_TOKEN_REQUIRED_CODE
  if (
    /YOUTUBE_FORMATS_RESTRICTED|formats have been skipped|only images are available|requested format is not available|DRM protected/i.test(
      text,
    )
  )
    return YOUTUBE_FORMATS_RESTRICTED_CODE
  return null
}

export function isYouTubeAuthRequiredError(value: unknown): boolean {
  return youtubeErrorCode(value) === YOUTUBE_AUTH_REQUIRED_CODE
}

export function isYouTubeUrl(input: string): boolean {
  try {
    const { hostname, protocol } = new URL(input.trim())
    const host = hostname.toLowerCase()
    return (
      ['http:', 'https:'].includes(protocol) &&
      (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com'))
    )
  } catch {
    return false
  }
}

export function youtubeVideoId(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    let id: string | null = null
    if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0]
    else if (YOUTUBE_VIDEO_HOSTS.has(host)) {
      if (url.pathname === '/watch') id = url.searchParams.get('v')
      else id = /^\/(?:shorts|embed|live)\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch {
    return null
  }
}

export function normalizeYouTubeUrl(input: string): string | null {
  try {
    const url = new URL(input.trim())
    const id = youtubeVideoId(input)
    // Only strip tracking params on single-video URLs; keep playlist/radio queries intact.
    if (
      id &&
      Array.from(url.searchParams.keys()).every(key => SAFE_SINGLE_VIDEO_PARAMS.includes(key))
    ) {
      return `https://www.youtube.com/watch?v=${id}`
    }
    return null
  } catch {
    return null
  }
}

export const youtubePlatform: PlatformConfig = {
  id: 'youtube',
  name: 'YouTube',
  homeUrl: 'https://www.youtube.com',
  buttonClass: 'youtube',
  iconSize: 20,
  matchesUrl: isYouTubeUrl,
  normalizeUrl: normalizeYouTubeUrl,
  corsHostPatterns: [/(^|\.)googlevideo\.com$/i, /(^|\.)youtube\.com$/i, /(^|\.)ytimg\.com$/i],
}
