// Pinterest platform rules: domain/pin.it matching, pin & board parsing, canonicalization, CORS, and errors.
import type { PlatformConfig } from './types'
import { getErrorText } from './youtube'

export const PINTEREST_NO_MEDIA_CODE = 'PINTEREST_NO_MEDIA'
export const PINTEREST_UNAVAILABLE_CODE = 'PINTEREST_UNAVAILABLE'
export const PINTEREST_INVALID_URL_CODE = 'PINTEREST_INVALID_URL'
export const PINTEREST_NETWORK_ERROR_CODE = 'PINTEREST_NETWORK_ERROR'

const PINTEREST_HOST_RE =
  /^(?:(?:[a-z0-9-]+\.)*pinterest\.(?:com|info|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2})|(?:www\.)?pin\.it)$/i

const PINTEREST_RESERVED_ROOTS = new Set([
  'pin',
  'ideas',
  'search',
  'today',
  'explore',
  'videos',
  'watch',
  'topics',
  'categories',
  'business',
  'settings',
  'login',
  'signup',
  'logout',
  'password',
  'resource',
  'ads',
  'analytics',
  'about',
  'help',
  'legal',
  'privacy',
  'terms',
  'pin-creation-tool',
  'idea-pin-builder',
  'url_shortener',
  'conversions',
  'notifications',
  'messages',
  'shopping',
  'shop',
  'homefeed',
])

export function isPinterestHost(hostname: string): boolean {
  return PINTEREST_HOST_RE.test(hostname.toLowerCase())
}

export function isPinterestUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return ['https:', 'http:'].includes(url.protocol) && isPinterestHost(url.hostname)
  } catch {
    return false
  }
}

export function isPinterestShortUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return false
    const host = url.hostname.toLowerCase()
    if (host === 'pin.it' || host === 'www.pin.it') {
      return /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)
    }
    if (host === 'api.pinterest.com') {
      return /^\/url_shortener\/[A-Za-z0-9_-]+\/redirect\/?$/i.test(url.pathname)
    }
    return false
  } catch {
    return false
  }
}

export function pinterestPinId(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    if (!isPinterestHost(host) || host === 'pin.it' || host === 'www.pin.it') return null
    const path = url.pathname.replace(/\/+$/, '')
    const match = /^\/pin\/(?:[^/]+--)?(\d+)(?:\/.*)?$/i.exec(path)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

export function pinterestBoardRef(input: string): { username: string; slug: string } | null {
  try {
    const url = new URL(input.trim())
    if (!['https:', 'http:'].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    if (
      !isPinterestHost(host) ||
      host === 'pin.it' ||
      host === 'www.pin.it' ||
      host === 'api.pinterest.com'
    )
      return null
    const segments = url.pathname.split('/').filter(Boolean)
    if (segments.length !== 2) return null
    const [username, slug] = segments
    if (
      !username ||
      !slug ||
      username.startsWith('_') ||
      slug.startsWith('_') ||
      PINTEREST_RESERVED_ROOTS.has(username.toLowerCase())
    )
      return null
    return { username, slug }
  } catch {
    return null
  }
}

export function normalizePinterestUrl(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (!isPinterestHost(url.hostname)) return null
    const pinId = pinterestPinId(input)
    if (pinId) return `https://www.pinterest.com/pin/${pinId}/`
    const board = pinterestBoardRef(input)
    if (board) return `https://www.pinterest.com/${board.username}/${board.slug}/`
    if (isPinterestShortUrl(input)) {
      const host = url.hostname.toLowerCase()
      const cleanPath = url.pathname.replace(/\/+$/, '')
      if (host === 'pin.it' || host === 'www.pin.it') return `https://pin.it${cleanPath}`
      return `https://api.pinterest.com${cleanPath}/`
    }
    return null
  } catch {
    return null
  }
}

export function pinterestErrorCode(value: unknown): string | null {
  const text = getErrorText(value)
  if (text.includes(PINTEREST_NO_MEDIA_CODE)) return PINTEREST_NO_MEDIA_CODE
  if (text.includes(PINTEREST_UNAVAILABLE_CODE)) return PINTEREST_UNAVAILABLE_CODE
  if (text.includes(PINTEREST_INVALID_URL_CODE)) return PINTEREST_INVALID_URL_CODE
  if (text.includes(PINTEREST_NETWORK_ERROR_CODE)) return PINTEREST_NETWORK_ERROR_CODE
  return null
}

export function classifyPinterestError(value: unknown): string | null {
  const explicit = pinterestErrorCode(value)
  if (explicit) return explicit
  const text = getErrorText(value)
  if (/No video formats found|only images are available/i.test(text)) return PINTEREST_NO_MEDIA_CODE
  if (/Unsupported URL|no suitable extractor/i.test(text)) return PINTEREST_INVALID_URL_CODE
  if (
    /HTTP (?:Error )?(?:403|404|410)|Unable to download JSON metadata|Private|Login required/i.test(
      text,
    )
  )
    return PINTEREST_UNAVAILABLE_CODE
  if (
    /Failed to resolve|Name or service not known|Temporary failure in name resolution|Connection (?:reset|refused)|network is unreachable|timed out|TLS|SSL:|certificate verify failed|HTTP (?:Error )?429/i.test(
      text,
    )
  )
    return PINTEREST_NETWORK_ERROR_CODE
  return null
}

export const pinterestPlatform: PlatformConfig = {
  id: 'pinterest',
  name: 'Pinterest',
  homeUrl: 'https://www.pinterest.com',
  buttonClass: 'pinterest',
  iconSize: 20,
  matchesUrl: isPinterestUrl,
  normalizeUrl: normalizePinterestUrl,
  corsHostPatterns: [/(^|\.)pinimg\.com$/i, /(^|\.)pinterest\.com$/i],
}
