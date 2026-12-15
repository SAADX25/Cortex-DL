// Universal playback probe, codec compatibility planner, GPU encoder detector, and FFmpeg stream builder.
import { existsSync, promises as fsPromises } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type {
  PlaybackMode,
  PlayerAudioTrack,
  PlayerChapter,
  PlayerClientCapabilities,
  PlayerMediaInfo,
} from '../../../Shared/types'
import { videoFrameRate } from '../../../Shared/frameRate'
import { engineExecutionFailed, ensureEnginesReady } from '../engines/engineManager'
import { getBinaryPath } from '../paths'
import { spawnOwnedProcess } from '../processTree'
import { lowerProcessPriority } from '../utils'

export interface RawFfprobeStream {
  index?: number
  codec_type?: string
  codec_name?: string
  profile?: string
  width?: number
  height?: number
  pix_fmt?: string
  color_transfer?: string
  color_primaries?: string
  color_space?: string
  avg_frame_rate?: string
  r_frame_rate?: string
  bit_rate?: string
  channels?: number
  channel_layout?: string
  sample_rate?: string
  tags?: { language?: string; title?: string; handler_name?: string }
  disposition?: { default?: number; attached_pic?: number }
}

export interface RawFfprobeChapter {
  id?: number
  start_time?: string
  end_time?: string
  tags?: { title?: string }
}

export interface RawFfprobeOutput {
  format?: {
    format_name?: string
    duration?: string
    size?: string
    bit_rate?: string
  }
  streams?: RawFfprobeStream[]
  chapters?: RawFfprobeChapter[]
}

const DIRECT_VIDEO_CONTAINERS = new Set(['mp4', 'm4v', 'webm', 'ogv'])
const DIRECT_AUDIO_CONTAINERS = new Set(['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac'])

const CHROMIUM_BASE_VIDEO_CODECS = new Set(['h264', 'vp8', 'vp9', 'av1', 'theora'])
const CHROMIUM_DIRECT_AUDIO_CODECS = new Set([
  'aac',
  'mp3',
  'opus',
  'vorbis',
  'flac',
  'pcm_s16le',
  'pcm_u8',
  'pcm_f32le',
])
const MP4_REMUX_VIDEO_CODECS = new Set(['h264', 'vp9', 'av1', 'hevc'])
const MP4_REMUX_AUDIO_CODECS = new Set(['aac', 'mp3', 'opus', 'flac'])

const PROBE_CACHE_LIMIT = 128
const probeCache = new Map<string, RawFfprobeOutput>()

let hwEncoderPromise: Promise<string | null> | null = null
let cachedHwEncoder: string | null | undefined

export function isFastDirectAudioExt(filePath: string): boolean {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  return DIRECT_AUDIO_CONTAINERS.has(ext)
}

export function isFastDirectVideoExt(filePath: string): boolean {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  return DIRECT_VIDEO_CONTAINERS.has(ext)
}

function isTenBitPixelFormat(pixFmt: string | undefined): boolean {
  if (!pixFmt) return false
  return /(?:10|12|16)(?:le|be)?$/i.test(pixFmt) || /p10|p12|p16/i.test(pixFmt)
}

function isHdrStream(stream: RawFfprobeStream | undefined): boolean {
  if (!stream) return false
  const transfer = (stream.color_transfer ?? '').toLowerCase()
  const primaries = (stream.color_primaries ?? '').toLowerCase()
  return (
    transfer === 'smpte2084' ||
    transfer === 'arib-std-b67' ||
    primaries === 'bt2020' ||
    isTenBitPixelFormat(stream.pix_fmt)
  )
}

