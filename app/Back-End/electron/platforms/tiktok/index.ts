// TikTok backend platform module (uses yt-dlp by default; customize download/preview rules here).
import { isTikTokUrl } from '../../../../Shared/platforms/tiktok'
import type { BackendPlatformHandler } from '../types'

export const tiktokBackendHandler: BackendPlatformHandler = {
  id: 'tiktok',
  matchesUrl: isTikTokUrl,
}
