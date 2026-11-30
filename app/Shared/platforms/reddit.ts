// Reddit platform rules: URL matching and quick-access metadata.
import type { PlatformConfig } from './types'

export function isRedditUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    const host = url.hostname.toLowerCase()
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      (host === 'reddit.com' ||
        host.endsWith('.reddit.com') ||
        host === 'redd.it' ||
        host.endsWith('.redd.it'))
    )
  } catch {
    return false
  }
}

export const redditPlatform: PlatformConfig = {
  id: 'reddit',
  name: 'Reddit',
  homeUrl: 'https://www.reddit.com',
  buttonClass: 'reddit',
  iconSize: 20,
  matchesUrl: isRedditUrl,
  corsHostPatterns: [],
}
