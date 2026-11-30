// Instagram backend platform module (uses yt-dlp by default; customize headers/download rules here).
import { isInstagramUrl } from '../../../../Shared/platforms/instagram'
import type { BackendPlatformHandler } from '../types'

export const INSTAGRAM_THUMBNAIL_HEADERS: Record<string, string> = {
  Referer: 'https://www.instagram.com/',
  'User-Agent': 'Mozilla/5.0',
}

export const instagramBackendHandler: BackendPlatformHandler = {
  id: 'instagram',
  matchesUrl: isInstagramUrl,
  thumbnailHeaders: INSTAGRAM_THUMBNAIL_HEADERS,
}
