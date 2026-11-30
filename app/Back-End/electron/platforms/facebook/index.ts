// Facebook backend platform module (uses yt-dlp by default; customize download/preview rules here).
import { isFacebookUrl } from '../../../../Shared/platforms/facebook'
import type { BackendPlatformHandler } from '../types'

export const FACEBOOK_THUMBNAIL_HEADERS: Record<string, string> = {
  Referer: 'https://www.facebook.com/',
  'User-Agent': 'Mozilla/5.0',
}

export const facebookBackendHandler: BackendPlatformHandler = {
  id: 'facebook',
  matchesUrl: isFacebookUrl,
  thumbnailHeaders: FACEBOOK_THUMBNAIL_HEADERS,
}
