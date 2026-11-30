// Reddit backend platform module (uses yt-dlp by default; customize download/preview rules here).
import { isRedditUrl } from '../../../../Shared/platforms/reddit'
import type { BackendPlatformHandler } from '../types'

export const redditBackendHandler: BackendPlatformHandler = {
  id: 'reddit',
  matchesUrl: isRedditUrl,
}
