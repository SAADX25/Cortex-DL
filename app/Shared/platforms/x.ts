// X (Twitter) platform rules: URL matching and twimg CDN CORS whitelist.
import type { PlatformConfig } from './types'

export function isXUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    const host = url.hostname.toLowerCase()
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      (host === 'x.com' ||
        host.endsWith('.x.com') ||
        host === 'twitter.com' ||
        host.endsWith('.twitter.com'))
    )
  } catch {
    return false
  }
}

export const xPlatform: PlatformConfig = {
  id: 'x',
  name: 'X',
  homeUrl: 'https://x.com',
  buttonClass: 'x',
  iconSize: 18,
  matchesUrl: isXUrl,
  corsHostPatterns: [/(^|\.)twimg\.com$/i],
}
