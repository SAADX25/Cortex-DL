// Shared backend platform handler contract used by every folder under Back-End/electron/platforms/.
import type { PlatformId } from '../../../Shared/platforms'
import type { IEngine } from '../engines/IEngine'
import type { PreviewExtractionOptions, PreviewStreams } from '../services/thumbnailService'
import type { AnalyzeResult } from '../types'

export interface BackendYtdlpPolicyOverrides {
  useHttpChunkSize?: boolean
  throttledRate?: string | null
  needsFragmentRetries?: boolean
  stallLimitMs?: number
  disableExactCut?: boolean
  logYoutubeDiagnostics?: boolean
}

export interface BackendPlatformHandler {
  id: PlatformId
  matchesUrl: (url: string) => boolean
  thumbnailHeaders?: Record<string, string>
  createDownloadDelegate?: (url: string) => IEngine | null
  prepareDownloadUrl?: (url: string, signal?: AbortSignal) => Promise<string>
  analyzeUrl?: (url: string, signal: AbortSignal) => Promise<AnalyzeResult | null>
  getPreviewStreams?: (
    url: string,
    options: PreviewExtractionOptions,
  ) => Promise<PreviewStreams | null>
  getDirectStreamUrl?: (url: string, options: PreviewExtractionOptions) => Promise<string>
  classifyDownloadFailure?: (
    url: string,
    stderrOrError: unknown,
  ) =>
    { kind: 'fatal-error'; message: string } | { kind: 'retryable-error'; message: string } | null
  getYtdlpPolicyOverrides?: (
    url: string,
    opts: { trimming: boolean; isLive: boolean; sectionStart?: number },
  ) => BackendYtdlpPolicyOverrides
}
