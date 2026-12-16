// Kick backend platform module: VOD/live stall tolerances, fragment retries, fast-cut rules,
// and async live-stream frame thumbnail capture when yt-dlp returns no thumbnail metadata.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { getPlatformMediaHeaders } from '../../../../Shared/platforms'
import { isKickUrl } from '../../../../Shared/platforms/kick'
import type { YtdlpFormat } from '../../../../Shared/types'
import { getBinaryPath } from '../../paths'
import type { BackendPlatformHandler } from '../types'

export const KICK_STALL_LIMIT_MS = 180_000
const SNAPSHOT_MAX_BYTES = 512 * 1024
const SNAPSHOT_TIMEOUT_MS = 8_500

export function shouldUseKickFragmentRetries(url: string): boolean {
  return isKickUrl(url)
}

export function shouldDisableExactCutForKick(url: string, sectionStart?: number): boolean {
  return isKickUrl(url) && sectionStart === 0
}

/** Pick a low-bandwidth video stream (>=360p preferred) to grab a fast live thumbnail frame. */
export function pickKickSnapshotStreamUrl(formats: readonly YtdlpFormat[]): string | null {
  const candidates = formats.filter(
    f => typeof f.url === 'string' && /^https?:\/\//i.test(f.url) && f.vcodec !== 'none',
  )
  if (candidates.length === 0) return null
  const preferred = candidates
    .filter(f => (f.height ?? 0) >= 360)
    .sort((a, b) => (a.height ?? 0) - (b.height ?? 0))
  if (preferred.length > 0) return preferred[0].url!
  const sorted = [...candidates].sort((a, b) => (a.height ?? 0) - (b.height ?? 0))
  return sorted[0].url ?? null
}

function buildFfmpegHeadersArg(streamUrl: string): string | null {
  try {
    const headers = getPlatformMediaHeaders(new URL(streamUrl).hostname)
    if (!headers) return null
    const lines = Object.entries(headers)
      .map(([k, v]) => `${k.replace(/[\r\n]/g, '')}: ${v.replace(/[\r\n]/g, '')}`)
      .filter(Boolean)
    return lines.length > 0 ? `${lines.join('\r\n')}\r\n` : null
  } catch {
    return null
  }
}

/** Capture a single JPEG frame directly from a live/HLS stream URL via bundled FFmpeg. */
export async function captureKickStreamFrame(
  streamUrl: string,
  signal: AbortSignal,
  options?: { ffmpegPath?: string; timeoutMs?: number },
): Promise<string | null> {
  if (signal.aborted) return null
  let parsed: URL
  try {
    parsed = new URL(streamUrl)
  } catch {
    return null
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return null

  const ffmpeg = options?.ffmpegPath ?? getBinaryPath('ffmpeg')
  if (!existsSync(ffmpeg)) return null

  const headerArg = buildFfmpegHeadersArg(parsed.toString())
  const isHls = /\.m3u8$/i.test(parsed.pathname)
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-rw_timeout',
    '7000000',
    ...(isHls ? ['-live_start_index', '-1'] : []),
    '-probesize',
    '131072',
    '-analyzeduration',
    '500000',
    ...(headerArg ? ['-headers', headerArg] : []),
    '-i',
    parsed.toString(),
    '-an',
    '-sn',
    '-dn',
    '-frames:v',
    '1',
    '-vf',
    'scale=480:-2',
    '-q:v',
    '4',
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    'pipe:1',
  ]

  return new Promise(resolve => {
    let settled = false
    const chunks: Buffer[] = []
    let totalBytes = 0
    const child = spawn(ffmpeg, args, {
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    })

    const finish = (value: string | null) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      resolve(value)
    }

    const terminate = () => {
      try {
        child.kill('SIGKILL')
      } catch {
        // Already exited.
      }
      finish(null)
    }

    const onAbort = () => terminate()
    signal.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(terminate, options?.timeoutMs ?? SNAPSHOT_TIMEOUT_MS)

    child.stdout.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length
      if (totalBytes > SNAPSHOT_MAX_BYTES) {
        terminate()
        return
      }
      chunks.push(chunk)
    })

    child.once('error', () => finish(null))
    child.once('close', code => {
      if (settled || signal.aborted || code !== 0) {
        finish(null)
        return
      }
      const buf = Buffer.concat(chunks)
      if (buf.length < 256 || buf[0] !== 0xff || buf[1] !== 0xd8) {
        finish(null)
        return
      }
      finish(`data:image/jpeg;base64,${buf.toString('base64')}`)
    })
  })
}

export function fetchKickLiveThumbnail(
  url: string,
  formats: readonly YtdlpFormat[],
  signal: AbortSignal,
  onThumbnail: (thumbnail: string) => void,
): Promise<unknown> | null {
  if (!isKickUrl(url)) return null
  const streamUrl = pickKickSnapshotStreamUrl(formats)
  if (!streamUrl) return null
  return captureKickStreamFrame(streamUrl, signal)
    .then(dataUri => {
      if (dataUri && !signal.aborted) onThumbnail(dataUri)
    })
    .catch(() => {})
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
