// Shared Netscape cookies.txt parser, validator, merger, domain scoper, platform auth helpers, and vault types.
import type { PlatformId } from './platforms'
import { detectPlatform } from './platforms'
import { getErrorText } from './platforms/youtube'

export const GET_COOKIES_EXTENSION_URL =
  'https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc?hl=en'

export const MAX_COOKIE_FILE_BYTES = 8 * 1024 * 1024
export const MAX_COOKIE_ROWS = 20_000

export const COOKIE_FILE_TOO_LARGE_CODE = 'COOKIE_FILE_TOO_LARGE'
export const COOKIE_FILE_INVALID_FORMAT_CODE = 'COOKIE_FILE_INVALID_FORMAT'
export const COOKIE_FILE_EMPTY_CODE = 'COOKIE_FILE_EMPTY'
export const COOKIE_FILE_EXPIRED_CODE = 'COOKIE_FILE_EXPIRED'
export const COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE = 'COOKIE_VAULT_ENCRYPTION_UNAVAILABLE'
export const COOKIE_VAULT_READ_ERROR_CODE = 'COOKIE_VAULT_READ_ERROR'
export const PLATFORM_AUTH_REQUIRED_CODE = 'PLATFORM_AUTH_REQUIRED'

export type CookieVaultErrorCode =
  | typeof COOKIE_FILE_TOO_LARGE_CODE
  | typeof COOKIE_FILE_INVALID_FORMAT_CODE
  | typeof COOKIE_FILE_EMPTY_CODE
  | typeof COOKIE_FILE_EXPIRED_CODE
  | typeof COOKIE_VAULT_ENCRYPTION_UNAVAILABLE_CODE
  | typeof COOKIE_VAULT_READ_ERROR_CODE

export type CookieVaultPlatformId = Exclude<PlatformId, 'ytmusic'> | 'other'

export type AuthSource = 'vault'

export interface ParsedCookieRow {
  httpOnly: boolean
  domain: string
  includeSubdomains: boolean
  path: string
  secure: boolean
  expires: number
  name: string
  value: string
}

export interface CookieVaultPlatformSummary {
  id: CookieVaultPlatformId
  cookieCount: number
  domains: string[]
}

export interface CookieVaultSummary {
  hasCookies: boolean
  cookieCount: number
  updatedAtMs: number | null
  platforms: CookieVaultPlatformSummary[]
  encryptionAvailable: boolean
}

export interface CookieImportResult {
  canceled?: boolean
  success: boolean
  errorCode?: CookieVaultErrorCode
  importedCount?: number
  addedPlatforms?: CookieVaultPlatformId[]
  summary: CookieVaultSummary
}

const VALID_PLATFORM_IDS = new Set<string>([
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'x',
  'threads',
  'pinterest',
  'reddit',
  'kick',
  'other',
])

export function isValidCookieVaultPlatformId(value: unknown): value is CookieVaultPlatformId {
  return typeof value === 'string' && VALID_PLATFORM_IDS.has(value)
}

const PLATFORM_DOMAIN_RULES: Array<{
  id: Exclude<CookieVaultPlatformId, 'other'>
  patterns: RegExp[]
}> = [
  {
    id: 'facebook',
    patterns: [
      /(?:^|\.)(?:facebook\.com|fb\.com|fb\.watch|fbcdn\.net|fbsbx\.com|messenger\.com)$/i,
    ],
  },
  {
    id: 'instagram',
    patterns: [/(?:^|\.)(?:instagram\.com|cdninstagram\.com|ig\.me)$/i],
  },
  {
    id: 'youtube',
    patterns: [/(?:^|\.)(?:youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|google\.com)$/i],
  },
  {
    id: 'tiktok',
    patterns: [/(?:^|\.)(?:tiktok\.com|tiktokv\.com|tiktokcdn\.com|musical\.ly)$/i],
  },
  {
    id: 'x',
    patterns: [/(?:^|\.)(?:x\.com|twitter\.com|twimg\.com|t\.co)$/i],
  },
  {
    id: 'threads',
    patterns: [/(?:^|\.)(?:threads\.net|threads\.com)$/i],
  },
  {
    id: 'pinterest',
    patterns: [/(?:^|\.)(?:pinterest\.com|pinimg\.com|pin\.it)$/i],
  },
  {
    id: 'reddit',
    patterns: [/(?:^|\.)(?:reddit\.com|redd\.it|redditmedia\.com|redditstatic\.com)$/i],
  },
  {
    id: 'kick',
    patterns: [/(?:^|\.)(?:kick\.com|live-video\.net)$/i],
  },
]

