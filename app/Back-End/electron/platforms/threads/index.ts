// Threads backend platform module: native SSR/DASH analyzer, preview resolver, and download engine.
import { isThreadsUrl } from '../../../../Shared/platforms/threads'
import type { BackendPlatformHandler } from '../types'
import { ThreadsEngine } from './engine'
import { analyzeThreadsUrl, getThreadsDirectStreamUrl, getThreadsPreviewStreams } from './service'

export { ThreadsEngine } from './engine'
export * from './manifest'
export * from './service'

export const threadsBackendHandler: BackendPlatformHandler = {
  id: 'threads',
  matchesUrl: isThreadsUrl,
  createDownloadDelegate: () => new ThreadsEngine(),
  analyzeUrl: (url, signal) => analyzeThreadsUrl(url, signal),
  getPreviewStreams: (url, options) => getThreadsPreviewStreams(url, options),
  getDirectStreamUrl: (url, options) => getThreadsDirectStreamUrl(url, options),
}
