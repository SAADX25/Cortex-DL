// TikTok platform rules: URL matching and tiktokcdn CORS whitelist.
import type { PlatformConfig } from './types'

export function isTikTokUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    const host = url.hostname.toLowerCase()
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      (host === 'tiktok.com' || host.endsWith('.tiktok.com'))
    )
  } catch {
    return false
  }
}

export const tiktokPlatform: PlatformConfig = {
  id: 'tiktok',
  name: 'TikTok',
  homeUrl: 'https://www.tiktok.com',
  buttonClass: 'tiktok',
  iconSize: 20,
  matchesUrl: isTikTokUrl,
  corsHostPatterns: [/(^|\.)tiktokcdn\.com$/i],
}