// Cross-domain SSO groups used strictly when scoping cookies for a target URL request.
const REQUEST_SCOPE_DOMAINS: Record<Exclude<CookieVaultPlatformId, 'other'>, RegExp[]> = {
  facebook: [/(?:^|\.)(?:facebook\.com|fb\.com|fb\.watch|fbcdn\.net|fbsbx\.com|messenger\.com)$/i],
  instagram: [/(?:^|\.)(?:instagram\.com|cdninstagram\.com|ig\.me|fbcdn\.net|facebook\.com)$/i],
  youtube: [/(?:^|\.)(?:youtube\.com|youtu\.be|googlevideo\.com|ytimg\.com|google\.com)$/i],
  tiktok: [/(?:^|\.)(?:tiktok\.com|tiktokv\.com|tiktokcdn\.com|musical\.ly)$/i],
  x: [/(?:^|\.)(?:x\.com|twitter\.com|twimg\.com|t\.co)$/i],
  threads: [/(?:^|\.)(?:threads\.net|threads\.com|instagram\.com|cdninstagram\.com)$/i],
  pinterest: [/(?:^|\.)(?:pinterest\.com|pinimg\.com|pin\.it)$/i],
  reddit: [/(?:^|\.)(?:reddit\.com|redd\.it|redditmedia\.com|redditstatic\.com)$/i],
  kick: [/(?:^|\.)(?:kick\.com|live-video\.net)$/i],
}

export function normalizeCookieDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^\.+/, '')
}

export function classifyCookieDomain(domain: string): CookieVaultPlatformId {
  const clean = normalizeCookieDomain(domain)
  for (const rule of PLATFORM_DOMAIN_RULES) {
    if (rule.patterns.some(pattern => pattern.test(clean))) {
      return rule.id
    }
  }
  return 'other'
}

function isRowActive(row: ParsedCookieRow, nowSec: number): boolean {
  return row.expires === 0 || row.expires > nowSec
}

export function parseNetscapeCookies(
  rawText: string,
  nowSec = Math.floor(Date.now() / 1000),
): { ok: true; rows: ParsedCookieRow[] } | { ok: false; errorCode: CookieVaultErrorCode } {
  const normalized = rawText.replace(/^\uFEFF/, '')
  const lines = normalized.split(/\r?\n/)
  const firstNonEmpty = lines.find(line => line.trim().length > 0)?.trim() ?? ''
  if (!firstNonEmpty) {
    return { ok: false, errorCode: COOKIE_FILE_EMPTY_CODE }
  }

  const hasValidHeader = /^#\s*(?:Netscape\s+)?HTTP\s+Cookie\s+File/i.test(firstNonEmpty)
  const parsed: ParsedCookieRow[] = []
  let sawCookieLine = false

  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    const httpOnly = /^#HttpOnly_/i.test(trimmed)
    if (trimmed.startsWith('#') && !httpOnly) continue

    sawCookieLine = true
    const cleanLine = httpOnly ? trimmed.replace(/^#HttpOnly_/i, '') : trimmed
    const cols = cleanLine.split('\t')
    if (cols.length < 7) {
      return { ok: false, errorCode: COOKIE_FILE_INVALID_FORMAT_CODE }
    }

    const domain = cols[0].trim()
    const includeSub = cols[1].trim().toUpperCase()
    const cookiePath = cols[2].trim()
    const secure = cols[3].trim().toUpperCase()
    const expiresRaw = cols[4].trim()
    const name = cols[5]
    const value = cols.slice(6).join('\t')

    if (
      !domain ||
      !/^[a-z0-9._-]+$/i.test(domain) ||
      (includeSub !== 'TRUE' && includeSub !== 'FALSE') ||
      !cookiePath.startsWith('/') ||
      (secure !== 'TRUE' && secure !== 'FALSE') ||
      !/^\d+(?:\.\d+)?$/.test(expiresRaw) ||
      !name
    ) {
      return { ok: false, errorCode: COOKIE_FILE_INVALID_FORMAT_CODE }
    }

    const expires = Math.floor(Number(expiresRaw))
    if (!Number.isFinite(expires) || expires < 0) {
      return { ok: false, errorCode: COOKIE_FILE_INVALID_FORMAT_CODE }
    }

    parsed.push({
      httpOnly,
      domain,
      includeSubdomains: includeSub === 'TRUE',
      path: cookiePath,
      secure: secure === 'TRUE',
      expires,
      name,
      value,
    })

    if (parsed.length > MAX_COOKIE_ROWS) {
      return { ok: false, errorCode: COOKIE_FILE_TOO_LARGE_CODE }
    }
  }

  if (!sawCookieLine) {
    return {
      ok: false,
      errorCode: hasValidHeader ? COOKIE_FILE_EMPTY_CODE : COOKIE_FILE_INVALID_FORMAT_CODE,
    }
  }

  const active = parsed.filter(row => isRowActive(row, nowSec))
  if (active.length === 0) {
    return { ok: false, errorCode: COOKIE_FILE_EXPIRED_CODE }
  }

  return { ok: true, rows: active }
}

