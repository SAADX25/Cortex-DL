// Meta Threads platform rules: URL matching, post code/carousel parsing, canonicalization, and errors.
import type { PlatformConfig } from './types'
import { getErrorText } from './youtube'

export const THREADS_NO_MEDIA_CODE = 'THREADS_NO_MEDIA'
export const THREADS_POST_UNAVAILABLE_CODE = 'THREADS_POST_UNAVAILABLE'
export const THREADS_INVALID_URL_CODE = 'THREADS_INVALID_URL'

const THREADS_HOSTS = new Set([
  'threads.com',
  'www.threads.com',
  'm.threads.com',
  'threads.net',
  'www.threads.net',
  'm.threads.net',
])

export function isThreadsUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return (
      ['https:', 'http:'].includes(url.protocol) && THREADS_HOSTS.has(url.hostname.toLowerCase())
    )
  } catch {
    return false
  }
}

export function threadsPostCode(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (
      !['https:', 'http:'].includes(url.protocol) ||
      !THREADS_HOSTS.has(url.hostname.toLowerCase())
    )
      return null
    const path = url.pathname.replace(/\/+$/, '')
    // Threads posts use /@user/post/<code>, /t/<code>, or /post/<code>.
    const match =
      /^\/@[^/]+\/post\/([A-Za-z0-9_-]+)(?:\/media)?$/i.exec(path) ??
      /^\/t\/([A-Za-z0-9_-]+)$/i.exec(path) ??
      /^\/post\/([A-Za-z0-9_-]+)(?:\/media)?$/i.exec(path)
    return match?.[1] ?? null
  } catch {
    return null
  }
}

export function threadsCarouselIndex(input: string): number | null {
  try {
    const url = new URL(input.trim())
    if (!isThreadsUrl(input)) return null
    const raw = url.searchParams.get('carousel')
    if (raw === null || !/^\d+$/.test(raw)) return null
    const index = Number(raw)
    return Number.isSafeInteger(index) && index >= 0 && index < 100 ? index : null
  } catch {
    return null
  }
}

export function normalizeThreadsUrl(input: string): string | null {
  try {
    const url = new URL(input.trim())
    if (!THREADS_HOSTS.has(url.hostname.toLowerCase())) return null
    const code = threadsPostCode(input)
    if (!code) return null
    const userMatch = /^\/(@[^/]+)\/post\/[A-Za-z0-9_-]+(?:\/media)?\/?$/i.exec(url.pathname)
    const canonicalPath = userMatch ? `/${userMatch[1]}/post/${code}` : `/t/${code}`
    const carousel = threadsCarouselIndex(input)
    return carousel !== null
      ? `https://www.threads.com${canonicalPath}?carousel=${carousel}`
      : `https://www.threads.com${canonicalPath}`
  } catch {
    return null
  }
}

export function threadsErrorCode(value: unknown): string | null {
  const text = getErrorText(value)
  if (text.includes(THREADS_NO_MEDIA_CODE)) return THREADS_NO_MEDIA_CODE
  if (text.includes(THREADS_POST_UNAVAILABLE_CODE)) return THREADS_POST_UNAVAILABLE_CODE
  if (text.includes(THREADS_INVALID_URL_CODE)) return THREADS_INVALID_URL_CODE
  return null
}

export const threadsPlatform: PlatformConfig = {
  id: 'threads',
  name: 'Threads',
  homeUrl: 'https://www.threads.com',
  buttonClass: 'threads',
  iconSize: 20,
  matchesUrl: isThreadsUrl,
  normalizeUrl: normalizeThreadsUrl,
  corsHostPatterns: [],
}
