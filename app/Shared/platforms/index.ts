// Central registry of all supported platforms: URL matching, normalization, CORS, headers, and thumbnail proxy rules.
import { facebookPlatform } from './facebook'
import { instagramPlatform } from './instagram'
import { kickPlatform } from './kick'
import { pinterestPlatform } from './pinterest'
import { redditPlatform } from './reddit'
import { threadsPlatform } from './threads'
import { tiktokPlatform } from './tiktok'
import type { PlatformConfig, PlatformId } from './types'
import { xPlatform } from './x'
import { youtubePlatform } from './youtube'
import { youtubeMusicPlatform } from './youtubeMusic'

export type { PlatformConfig, PlatformId, PlatformMediaHeaderRule } from './types'
export * from './youtube'
export * from './youtubeMusic'
export * from './facebook'
export * from './instagram'
export * from './threads'
export * from './pinterest'
export * from './reddit'
export * from './x'
export * from './tiktok'
export * from './kick'

// Ordered list matching the quick-access bar in the UI.
export const PLATFORMS: readonly PlatformConfig[] = [
  youtubePlatform,
  youtubeMusicPlatform,
  facebookPlatform,
  instagramPlatform,
  threadsPlatform,
  pinterestPlatform,
  redditPlatform,
  xPlatform,
  tiktokPlatform,
  kickPlatform,
]

export const PLATFORM_BY_ID: Readonly<Record<PlatformId, PlatformConfig>> = {
  youtube: youtubePlatform,
  ytmusic: youtubeMusicPlatform,
  facebook: facebookPlatform,
  instagram: instagramPlatform,
  threads: threadsPlatform,
  pinterest: pinterestPlatform,
  reddit: redditPlatform,
  x: xPlatform,
  tiktok: tiktokPlatform,
  kick: kickPlatform,
}

// More specific host matchers (e.g. music.youtube.com) run before broader wildcards (*.youtube.com).
const DETECTION_ORDER: readonly PlatformConfig[] = [
  youtubeMusicPlatform,
  youtubePlatform,
  facebookPlatform,
  instagramPlatform,
  threadsPlatform,
  pinterestPlatform,
  redditPlatform,
  xPlatform,
  tiktokPlatform,
  kickPlatform,
]

// Additional yt-dlp sites and shared media CDNs without a dedicated quick-access button.
const EXTRA_YTDLP_HOSTS = ['twitch.tv', 'vimeo.com', 'dailymotion.com']

const EXTRA_MEDIA_CORS_PATTERNS: readonly RegExp[] = [
  /(^|\.)akamaihd\.net$/i,
  /(^|\.)akamaized\.net$/i,
  /(^|\.)vimeocdn\.com$/i,
  /(^|\.)cloudfront\.net$/i,
  /(^|\.)ttvnw\.net$/i,
]

export function detectPlatform(input: string): PlatformConfig | null {
  for (const platform of DETECTION_ORDER) {
    if (platform.matchesUrl(input)) return platform
  }
  return null
}

export function isYtdlpPlatformUrl(input: string): boolean {
  if (detectPlatform(input)) return true
  try {
    const url = new URL(input.trim())
    if (!['http:', 'https:'].includes(url.protocol)) return false
    const host = url.hostname.toLowerCase()
    return EXTRA_YTDLP_HOSTS.some(domain => host === domain || host.endsWith(`.${domain}`))
  } catch {
    return false
  }
}

export function normalizeAnalysisUrl(input: string): string {
  const url = new URL(input.trim())
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid URL protocol')
  const platform = detectPlatform(input)
  const normalized = platform?.normalizeUrl?.(input)
  return normalized ?? url.toString()
}

const ALL_MEDIA_CORS_PATTERNS: readonly RegExp[] = [
  ...PLATFORMS.flatMap(platform => platform.corsHostPatterns),
  ...EXTRA_MEDIA_CORS_PATTERNS,
]

export function isAllowedMediaCorsHost(hostname: string): boolean {
  return ALL_MEDIA_CORS_PATTERNS.some(pattern => pattern.test(hostname))
}

export function getPlatformMediaHeaders(hostname: string): Record<string, string> | null {
  for (const platform of PLATFORMS) {
    const rule = platform.mediaRequestHeaders
    if (rule && rule.hosts.some(pattern => pattern.test(hostname))) {
      return rule.headers
    }
  }
  return null
}

const THUMBNAIL_PROXY_PATTERNS: readonly RegExp[] = PLATFORMS.flatMap(
  platform => platform.thumbnailProxyHostPatterns ?? [],
)

export function needsThumbnailProxy(rawUrl: string, baseUrl?: string): boolean {
  try {
    const hostname = new URL(rawUrl, baseUrl).hostname
    return THUMBNAIL_PROXY_PATTERNS.some(pattern => pattern.test(hostname))
  } catch {
    return false
  }
}
