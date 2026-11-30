// Instagram platform rules: URL matching, CDN CORS whitelist, and Meta thumbnail proxy patterns.
import type { PlatformConfig } from './types'

export function isInstagramUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    const host = url.hostname.toLowerCase()
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      (host === 'instagram.com' ||
        host.endsWith('.instagram.com') ||
        host === 'instagr.am' ||
        host.endsWith('.instagr.am'))
    )
  } catch {
    return false
  }
}

export const instagramPlatform: PlatformConfig = {
  id: 'instagram',
  name: 'Instagram',
  homeUrl: 'https://www.instagram.com',
  buttonClass: 'instagram',
  iconSize: 20,
  matchesUrl: isInstagramUrl,
  corsHostPatterns: [/(^|\.)cdninstagram\.com$/i, /(^|\.)instagram\.com$/i],
  thumbnailProxyHostPatterns: [/(^|\.)cdninstagram\.com$/i, /(^|\.)instagram\.com$/i],
}
