// Central backend platform dispatcher registering all 10 platform folders uniformly.
import type { PlatformId } from '../../../Shared/platforms'
import { type IEngine } from '../engines/IEngine'
import { type PreviewExtractionOptions, type PreviewStreams } from '../services/thumbnailService'
import { type AnalyzeResult } from '../types'
import { facebookBackendHandler } from './facebook'
import { instagramBackendHandler } from './instagram'
import { kickBackendHandler, KICK_STALL_LIMIT_MS, fetchKickLiveThumbnail } from './kick'
import { pinterestBackendHandler } from './pinterest'
import { redditBackendHandler } from './reddit'
import { threadsBackendHandler } from './threads'
import { tiktokBackendHandler } from './tiktok'
import type { BackendPlatformHandler } from './types'
import { xBackendHandler } from './x'
import { fetchYouTubeDislikes, fetchYouTubeOembedPreview, youtubeBackendHandler } from './youtube'
import { youtubeMusicBackendHandler } from './youtubeMusic'

export * from './facebook'
export * from './instagram'
export * from './kick'
export * from './pinterest'
export * from './reddit'
export * from './threads'
export * from './tiktok'
export * from './types'
export * from './x'
export * from './youtube'
export * from './youtubeMusic'

// Ordered with specific host matchers (YouTube Music) before broader wildcards (YouTube).
export const BACKEND_PLATFORMS: readonly BackendPlatformHandler[] = [
  youtubeMusicBackendHandler,
  youtubeBackendHandler,
  facebookBackendHandler,
  instagramBackendHandler,
  threadsBackendHandler,
  pinterestBackendHandler,
  redditBackendHandler,
  xBackendHandler,
  tiktokBackendHandler,
  kickBackendHandler,
]

export const BACKEND_PLATFORM_BY_ID: Readonly<Record<PlatformId, BackendPlatformHandler>> = {
  youtube: youtubeBackendHandler,
  ytmusic: youtubeMusicBackendHandler,
  facebook: facebookBackendHandler,
  instagram: instagramBackendHandler,
  threads: threadsBackendHandler,
  pinterest: pinterestBackendHandler,
  reddit: redditBackendHandler,
  x: xBackendHandler,
  tiktok: tiktokBackendHandler,
  kick: kickBackendHandler,
}

export function resolveBackendPlatform(url: string): BackendPlatformHandler | null {
  for (const handler of BACKEND_PLATFORMS) {
    if (handler.matchesUrl(url)) return handler
  }
  return null
}

export interface YtdlpDownloadPolicy {
  isYouTube: boolean
  isPinterest: boolean
  useHttpChunkSize: boolean
  throttledRate: string | null
  retries: string
  extractorRetries: string
  fragmentRetries: string
  socketTimeout: string
  stallLimitMs: number
  disableExactCut: boolean
  logYoutubeDiagnostics: boolean
}

export function getYtdlpDownloadPolicy(
  url: string,
  opts: { trimming: boolean; isLive: boolean; sectionStart?: number },
): YtdlpDownloadPolicy {
  const handler = resolveBackendPlatform(url)
  const overrides = handler?.getYtdlpPolicyOverrides?.(url, opts) ?? {}
  const needsFragmentRetries = Boolean(opts.trimming || overrides.needsFragmentRetries)

  return {
    isYouTube: handler?.id === 'youtube' || handler?.id === 'ytmusic',
    isPinterest: handler?.id === 'pinterest',
    useHttpChunkSize: overrides.useHttpChunkSize ?? false,
    throttledRate: overrides.throttledRate ?? null,
    retries: needsFragmentRetries ? '3' : '0',
    extractorRetries: needsFragmentRetries ? '2' : '0',
    fragmentRetries: needsFragmentRetries ? '5' : '1',
    socketTimeout: needsFragmentRetries ? '20' : '10',
    stallLimitMs:
      overrides.stallLimitMs ?? (opts.trimming || opts.isLive ? KICK_STALL_LIMIT_MS : 90_000),
    disableExactCut: overrides.disableExactCut ?? opts.isLive,
    logYoutubeDiagnostics: overrides.logYoutubeDiagnostics ?? false,
  }
}

export function createPlatformDownloadDelegate(url: string): IEngine | null {
  return resolveBackendPlatform(url)?.createDownloadDelegate?.(url) ?? null
}

export async function preparePlatformDownloadUrl(
  url: string,
  signal?: AbortSignal,
): Promise<string> {
  const handler = resolveBackendPlatform(url)
  if (handler?.prepareDownloadUrl) return handler.prepareDownloadUrl(url, signal)
  return url
}

export function classifyPlatformDownloadFailure(
  url: string,
  stderrOrError: unknown,
): { kind: 'fatal-error'; message: string } | { kind: 'retryable-error'; message: string } | null {
  return resolveBackendPlatform(url)?.classifyDownloadFailure?.(url, stderrOrError) ?? null
}

export async function analyzePlatformUrl(
  url: string,
  signal: AbortSignal,
): Promise<AnalyzeResult | null> {
  const handler = resolveBackendPlatform(url)
  if (handler?.analyzeUrl) return handler.analyzeUrl(url, signal)
  return null
}

export async function getPlatformPreviewStreams(
  url: string,
  options: PreviewExtractionOptions,
): Promise<PreviewStreams | null | undefined> {
  const handler = resolveBackendPlatform(url)
  if (handler?.getPreviewStreams) return handler.getPreviewStreams(url, options)
  return undefined
}

export async function getPlatformDirectStreamUrl(
  url: string,
  options: PreviewExtractionOptions,
): Promise<string | undefined> {
  const handler = resolveBackendPlatform(url)
  if (handler?.getDirectStreamUrl) return handler.getDirectStreamUrl(url, options)
  return undefined
}

export { fetchKickLiveThumbnail, fetchYouTubeDislikes, fetchYouTubeOembedPreview }