function isVideoCodecBrowserPlayable(
  stream: RawFfprobeStream,
  caps?: PlayerClientCapabilities,
): boolean {
  const codec = (stream.codec_name ?? '').toLowerCase()
  if (!codec) return false
  if (codec === 'hevc' || codec === 'h265') {
    return Boolean(caps?.hevc) && !isTenBitPixelFormat(stream.pix_fmt)
  }
  if (codec === 'h264') {
    // Chromium cannot software-decode 10-bit H.264 (Hi10P) reliably.
    if (isTenBitPixelFormat(stream.pix_fmt)) return false
    const profile = (stream.profile ?? '').toLowerCase()
    if (profile.includes('10') || profile.includes('4:2:2') || profile.includes('4:4:4')) {
      return false
    }
    return true
  }
  if (codec === 'av1') return caps?.av1 !== false
  if (codec === 'vp9') return caps?.vp9 !== false
  return CHROMIUM_BASE_VIDEO_CODECS.has(codec)
}

function isAudioCodecBrowserPlayable(
  stream: RawFfprobeStream,
  caps?: PlayerClientCapabilities,
): boolean {
  const codec = (stream.codec_name ?? '').toLowerCase()
  if (!codec) return false
  if (codec === 'ac3') return Boolean(caps?.ac3)
  if (codec === 'eac3') return Boolean(caps?.eac3)
  return CHROMIUM_DIRECT_AUDIO_CODECS.has(codec)
}