export function serializeNetscapeCookies(rows: ParsedCookieRow[]): string {
  const header = '# Netscape HTTP Cookie File\n# Managed securely by Cortex DL\n\n'
  const body = rows
    .map(row => {
      const prefix = row.httpOnly ? '#HttpOnly_' : ''
      return [
        `${prefix}${row.domain}`,
        row.includeSubdomains ? 'TRUE' : 'FALSE',
        row.path,
        row.secure ? 'TRUE' : 'FALSE',
        String(Math.floor(row.expires)),
        row.name,
        row.value,
      ].join('\t')
    })
    .join('\n')
  return `${header}${body}\n`
}

export function mergeCookieRows(
  existing: ParsedCookieRow[],
  incoming: ParsedCookieRow[],
  nowSec = Math.floor(Date.now() / 1000),
): ParsedCookieRow[] {
  const map = new Map<string, ParsedCookieRow>()
  const keyFor = (row: ParsedCookieRow) =>
    `${normalizeCookieDomain(row.domain)}\0${row.path}\0${row.name}`

  for (const row of existing) {
    if (isRowActive(row, nowSec)) map.set(keyFor(row), row)
  }
  for (const row of incoming) {
    if (isRowActive(row, nowSec)) map.set(keyFor(row), row)
  }
  return Array.from(map.values()).slice(0, MAX_COOKIE_ROWS)
}

export function removePlatformCookies(
  existing: ParsedCookieRow[],
  platformId: CookieVaultPlatformId,
): ParsedCookieRow[] {
  return existing.filter(row => classifyCookieDomain(row.domain) !== platformId)
}

