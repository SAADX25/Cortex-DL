// Kick platform rules: URL matching, HLS CDN CORS whitelist, and required Referer/Origin headers.
import type { PlatformConfig } from './types'

const KICK_HOSTS = new Set(['kick.com', 'www.kick.com', 'm.kick.com', 'player.kick.com'])

export function isKickUrl(input: string): boolean {
  try {
    const url = new URL(input.trim())
    return ['https:', 'http:'].includes(url.protocol) && KICK_HOSTS.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

export const kickPlatform: PlatformConfig = {
  id: 'kick',
  name: 'Kick',
  homeUrl: 'https://kick.com',
  buttonClass: 'kick',
  iconSize: 20,
  matchesUrl: isKickUrl,
  corsHostPatterns: [/(^|\.)live-video\.net$/i, /(^|\.)kick\.com$/i],
  mediaRequestHeaders: {
    hosts: [/(^|\.)live-video\.net$/i, /^stream\.kick\.com$/i],
    headers: {
      Referer: 'https://kick.com/',
      Origin: 'https://kick.com',
    },
  },
}