function parseFiniteNumber(value: string | number | undefined): number | null {
  if (value === undefined || value === null || value === '') return null
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function buildAudioTrackLabel(stream: RawFfprobeStream, audioIndex: number): string {
  const title = stream.tags?.title?.trim()
  const lang = stream.tags?.language?.trim()
  const codec = (stream.codec_name ?? '').toUpperCase()
  const channels = stream.channels
    ? stream.channels === 1
      ? 'Mono'
      : stream.channels === 2
        ? 'Stereo'
        : stream.channels === 6
          ? '5.1'
          : stream.channels === 8
            ? '7.1'
            : `${stream.channels}ch`
    : ''
  const base =
    title || (lang && lang.toLowerCase() !== 'und' ? lang.toUpperCase() : `Track ${audioIndex + 1}`)
  const details = [codec, channels].filter(Boolean).join(' ')
  return details ? `${base} (${details})` : base
}

export function buildMediaInfoFromProbe(
  raw: RawFfprobeOutput,
  filePath: string,
  caps?: PlayerClientCapabilities,
  hwEncoder: string | null = null,
): PlayerMediaInfo {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  const streams = raw.streams ?? []
  const videoStream = streams.find(s => s.codec_type === 'video' && !s.disposition?.attached_pic)
  const audioStreams = streams.filter(s => s.codec_type === 'audio')

  const audioTracks: PlayerAudioTrack[] = audioStreams.map((stream, audioIndex) => ({
    streamIndex: stream.index ?? audioIndex,
    audioIndex,
    language: stream.tags?.language?.trim() || 'und',
    label: buildAudioTrackLabel(stream, audioIndex),
    codec: (stream.codec_name ?? 'unknown').toLowerCase(),
    channels: stream.channels ?? 2,
    channelLayout: stream.channel_layout,
    sampleRate: parseFiniteNumber(stream.sample_rate) ?? undefined,
    bitrate: parseFiniteNumber(stream.bit_rate) ?? undefined,
    isDefault: Boolean(stream.disposition?.default),
  }))

  const chapters: PlayerChapter[] = (raw.chapters ?? [])
    .map((chapter, idx) => {
      const startSeconds = parseFiniteNumber(chapter.start_time) ?? 0
      const endSeconds = parseFiniteNumber(chapter.end_time) ?? startSeconds
      return {
        id: chapter.id ?? idx,
        title: chapter.tags?.title?.trim() || `Chapter ${idx + 1}`,
        startSeconds,
        endSeconds,
      }
    })
    .filter(c => c.endSeconds >= c.startSeconds)

  const duration = parseFiniteNumber(raw.format?.duration)
  const sizeBytes = parseFiniteNumber(raw.format?.size)
  const bitrate = parseFiniteNumber(raw.format?.bit_rate)
  const fps = videoStream
    ? videoFrameRate([
        {
          codec_type: 'video',
          avg_frame_rate: videoStream.avg_frame_rate,
          r_frame_rate: videoStream.r_frame_rate,
          disposition: videoStream.disposition,
        },
      ])
    : null

  const defaultAudio = audioStreams.find(s => s.disposition?.default) ?? audioStreams[0]

  let recommendedMode: PlaybackMode = 'direct'
  let needsVideoTranscode = false
  let needsAudioTranscode = false

  if (videoStream) {
    const videoOk = isVideoCodecBrowserPlayable(videoStream, caps)
    const audioOk = !defaultAudio || isAudioCodecBrowserPlayable(defaultAudio, caps)
    const containerDirect = DIRECT_VIDEO_CONTAINERS.has(ext)
    const videoCodec = (videoStream.codec_name ?? '').toLowerCase()

    if (containerDirect && videoOk && audioOk) {
      recommendedMode = 'direct'
    } else if (videoOk && MP4_REMUX_VIDEO_CODECS.has(videoCodec)) {
      // Lossless video copy (-c:v copy) into fragmented MP4; transcode audio only if incompatible.
      recommendedMode = 'remux'
      needsVideoTranscode = false
      needsAudioTranscode = Boolean(
        defaultAudio &&
        (!audioOk ||
          !MP4_REMUX_AUDIO_CODECS.has((defaultAudio.codec_name ?? '').toLowerCase()) ||
          (defaultAudio.channels ?? 2) > 2),
      )
    } else {
      recommendedMode = 'transcode'
      needsVideoTranscode = true
      needsAudioTranscode = Boolean(
        defaultAudio &&
        (!audioOk ||
          !MP4_REMUX_AUDIO_CODECS.has((defaultAudio.codec_name ?? '').toLowerCase()) ||
          (defaultAudio.channels ?? 2) > 2),
      )
    }
  } else if (defaultAudio) {
    const audioOk = isAudioCodecBrowserPlayable(defaultAudio, caps)
    const containerDirect = DIRECT_AUDIO_CONTAINERS.has(ext)
    if (containerDirect && audioOk) {
      recommendedMode = 'direct'
    } else {
      recommendedMode = 'transcode'
      needsAudioTranscode = true
    }
  }

  return {
    container: ext.toUpperCase() || (raw.format?.format_name ?? 'UNKNOWN').toUpperCase(),
    duration,
    sizeBytes,
    bitrate,
    videoCodec: videoStream?.codec_name?.toLowerCase() ?? null,
    videoProfile: videoStream?.profile ?? null,
    width: videoStream?.width ?? null,
    height: videoStream?.height ?? null,
    fps,
    pixelFormat: videoStream?.pix_fmt ?? null,
    isHdr: isHdrStream(videoStream),
    audioTracks,
    chapters,
    recommendedMode,
    needsAudioTranscode,
    needsVideoTranscode,
    hwEncoder,
  }
}

export async function runFullFfprobe(
  filePath: string,
  signal?: AbortSignal,
): Promise<RawFfprobeOutput> {
  signal?.throwIfAborted()
  const stat = await fsPromises.stat(filePath)
  if (!stat.isFile() || stat.size <= 0) throw new Error('Media file is empty')
  const cacheKey = `${filePath}:${stat.mtimeMs}:${stat.size}`
  const cached = probeCache.get(cacheKey)
  if (cached) return cached

  await ensureEnginesReady(['ffprobe'])
  signal?.throwIfAborted()
  const ffprobePath = getBinaryPath('ffprobe')
  if (!existsSync(ffprobePath)) throw new Error('ffprobe binary unavailable')

  const raw = await new Promise<RawFfprobeOutput>((resolve, reject) => {
    let stdout = ''
    const child = spawnOwnedProcess(
      ffprobePath,
      [
        '-v',
        'error',
        '-analyzeduration',
        '10000000',
        '-probesize',
        '15000000',
        '-show_entries',
        'format=format_name,duration,size,bit_rate:stream=index,codec_type,codec_name,profile,width,height,pix_fmt,color_transfer,color_primaries,color_space,avg_frame_rate,r_frame_rate,bit_rate,channels,channel_layout,sample_rate:stream_tags=language,title,handler_name:stream_disposition=default,attached_pic:chapter=id,start_time,end_time:chapter_tags=title',
        '-of',
        'json',
        filePath,
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] },
    )
    lowerProcessPriority(child)
    child.on('error', error => engineExecutionFailed('ffprobe', error))

    const onAbort = () => child.kill()
    signal?.addEventListener('abort', onAbort, { once: true })
    if (signal?.aborted) onAbort()

    const timer = setTimeout(() => child.kill(), 12_000)
    timer.unref?.()

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
      if (stdout.length > 2 * 1024 * 1024) child.kill()
    })

    child.on('close', code => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      if (signal?.aborted) return reject(new Error('Probe aborted'))
      if (code !== 0 || !stdout) return reject(new Error(`ffprobe exited with code ${code}`))
      try {
        resolve(JSON.parse(stdout) as RawFfprobeOutput)
      } catch (err) {
        reject(err)
      }
    })
    child.on('error', err => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      reject(err)
    })
  })

  if (probeCache.size >= PROBE_CACHE_LIMIT) {
    const oldest = probeCache.keys().next().value
    if (oldest) probeCache.delete(oldest)
  }
  probeCache.set(cacheKey, raw)
  return raw
}