function registrableBaseDomain(hostname: string): string {
  const parts = hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .split('.')
    .filter(Boolean)
  if (parts.length <= 2) return parts.join('.')
  // Preserve common two-part public suffixes (e.g. co.uk, com.br) when slicing root domain.
  const lastTwo = parts.slice(-2).join('.')
  if (/^(?:co|com|org|net|gov|edu)\.[a-z]{2}$/i.test(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.')
  }
  return lastTwo
}

export function filterCookiesForUrl(
  rows: ParsedCookieRow[],
  url: string,
  nowSec = Math.floor(Date.now() / 1000),
): ParsedCookieRow[] {
  let hostname: string
  try {
    hostname = new URL(url.trim()).hostname.toLowerCase()
  } catch {
    return []
  }

  const detected = detectPlatform(url)
  const platformKey: Exclude<CookieVaultPlatformId, 'other'> | null =
    detected?.id === 'ytmusic'
      ? 'youtube'
      : detected && detected.id in REQUEST_SCOPE_DOMAINS
        ? (detected.id as Exclude<CookieVaultPlatformId, 'other'>)
        : null

  const root = registrableBaseDomain(hostname)

  return rows.filter(row => {
    if (!isRowActive(row, nowSec)) return false
    const clean = normalizeCookieDomain(row.domain)
    if (!clean) return false
    if (platformKey) {
      return REQUEST_SCOPE_DOMAINS[platformKey].some(pattern => pattern.test(clean))
    }
    return (
      hostname === clean ||
      hostname.endsWith(`.${clean}`) ||
      clean === root ||
      clean.endsWith(`.${root}`)
    )
  })
}

const SUMMARY_PLATFORM_ORDER: CookieVaultPlatformId[] = [
  'facebook',
  'instagram',
  'youtube',
  'tiktok',
  'x',
  'threads',
  'pinterest',
  'reddit',
  'kick',
  'other',
]

export function summarizeCookieRows(
  rows: ParsedCookieRow[],
  opts: { updatedAtMs?: number | null; encryptionAvailable?: boolean; nowSec?: number } = {},
): CookieVaultSummary {
  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000)
  const active = rows.filter(row => isRowActive(row, nowSec))
  const byPlatform = new Map<CookieVaultPlatformId, { count: number; domains: Set<string> }>()

  for (const row of active) {
    const id = classifyCookieDomain(row.domain)
    let bucket = byPlatform.get(id)
    if (!bucket) {
      bucket = { count: 0, domains: new Set<string>() }
      byPlatform.set(id, bucket)
    }
    bucket.count++
    bucket.domains.add(normalizeCookieDomain(row.domain))
  }

  const platforms: CookieVaultPlatformSummary[] = []
  for (const id of SUMMARY_PLATFORM_ORDER) {
    const bucket = byPlatform.get(id)
    if (bucket && bucket.count > 0) {
      platforms.push({
        id,
        cookieCount: bucket.count,
        domains: Array.from(bucket.domains).sort().slice(0, 6),
      })
    }
  }

  return {
    hasCookies: active.length > 0,
    cookieCount: active.length,
    updatedAtMs: active.length > 0 ? (opts.updatedAtMs ?? null) : null,
    platforms,
    encryptionAvailable: opts.encryptionAvailable ?? true,
  }
}

const NON_AUTH_FATAL_RE =
  /YOUTUBE_RATE_LIMITED|YOUTUBE_BOT_VERIFICATION|YOUTUBE_NETWORK_ERROR|HTTP (?:Error )?429|too many requests|not a bot|confirm[^\r\n]*bot|CAPTCHA|Failed to resolve|Name or service not known|Temporary failure in name resolution|Connection (?:reset|refused)|network is unreachable|timed out|TLS|SSL:|certificate verify failed|Unsupported URL|no suitable extractor/i

const EXPLICIT_AUTH_REQUIRED_RE =
  /PLATFORM_AUTH_REQUIRED|YOUTUBE_AUTH_REQUIRED|LOGIN_REQUIRED|age[- ]restricted|requires authentication|login required|only available for registered users|sign in to confirm your age|must (?:log ?in|be logged in|sign in)|log in to (?:view|watch|continue|access)|members[- ]only|subscribers?[- ]only|private video|video is private|protected (?:tweet|post|account|video)|Use --cookies-from-browser or --cookies for the authentication/i

const NON_YOUTUBE_EXTRACTOR_RE =
  /\[(?:facebook|instagram|twitter|x|tiktok|reddit|pinterest|kick|vimeo|twitch|dailymotion|linkedin|tumblr)[^\]]*\]/i

export function isAuthRequiredError(value: unknown): boolean {
  const text = getErrorText(value)
  if (!text) return false
  if (NON_AUTH_FATAL_RE.test(text)) return false
  if (EXPLICIT_AUTH_REQUIRED_RE.test(text)) return true
  if (/instagram/i.test(text) && /empty media response|cookies/i.test(text)) return true
  return false
}

export function platformAuthErrorCode(value: unknown): typeof PLATFORM_AUTH_REQUIRED_CODE | null {
  const text = getErrorText(value)
  if (!text) return null
  if (text.includes(PLATFORM_AUTH_REQUIRED_CODE)) return PLATFORM_AUTH_REQUIRED_CODE
  if (NON_YOUTUBE_EXTRACTOR_RE.test(text) && isAuthRequiredError(text)) {
    return PLATFORM_AUTH_REQUIRED_CODE
  }
  return null
}
