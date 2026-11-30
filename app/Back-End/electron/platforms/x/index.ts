// X (Twitter) backend platform module (uses yt-dlp by default; customize download/preview rules here).
import { isXUrl } from '../../../../Shared/platforms/x'
import type { BackendPlatformHandler } from '../types'

export const xBackendHandler: BackendPlatformHandler = {
  id: 'x',
  matchesUrl: isXUrl,
}