async function testHwEncoder(ffmpegPath: string, encoder: string): Promise<boolean> {
  return new Promise<boolean>(resolve => {
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'color=c=black:s=256x256:d=0.04:r=25',
      '-frames:v',
      '1',
      '-pix_fmt',
      encoder === 'h264_qsv' ? 'nv12' : 'yuv420p',
      '-c:v',
      encoder,
      '-f',
      'null',
      '-',
    ]
    const child = spawnOwnedProcess(ffmpegPath, args, {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    const timer = setTimeout(() => {
      child.kill()
      resolve(false)
    }, 4500)
    timer.unref?.()
    child.on('error', () => {
      clearTimeout(timer)
      resolve(false)
    })
    child.on('close', code => {
      clearTimeout(timer)
      resolve(code === 0)
    })
  })
}

export async function detectVideoHwEncoder(): Promise<string | null> {
  if (cachedHwEncoder !== undefined) return cachedHwEncoder
  if (hwEncoderPromise) return hwEncoderPromise

  hwEncoderPromise = (async () => {
    try {
      await ensureEnginesReady(['ffmpeg'])
      const ffmpegPath = getBinaryPath('ffmpeg')
      if (!existsSync(ffmpegPath)) return null
      const candidates =
        process.platform === 'win32'
          ? ['h264_nvenc', 'h264_qsv', 'h264_amf']
          : process.platform === 'darwin'
            ? ['h264_videotoolbox']
            : ['h264_nvenc', 'h264_vaapi']
      for (const encoder of candidates) {
        if (await testHwEncoder(ffmpegPath, encoder)) {
          cachedHwEncoder = encoder
          return encoder
        }
      }
    } catch {
      // Fall back cleanly to software libx264.
    }
    cachedHwEncoder = null
    return null
  })().finally(() => {
    hwEncoderPromise = null
  })

  return hwEncoderPromise
}

export async function probePlayerMedia(
  filePath: string,
  caps?: PlayerClientCapabilities,
  signal?: AbortSignal,
): Promise<PlayerMediaInfo> {
  const [raw, hwEncoder] = await Promise.all([
    runFullFfprobe(filePath, signal),
    detectVideoHwEncoder().catch(() => null),
  ])
  return buildMediaInfoFromProbe(raw, filePath, caps, hwEncoder)
}

export interface StreamFfmpegOptions {
  filePath: string
  kind: 'video' | 'audio'
  mode: 'remux' | 'transcode'
  startSeconds: number
  audioTrackIndex: number
  copyAudio: boolean
  hwEncoder: string | null
  videoWidth?: number | null
  videoHeight?: number | null
}

export function buildLivePlaybackFfmpegArgs(options: StreamFfmpegOptions): {
  args: string[]
  contentType: string
} {
  const {
    filePath,
    kind,
    mode,
    startSeconds,
    audioTrackIndex,
    copyAudio,
    hwEncoder,
    videoWidth,
    videoHeight,
  } = options

  const safeStart = Number.isFinite(startSeconds) && startSeconds > 0.05 ? startSeconds : 0
  const safeAudioIdx =
    Number.isInteger(audioTrackIndex) && audioTrackIndex >= 0 ? audioTrackIndex : 0
  const threads = String(Math.max(2, Math.min(6, Math.floor(os.availableParallelism() / 2))))

  const inputArgs: string[] = [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-fflags',
    '+genpts+discardcorrupt',
  ]
  if (safeStart > 0) {
    inputArgs.push('-ss', safeStart.toFixed(3))
  }
  inputArgs.push('-i', filePath)

  if (kind === 'audio') {
    return {
      contentType: 'audio/mpeg',
      args: [
        ...inputArgs,
        '-vn',
        '-sn',
        '-dn',
        '-map',
        `0:a:${safeAudioIdx}?`,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '320k',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-avoid_negative_ts',
        'make_zero',
        '-f',
        'mp3',
        'pipe:1',
      ],
    }
  }

  const mapArgs = ['-map', '0:v:0', '-map', `0:a:${safeAudioIdx}?`, '-sn', '-dn']
  const audioArgs = copyAudio
    ? ['-c:a', 'copy']
    : ['-c:a', 'aac', '-b:a', '256k', '-ac', '2', '-ar', '48000']

  let videoArgs: string[]
  if (mode === 'remux') {
    videoArgs = ['-c:v', 'copy']
  } else {
    // Hardware H.264 encoders cap at 4096x4096; fall back to libx264 for 8K streams.
    const fitsHwLimits =
      (!videoWidth || videoWidth <= 4096) && (!videoHeight || videoHeight <= 4096)
    const activeHw = fitsHwLimits ? hwEncoder : null

    if (activeHw === 'h264_nvenc') {
      videoArgs = [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
        '-c:v',
        'h264_nvenc',
        '-preset',
        'p1',
        '-tune',
        'll',
        '-rc',
        'vbr',
        '-cq',
        '22',
        '-b:v',
        '0',
      ]
    } else if (activeHw === 'h264_qsv') {
      videoArgs = [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=nv12',
        '-c:v',
        'h264_qsv',
        '-preset',
        'veryfast',
        '-global_quality',
        '22',
      ]
    } else if (activeHw === 'h264_amf') {
      videoArgs = [
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
        '-c:v',
        'h264_amf',
        '-usage',
        'lowlatency',
        '-quality',
        'speed',
        '-rc',
        'cqp',
        '-qp_i',
        '22',
        '-qp_p',
        '22',
      ]
    } else {
      videoArgs = [
        '-threads',
        threads,
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-c:v',
        'libx264',
        '-preset',
        'ultrafast',
        '-tune',
        'zerolatency',
        '-crf',
        '22',
        '-pix_fmt',
        'yuv420p',
      ]
    }
  }

  return {
    contentType: 'video/mp4',
    args: [
      ...inputArgs,
      ...mapArgs,
      ...videoArgs,
      ...audioArgs,
      '-avoid_negative_ts',
      'make_zero',
      '-movflags',
      'frag_keyframe+empty_moov+default_base_moof',
      '-f',
      'mp4',
      'pipe:1',
    ],
  }
}
