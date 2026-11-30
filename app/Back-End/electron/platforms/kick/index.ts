// Kick backend platform module: VOD/live stall tolerances, fragment retries, and fast-cut rules.
import { isKickUrl } from '../../../../Shared/platforms/kick'
import type { BackendPlatformHandler } from '../types'

export const KICK_STALL_LIMIT_MS = 180_000

export function shouldUseKickFragmentRetries(url: string): boolean {
  return isKickUrl(url)
}

export function shouldDisableExactCutForKick(url: string, sectionStart?: number): boolean {
  return isKickUrl(url) && sectionStart === 0
}

export const kickBackendHandler: BackendPlatformHandler = {
  id: 'kick',
  matchesUrl: isKickUrl,
  getYtdlpPolicyOverrides: (url, opts) => ({
    needsFragmentRetries: true,
    stallLimitMs: KICK_STALL_LIMIT_MS,
    disableExactCut: opts.isLive || shouldDisableExactCutForKick(url, opts.sectionStart),
  }),
}
