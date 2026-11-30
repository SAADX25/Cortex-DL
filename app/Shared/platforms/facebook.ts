// Facebook platform rules: URL matching, CDN CORS whitelist, and Meta thumbnail proxy patterns.
import type { PlatformConfig } from './types'

export function isFacebookUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    const host = url.hostname.toLowerCase()
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      (host === 'facebook.com' ||
        host.endsWith('.facebook.com') ||
        host === 'fb.watch' ||
        host.endsWith('.fb.watch') ||
        host === 'fb.com' ||
        host.endsWith('.fb.com'))
    )
  } catch {
    return false
  }
}

export const facebookPlatform: PlatformConfig = {
  id: 'facebook',
  name: 'Facebook',
  homeUrl: 'https://www.facebook.com',
  buttonClass: 'facebook',
  iconSize: 20,
  matchesUrl: isFacebookUrl,
  corsHostPatterns: [/(^|\.)fbcdn\.net$/i],
  thumbnailProxyHostPatterns: [/(^|\.)fbcdn\.net$/i],
}
