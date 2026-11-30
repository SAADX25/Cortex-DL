// YouTube Music platform rules: matches music.youtube.com and reuses YouTube video normalization.
import type { PlatformConfig } from './types'
import { normalizeYouTubeUrl } from './youtube'

export function isYouTubeMusicUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return (
      ['http:', 'https:'].includes(url.protocol) &&
      url.hostname.toLowerCase() === 'music.youtube.com'
    )
  } catch {
    return false
  }
}

export const youtubeMusicPlatform: PlatformConfig = {
  id: 'ytmusic',
  name: 'YouTube Music',
  homeUrl: 'https://music.youtube.com/',
  buttonClass: 'ytmusic',
  iconSize: 22,
  matchesUrl: isYouTubeMusicUrl,
  normalizeUrl: normalizeYouTubeUrl,
  corsHostPatterns: [],
}
