// Pinterest backend platform module: pin.it resolver, preview selector, error classification, and CMAF/HLS download policy.
import {
  classifyPinterestError,
  isPinterestUrl,
  PINTEREST_INVALID_URL_CODE,
  PINTEREST_NETWORK_ERROR_CODE,
} from '../../../../Shared/platforms/pinterest'
import { analyzeWithYtdlp } from '../../engines/ytdlpService'
import type { BackendPlatformHandler } from '../types'
import {
  getPinterestDirectStreamUrl,
  getPinterestPreviewStreams,
  resolvePinterestUrl,
} from './service'

export * from './service'

export function isPinterestMediaUrl(url: string): boolean {
  if (isPinterestUrl(url)) return true
  try {
    return /(?:^|\.)pinimg\.com$/i.test(new URL(url).hostname)
  } catch {
    return false
  }
}

export const pinterestBackendHandler: BackendPlatformHandler = {
  id: 'pinterest',
  matchesUrl: isPinterestMediaUrl,
  prepareDownloadUrl: (url, signal) =>
    isPinterestUrl(url) ? resolvePinterestUrl(url, signal) : Promise.resolve(url),
  analyzeUrl: async (url, signal) => {
    if (!isPinterestUrl(url)) return null
    const resolvedUrl = await resolvePinterestUrl(url, signal)
    const result = await analyzeWithYtdlp(resolvedUrl, signal)
    if (result.kind === 'unknown') throw new Error(PINTEREST_INVALID_URL_CODE)
    return result
  },
  getPreviewStreams: (url, options) => getPinterestPreviewStreams(url, options),
  getDirectStreamUrl: (url, options) => getPinterestDirectStreamUrl(url, options),
  classifyDownloadFailure: (_url, stderrOrError) => {
    const code = classifyPinterestError(stderrOrError)
    if (!code) return null
    return {
      kind: code === PINTEREST_NETWORK_ERROR_CODE ? 'retryable-error' : 'fatal-error',
      message: code,
    }
  },
  getYtdlpPolicyOverrides: () => ({
    // Pinterest CMAF HLS uses #EXT-X-BYTERANGE; never send --http-chunk-size or YouTube throttling flags.
    useHttpChunkSize: false,
    throttledRate: null,
    needsFragmentRetries: true,
  }),
}
