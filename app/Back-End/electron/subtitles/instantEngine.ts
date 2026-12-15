// Instant Smart Subtitle Engine: 0-MB YouTube/platform captions, LRCLIB synced song lyrics,
// embedded subtitle track extraction, and batched fast neural translation.
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  isSubtitleLanguage,
  type SubtitleCue,
  type SubtitleLanguage,
  type SubtitleOrigin,
} from '../../../Shared/localSubtitles'
import { parseLrcToCues, parseVttOrSrtToCues } from '../../../Shared/subtitleCues'
import {
  isYouTubeAuthRequiredError,
  isYouTubeUrl,
  YOUTUBE_AUTH_REQUIRED_CODE,
} from '../../../Shared/platforms/youtube'
import { isAuthRequiredError, PLATFORM_AUTH_REQUIRED_CODE } from '../../../Shared/cookieVault'
import { withVaultCookieFile } from '../services/cookieVaultService'
import { ensureEnginesReady } from '../engines/engineManager'
import { checkJsRuntime, getJsRuntimeArgs } from '../engines/ytdlpService'
import { getBinaryPath } from '../paths'
import { type MediaProbe, subtitleLanguageTag } from '../services/mediaService'
import { type SubtitleProcesses } from './process'

const DEFAULT_LRCLIB_BASE = 'https://lrclib.net'
const DEFAULT_TRANSLATE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single'
const LRCLIB_USER_AGENT = 'CortexDL/2.7.0 (https://github.com/cortexdl)'
const MAX_HTTP_BYTES = 5 * 1024 * 1024

const ISO3_TO_ISO2: Record<string, string> = {
  ara: 'ar',
  eng: 'en',
  fra: 'fr',
  fre: 'fr',
  deu: 'de',
  ger: 'de',
  spa: 'es',
  ita: 'it',
  por: 'pt',
  rus: 'ru',
  tur: 'tr',
  jpn: 'ja',
  kor: 'ko',
  zho: 'zh',
  chi: 'zh',
  hin: 'hi',
  fas: 'fa',
  per: 'fa',
  urd: 'ur',
  nld: 'nl',
  dut: 'nl',
  pol: 'pl',
  ukr: 'uk',
}

const BITMAP_SUBTITLE_CODECS = new Set([
  'hdmv_pgs_subtitle',
  'pgssub',
  'dvd_subtitle',
  'dvdsub',
  'dvb_subtitle',
  'dvbsub',
  'xsub',
])

export type InstantSubtitleResult = {
  cues: SubtitleCue[]
  duration: number
  language: string
  alreadyTargetLanguage?: boolean
  name: string
  origin: SubtitleOrigin
  originDetail: string
}

export type PlatformVideoMeta = {
  title: string
  artist?: string
  track?: string
  duration?: number
  language?: string
}

export type PlatformCaptionsOutcome = {
  result: InstantSubtitleResult | null
  meta: PlatformVideoMeta
}

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>

export function normalizeSubtitleLanguageCode(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return ''
  const lower = raw.trim().toLowerCase().replace(/_/g, '-')
  if (!lower || lower === 'und' || lower === 'auto') return ''
  const base = lower.split('-')[0]
  if (ISO3_TO_ISO2[base]) return ISO3_TO_ISO2[base]
  if (isSubtitleLanguage(base)) return base
  if (base === 'zh') return 'zh'
  return base
}

const GENERIC_FILENAME_RE =
  /^(?:watch|video|audio|track|song|music|clip|download|recording|voice|media|file|untitled|sample|new[\s_-]*recording|vid|aud|img|mov|rec|stream)[\s_-]*\d*$/i

function normalizeSearchChars(text: string): string {
  return text
    .replace(/[øØ]/g, 'o')
    .replace(/[łŁ]/g, 'l')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function cleanMediaSearchTitle(raw: string): {
  artist?: string
  title: string
  query: string
} {
  let cleaned = raw
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/_/g, ' ')
    .replace(
      /\[[^\]]*(?:official|video|audio|lyrics?|hd|4k|hq|mv|visualizer|live|remix|version|dark|rock|pop|hip.?hop|rap|explicit|clean|prod\.?|topic|sub|esp|eng|ar)[^\]]*\]/gi,
      ' ',
    )
    .replace(
      /\([^)]*(?:official|video|audio|lyrics?|hd|4k|hq|mv|visualizer|live|explicit|clean|prod\.?|ft\.?|feat\.?|audio\s+only|slowed|reverb|sped\s+up|nightcore)[^)]*\)/gi,
      ' ',
    )
    .replace(
      /\b(?:official\s+(?:music\s+)?video|official\s+audio|lyric\s+video|music\s+video|4k\s+remaster|hd\s+remaster|dark\s+alternative\s+rock|alternative\s+rock|indie\s+rock|hard\s+rock|heavy\s+metal|slowed\s*\+?\s*reverb|sped\s+up|nightcore|1080p|720p|4k|320kbps|flac)\b/gi,
      ' ',
    )
    .replace(/\s*\|\s*.*$/u, '')
    .replace(/\s+#\S+/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()

  if (!cleaned) {
    cleaned = raw
      .replace(/\.[a-z0-9]{2,5}$/i, '')
      .replace(/_/g, ' ')
      .trim()
  }

  // Detect "Artist - Track" / "Artist — Track" / "Artist – Track" patterns.
  const dashSplit = cleaned.split(/\s+[—–-]\s+/)
  if (dashSplit.length >= 2) {
    const artist = dashSplit[0].trim()
    const title = dashSplit.slice(1).join(' - ').trim()
    if (artist && title) {
      return { artist, title, query: `${artist} ${title}` }
    }
  }
  return { title: cleaned, query: cleaned }
}

// Lightweight script heuristic to guess lyric language when LRCLIB doesn't return one.
export function detectScriptLanguage(cues: SubtitleCue[]): string {
  const sample = cues
    .slice(0, 20)
    .map(c => c.text)
    .join(' ')
  if (!sample.trim()) return 'auto'
  const count = (re: RegExp) => (sample.match(re) ?? []).length
  const totalLetters = Math.max(1, count(/\p{L}/gu))
  if (count(/[\u0600-\u06FF]/gu) / totalLetters > 0.35) {
    if (/[پچژگ]/u.test(sample)) return 'fa'
    if (/[ٹڈڑںے]/u.test(sample)) return 'ur'
    return 'ar'
  }
  if (count(/[\u3040-\u30FF]/gu) / totalLetters > 0.15) return 'ja'
  if (count(/[\uAC00-\uD7AF]/gu) / totalLetters > 0.25) return 'ko'
  if (count(/[\u4E00-\u9FFF]/gu) / totalLetters > 0.3) return 'zh'
  if (count(/[\u0400-\u04FF]/gu) / totalLetters > 0.35) {
    return /[іїєґ]/iu.test(sample) ? 'uk' : 'ru'
  }
  if (count(/[\u0900-\u097F]/gu) / totalLetters > 0.35) return 'hi'
  return 'auto'
}

async function fetchBoundedText(
  url: string,
  options: {
    signal: AbortSignal
    timeoutMs?: number
    headers?: Record<string, string>
    fetchImpl?: FetchLike
  },
): Promise<{ status: number; text: string }> {
  const fetchFn = options.fetchImpl ?? fetch
  const controller = new AbortController()
  const onAbort = () => controller.abort()
  options.signal.addEventListener('abort', onAbort, { once: true })
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 12000)
  try {
    const response = await fetchFn(url, {
      method: 'GET',
      headers: options.headers,
      signal: controller.signal,
    })
    const buf = await response.arrayBuffer()
    if (buf.byteLength > MAX_HTTP_BYTES) {
      throw new Error('Response exceeded maximum subtitle size')
    }
    const text = new TextDecoder('utf-8').decode(buf)
    return { status: response.status, text }
  } catch (error) {
    options.signal.throwIfAborted()
    throw error
  } finally {
    clearTimeout(timer)
    options.signal.removeEventListener('abort', onAbort)
  }
}

type YtDlpTrackFormat = { ext?: string; url?: string; name?: string }
type YtDlpInfoJson = {
  title?: string
  track?: string
  artist?: string
  creator?: string
  uploader?: string
  duration?: number
  language?: string
  subtitles?: Record<string, YtDlpTrackFormat[]>
  automatic_captions?: Record<string, YtDlpTrackFormat[]>
}

function findTrackKey(
  map: Record<string, YtDlpTrackFormat[]> | undefined,
  lang: string,
  preferOrig = false,
): string | null {
  if (!map) return null
  const keys = Object.keys(map).filter(
    k => k !== 'live_chat' && Array.isArray(map[k]) && map[k].length,
  )
  if (!keys.length) return null
  const want = normalizeSubtitleLanguageCode(lang)
  if (!want) return null
  if (preferOrig) {
    const origExact = keys.find(k => k.toLowerCase() === `${want}-orig`)
    if (origExact) return origExact
  }
  const exact = keys.find(k => k.toLowerCase() === want)
  if (exact) return exact
  const prefix = keys.find(k => normalizeSubtitleLanguageCode(k) === want)
  return prefix ?? null
}

function selectCaptionTrack(
  info: YtDlpInfoJson,
  sourceLanguage: SubtitleLanguage | 'auto',
  targetLanguage: SubtitleLanguage | 'original',
): {
  key: string
  language: string
  isAuto: boolean
  alreadyTargetLanguage: boolean
  formats: YtDlpTrackFormat[]
} | null {
  const manual = info.subtitles ?? {}
  const auto = info.automatic_captions ?? {}
  const videoLang = normalizeSubtitleLanguageCode(info.language)

  // 1. If the video already has HUMAN-written captions in the exact requested target language, grab them directly!
  if (targetLanguage !== 'original') {
    const nativeTargetKey = findTrackKey(manual, targetLanguage)
    if (nativeTargetKey) {
      return {
        key: nativeTargetKey,
        language: targetLanguage,
        isAuto: false,
        alreadyTargetLanguage: true,
        formats: manual[nativeTargetKey],
      }
    }
  }

  // 2. If user specified a spoken language, prefer manual then auto in that language.
  if (sourceLanguage !== 'auto') {
    const manualKey = findTrackKey(manual, sourceLanguage)
    if (manualKey) {
      return {
        key: manualKey,
        language: sourceLanguage,
        isAuto: false,
        alreadyTargetLanguage: targetLanguage === sourceLanguage || targetLanguage === 'original',
        formats: manual[manualKey],
      }
    }
    const autoKey = findTrackKey(auto, sourceLanguage, true)
    if (autoKey) {
      return {
        key: autoKey,
        language: sourceLanguage,
        isAuto: true,
        alreadyTargetLanguage: targetLanguage === sourceLanguage || targetLanguage === 'original',
        formats: auto[autoKey],
      }
    }
  }

  // 3. Auto-detect: prefer manual captions in video's original language -> English -> first manual track.
  const manualKeys = Object.keys(manual).filter(
    k => k !== 'live_chat' && Array.isArray(manual[k]) && manual[k].length,
  )
  if (manualKeys.length) {
    const picked =
      (videoLang ? findTrackKey(manual, videoLang) : null) ??
      findTrackKey(manual, 'en') ??
      manualKeys[0]
    const norm = normalizeSubtitleLanguageCode(picked) || videoLang || 'en'
    return {
      key: picked,
      language: norm,
      isAuto: false,
      alreadyTargetLanguage: targetLanguage === 'original' || targetLanguage === norm,
      formats: manual[picked],
    }
  }

  // 4. Fallback to automatic captions: prefer *-orig (authentic source track), then videoLang, then targetLang, then en.
  const autoKeys = Object.keys(auto).filter(
    k => k !== 'live_chat' && Array.isArray(auto[k]) && auto[k].length,
  )
  if (autoKeys.length) {
    const origKey = autoKeys.find(k => /-orig$/i.test(k))
    const picked =
      (videoLang ? findTrackKey(auto, videoLang, true) : null) ??
      origKey ??
      findTrackKey(auto, 'en', true) ??
      (targetLanguage !== 'original' ? findTrackKey(auto, targetLanguage) : null) ??
      autoKeys[0]
    const norm = normalizeSubtitleLanguageCode(picked) || videoLang || 'en'
    return {
      key: picked,
      language: norm,
      isAuto: true,
      alreadyTargetLanguage: targetLanguage === 'original' || targetLanguage === norm,
      formats: auto[picked],
    }
  }

  return null
}

// Fetches YouTube / platform captions instantaneously via yt-dlp metadata + VTT without downloading video/audio.
export async function fetchPlatformCaptions(
  url: string,
  options: {
    sourceLanguage: SubtitleLanguage | 'auto'
    targetLanguage: SubtitleLanguage | 'original'
    tempDir: string
    fetchImpl?: FetchLike
  },
  processes: SubtitleProcesses,
  signal: AbortSignal,
): Promise<PlatformCaptionsOutcome> {
  await ensureEnginesReady(['yt-dlp', 'deno'])
  await checkJsRuntime()
  signal.throwIfAborted()

  const baseArgs = [
    '--ignore-config',
    '--no-playlist',
    '--no-warnings',
    '--skip-download',
    '--retries',
    '0',
    '--extractor-retries',
    '0',
    '--socket-timeout',
    '15',
    ...getJsRuntimeArgs(),
  ]

  let stdout = ''
  let usedCookies = false
  const runDump = async (extraArgs: string[] = []): Promise<string> => {
    let out = ''
    await processes.run(
      getBinaryPath('yt-dlp'),
      [...baseArgs, '--dump-single-json', ...extraArgs, url],
      chunk => {
        out += chunk
      },
    )
    return out
  }

  try {
    stdout = await runDump()
  } catch (error) {
    if (signal.aborted) throw error
    const needsAuth = isYouTubeUrl(url)
      ? isYouTubeAuthRequiredError(error)
      : isAuthRequiredError(error)
    if (!needsAuth) throw error
    let fetched = false
    try {
      const vaultAttempt = await withVaultCookieFile(url, signal, async cookieArgs => {
        stdout = await runDump(cookieArgs)
      })
      if (vaultAttempt.matched) {
        fetched = true
        usedCookies = true
      }
    } catch (vaultError) {
      if (signal.aborted) throw vaultError
      const vaultAuth = isYouTubeUrl(url)
        ? isYouTubeAuthRequiredError(vaultError)
        : isAuthRequiredError(vaultError)
      if (!vaultAuth) throw vaultError
    }
    if (!fetched) {
      throw new Error(isYouTubeUrl(url) ? YOUTUBE_AUTH_REQUIRED_CODE : PLATFORM_AUTH_REQUIRED_CODE)
    }
  }

  signal.throwIfAborted()
  const jsonStart = stdout.indexOf('{')
  const jsonEnd = stdout.lastIndexOf('}')
  if (jsonStart < 0 || jsonEnd <= jsonStart) {
    throw new Error('SMART_SUBTITLES_METADATA_FAILED')
  }
  const info = JSON.parse(stdout.slice(jsonStart, jsonEnd + 1)) as YtDlpInfoJson
  const meta: PlatformVideoMeta = {
    title: info.title?.trim() || 'Video subtitles',
    artist: info.artist?.trim() || info.creator?.trim() || undefined,
    track: info.track?.trim() || undefined,
    duration: typeof info.duration === 'number' && info.duration > 0 ? info.duration : undefined,
    language: normalizeSubtitleLanguageCode(info.language) || undefined,
  }

  const chosen = selectCaptionTrack(info, options.sourceLanguage, options.targetLanguage)
  if (!chosen) {
    return { result: null, meta }
  }

  // Fast path: fetch the VTT/SRT URL directly (~200ms) when public, falling back to yt-dlp --write-subs.
  let rawSubtitle = ''
  const vttFormat =
    chosen.formats.find(f => f.ext === 'vtt' && f.url) ??
    chosen.formats.find(f => f.ext === 'srt' && f.url)
  if (vttFormat?.url && !usedCookies) {
    try {
      const res = await fetchBoundedText(vttFormat.url, {
        signal,
        timeoutMs: 10000,
        fetchImpl: options.fetchImpl,
      })
      if (res.status >= 200 && res.status < 300 && /-->/.test(res.text)) {
        rawSubtitle = res.text
      }
    } catch {
      signal.throwIfAborted()
    }
  }

  if (!rawSubtitle) {
    const outTemplate = path.join(options.tempDir, 'instant-cap.%(ext)s')
    const writeArgs = [
      ...baseArgs,
      chosen.isAuto ? '--write-auto-subs' : '--write-subs',
      '--sub-langs',
      chosen.key,
      '--sub-format',
      'vtt/srt/best',
      '--convert-subs',
      'vtt',
      '--ffmpeg-location',
      path.dirname(getBinaryPath('ffmpeg')),
      '-o',
      outTemplate,
    ]
    if (usedCookies) {
      await withVaultCookieFile(url, signal, cookieArgs =>
        processes.run(getBinaryPath('yt-dlp'), [...writeArgs, ...cookieArgs, url]),
      )
    } else {
      await processes.run(getBinaryPath('yt-dlp'), [...writeArgs, url])
    }
    const entries = await fs.readdir(options.tempDir)
    const subFile = entries.find(name => /\.(vtt|srt)$/i.test(name))
    if (subFile) {
      rawSubtitle = await fs.readFile(path.join(options.tempDir, subFile), 'utf8')
    }
  }

  if (!rawSubtitle.trim()) {
    return { result: null, meta }
  }

  let parsed: { cues: SubtitleCue[]; duration: number }
  try {
    parsed = parseVttOrSrtToCues(rawSubtitle, meta.duration)
  } catch {
    return { result: null, meta }
  }

  return {
    meta,
    result: {
      cues: parsed.cues,
      duration: parsed.duration,
      language: chosen.language,
      alreadyTargetLanguage: chosen.alreadyTargetLanguage,
      name: meta.title,
      origin: 'youtube-captions',
      originDetail: chosen.isAuto
        ? `${chosen.language.toUpperCase()} · Auto CC`
        : `${chosen.language.toUpperCase()} · CC`,
    },
  }
}

type LrcLibRecord = {
  id?: number
  trackName?: string
  artistName?: string
  albumName?: string
  duration?: number
  instrumental?: boolean
  syncedLyrics?: string | null
  plainLyrics?: string | null
}

function tokenize(text: string): Set<string> {
  return new Set(
    normalizeSearchChars(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .split(/\s+/)
      .filter(token => token.length >= 2),
  )
}

function overlapRatio(needles: Set<string>, haystack: Set<string>): number {
  if (!needles.size) return 1
  let hits = 0
  for (const token of needles) {
    if (haystack.has(token)) hits++
  }
  return hits / needles.size
}

function scoreLrcCandidate(
  item: LrcLibRecord,
  criteria: {
    artistTokens: Set<string>
    trackTokens: Set<string>
    queryTokens: Set<string>
    durationSec?: number
  },
): number {
  if (!item.syncedLyrics || !item.syncedLyrics.trim() || item.instrumental) return -1

  // Strict duration guardrail: reject candidates whose length doesn't match the real media.
  let durationBonus = 0
  if (
    criteria.durationSec &&
    criteria.durationSec > 0 &&
    typeof item.duration === 'number' &&
    item.duration > 0
  ) {
    const diff = Math.abs(item.duration - criteria.durationSec)
    const maxTolerance = Math.min(15, Math.max(8, criteria.durationSec * 0.1))
    if (diff > maxTolerance) return -1
    if (diff <= 3) durationBonus = 50
    else if (diff <= 8) durationBonus = 32
    else durationBonus = 18
  }

  const candArtist = tokenize(item.artistName ?? '')
  const candTrack = tokenize(item.trackName ?? '')
  const candAll = new Set([...candArtist, ...candTrack])

  // Strict artist + track relevance checks so unrelated songs sharing 1 word never match.
  if (criteria.artistTokens.size > 0) {
    const artistMatch = Math.max(
      overlapRatio(criteria.artistTokens, candArtist),
      overlapRatio(criteria.artistTokens, candAll) * 0.85,
    )
    if (artistMatch < 0.5) return -1
  }
  if (criteria.trackTokens.size > 0) {
    const trackMatch = Math.max(
      overlapRatio(criteria.trackTokens, candTrack),
      overlapRatio(criteria.trackTokens, candAll) * 0.85,
    )
    if (trackMatch < 0.6) return -1
  }

  const totalOverlap = overlapRatio(criteria.queryTokens, candAll)
  if (criteria.queryTokens.size > 0 && totalOverlap < 0.6) return -1

  let score = 20 + durationBonus + Math.round(totalOverlap * 40)
  const lineCount = (item.syncedLyrics.match(/\[\d{1,3}:\d{2}/g) ?? []).length
  if (lineCount >= 8) score += 10
  return score
}

// Queries LRCLIB (free, open-source, no API key) for strictly verified synced song lyrics.
export async function fetchSyncedLyrics(
  options: {
    query?: string
    artist?: string
    track?: string
    durationSec?: number
    baseUrl?: string
    fetchImpl?: FetchLike
  },
  signal: AbortSignal,
): Promise<InstantSubtitleResult | null> {
  const baseUrl = (options.baseUrl ?? DEFAULT_LRCLIB_BASE).replace(/\/+$/, '')
  const headers = { 'User-Agent': LRCLIB_USER_AGENT, Accept: 'application/json' }
  const cleanedFromQuery = options.query ? cleanMediaSearchTitle(options.query) : null
  const artist = options.artist?.trim() || cleanedFromQuery?.artist
  const track = options.track?.trim() || cleanedFromQuery?.title
  const searchQuery = (cleanedFromQuery?.query || [artist, track].filter(Boolean).join(' ')).trim()

  if (!searchQuery && !track) return null
  // Never hit LRCLIB with generic uninformative filenames like "watch_5" or "audio_1".
  if (!artist && GENERIC_FILENAME_RE.test(track ?? searchQuery)) return null

  const candidates: LrcLibRecord[] = []

  // 1. Exact lookup via /api/get when both artist and track are known.
  if (artist && track) {
    const params = new URLSearchParams({
      artist_name: artist,
      track_name: track,
    })
    if (options.durationSec && Number.isFinite(options.durationSec) && options.durationSec > 0) {
      params.set('duration', String(Math.round(options.durationSec)))
    }
    try {
      const res = await fetchBoundedText(`${baseUrl}/api/get?${params.toString()}`, {
        signal,
        timeoutMs: 8000,
        headers,
        fetchImpl: options.fetchImpl,
      })
      if (res.status === 200) {
        const record = JSON.parse(res.text) as LrcLibRecord
        if (record?.syncedLyrics?.trim()) candidates.push(record)
      }
    } catch {
      signal.throwIfAborted()
    }
  }

  // 2. Search lookup via /api/search if exact match didn't return synced lyrics.
  if (!candidates.length) {
    const normalizedCombined = normalizeSearchChars(
      [artist, track].filter(Boolean).join(' ').trim(),
    )
    const queriesToTry = Array.from(
      new Set(
        [
          [artist, track].filter(Boolean).join(' ').trim(),
          normalizedCombined,
          !artist ? (track?.trim() ?? '') : '',
        ].filter(Boolean),
      ),
    )

    for (const q of queriesToTry) {
      signal.throwIfAborted()
      try {
        const res = await fetchBoundedText(`${baseUrl}/api/search?q=${encodeURIComponent(q)}`, {
          signal,
          timeoutMs: 9000,
          headers,
          fetchImpl: options.fetchImpl,
        })
        if (res.status === 200) {
          const list = JSON.parse(res.text) as LrcLibRecord[]
          if (Array.isArray(list)) {
            const withSynced = list.filter(item => item?.syncedLyrics?.trim() && !item.instrumental)
            if (withSynced.length) {
              candidates.push(...withSynced)
              break
            }
          }
        }
      } catch {
        signal.throwIfAborted()
      }
    }
  }

  if (!candidates.length) return null

  const criteria = {
    artistTokens: artist ? tokenize(artist) : new Set<string>(),
    trackTokens: track ? tokenize(track) : new Set<string>(),
    queryTokens: tokenize([artist, track, searchQuery].filter(Boolean).join(' ')),
    durationSec: options.durationSec,
  }
  const scored = candidates
    .map(item => ({ item, score: scoreLrcCandidate(item, criteria) }))
    .filter(entry => entry.score >= 50)
    .sort((a, b) => b.score - a.score)

  for (const { item: best } of scored) {
    if (!best.syncedLyrics) continue
    try {
      const parsed = parseLrcToCues(best.syncedLyrics, options.durationSec ?? best.duration)
      const displayName =
        best.artistName && best.trackName
          ? `${best.artistName} — ${best.trackName}`
          : best.trackName || searchQuery
      return {
        cues: parsed.cues,
        duration: parsed.duration,
        language: detectScriptLanguage(parsed.cues),
        name: displayName,
        origin: 'lrclib-lyrics',
        originDetail: displayName,
      }
    } catch {
      continue
    }
  }

  return null
}

// Extracts an embedded text subtitle track from a local MKV/MP4/WebM container in <1s.
export async function extractEmbeddedSubtitles(
  filePath: string,
  probe: MediaProbe,
  options: {
    sourceLanguage: SubtitleLanguage | 'auto'
    targetLanguage: SubtitleLanguage | 'original'
    tempDir: string
  },
  processes: SubtitleProcesses,
  signal: AbortSignal,
): Promise<InstantSubtitleResult | null> {
  const subtitleStreams = (probe.streams ?? [])
    .filter(s => s.codec_type === 'subtitle')
    .map((stream, subIndex) => ({ stream, subIndex }))
    .filter(({ stream }) => !BITMAP_SUBTITLE_CODECS.has((stream.codec_name ?? '').toLowerCase()))

  if (!subtitleStreams.length) return null

  const matchesLang = (stream: NonNullable<MediaProbe['streams']>[number], lang: string) => {
    const raw = (stream.tags?.language ?? '').toLowerCase()
    if (!raw) return false
    const norm = normalizeSubtitleLanguageCode(raw)
    return norm === lang || raw === subtitleLanguageTag(lang)
  }

  let picked = subtitleStreams[0]
  let alreadyTargetLanguage = false

  if (options.targetLanguage !== 'original') {
    const directTarget = subtitleStreams.find(item =>
      matchesLang(item.stream, options.targetLanguage),
    )
    if (directTarget) {
      picked = directTarget
      alreadyTargetLanguage = true
    }
  }
  if (!alreadyTargetLanguage && options.sourceLanguage !== 'auto') {
    const sourceMatch = subtitleStreams.find(item =>
      matchesLang(item.stream, options.sourceLanguage),
    )
    if (sourceMatch) picked = sourceMatch
  }

  const outVtt = path.join(options.tempDir, 'embedded.vtt')
  await ensureEnginesReady(['ffmpeg'])
  signal.throwIfAborted()
  await processes.run(getBinaryPath('ffmpeg'), [
    '-y',
    '-v',
    'error',
    '-i',
    filePath,
    '-map',
    `0:s:${picked.subIndex}`,
    '-c:s',
    'webvtt',
    outVtt,
  ])
  const rawVtt = await fs.readFile(outVtt, 'utf8')
  const duration = Number(probe.format?.duration)
  const parsed = parseVttOrSrtToCues(rawVtt, Number.isFinite(duration) ? duration : undefined)
  const detectedLang =
    normalizeSubtitleLanguageCode(picked.stream.tags?.language) ||
    detectScriptLanguage(parsed.cues) ||
    'auto'

  return {
    cues: parsed.cues,
    duration: parsed.duration,
    language: detectedLang,
    alreadyTargetLanguage:
      alreadyTargetLanguage ||
      options.targetLanguage === 'original' ||
      (detectedLang !== 'auto' && detectedLang === options.targetLanguage),
    name: path.parse(filePath).name,
    origin: 'embedded-track',
    originDetail:
      picked.stream.tags?.title ||
      (detectedLang !== 'auto' ? detectedLang.toUpperCase() : `Track #${picked.subIndex + 1}`),
  }
}

async function translateTextRequest(
  text: string,
  sourceLang: string,
  targetLang: string,
  options: {
    signal: AbortSignal
    endpointUrl?: string
    fetchImpl?: FetchLike
  },
): Promise<{ translated: string; detectedLanguage?: string }> {
  const endpoint = options.endpointUrl ?? DEFAULT_TRANSLATE_ENDPOINT
  const sl = sourceLang && sourceLang !== 'auto' ? sourceLang : 'auto'
  const params = new URLSearchParams({
    client: 'gtx',
    sl,
    tl: targetLang,
    dt: 't',
    q: text,
  })
  const separator = endpoint.includes('?') ? '&' : '?'
  const url = `${endpoint}${separator}${params.toString()}`

  let lastError: unknown = null
  for (let attempt = 0; attempt < 2; attempt++) {
    options.signal.throwIfAborted()
    try {
      const res = await fetchBoundedText(url, {
        signal: options.signal,
        timeoutMs: 15000,
        fetchImpl: options.fetchImpl,
      })
      if (res.status === 429 || res.status >= 500) {
        lastError = new Error(`Translate HTTP ${res.status}`)
        await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)))
        continue
      }
      if (res.status < 200 || res.status >= 300) {
        throw new Error(`SMART_SUBTITLES_TRANSLATE_FAILED`)
      }
      const data = JSON.parse(res.text) as [Array<[string, ...unknown[]]>, unknown, string?]
      if (!Array.isArray(data) || !Array.isArray(data[0])) {
        throw new Error('SMART_SUBTITLES_TRANSLATE_FAILED')
      }
      const translated = data[0]
        .map(seg => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
      const detectedLanguage =
        typeof data[2] === 'string' ? normalizeSubtitleLanguageCode(data[2]) : undefined
      return { translated, detectedLanguage }
    } catch (error) {
      options.signal.throwIfAborted()
      lastError = error
      if (attempt === 0) {
        await new Promise(resolve => setTimeout(resolve, 400))
      }
    }
  }
  throw lastError instanceof Error && lastError.message === 'SMART_SUBTITLES_TRANSLATE_FAILED'
    ? lastError
    : new Error('SMART_SUBTITLES_TRANSLATE_FAILED')
}

// Batched, deduplicated zero-MB neural translation with guaranteed 1:1 cue alignment.
export async function translateCuesFast(
  cues: SubtitleCue[],
  sourceLanguage: string,
  targetLanguage: SubtitleLanguage,
  signal: AbortSignal,
  onProgress?: (percent: number) => void,
  options?: {
    endpointUrl?: string
    fetchImpl?: FetchLike
    batchSize?: number
    maxBatchChars?: number
  },
): Promise<{ cues: SubtitleCue[]; detectedSourceLanguage?: string }> {
  const maxLines = Math.max(1, options?.batchSize ?? 16)
  const maxChars = Math.max(120, options?.maxBatchChars ?? 1200)

  // Deduplicate unique cue lines (choruses & repeated phrases translate once!).
  const uniqueOrder: string[] = []
  const seen = new Set<string>()
  for (const cue of cues) {
    const cleanOrig = cue.original.replace(/[\r\n]+/g, ' ').trim()
    if (!seen.has(cleanOrig)) {
      seen.add(cleanOrig)
      uniqueOrder.push(cleanOrig)
    }
  }

  const batches: string[][] = []
  let currentBatch: string[] = []
  let currentChars = 0
  for (const line of uniqueOrder) {
    if (
      currentBatch.length > 0 &&
      (currentBatch.length >= maxLines || currentChars + line.length + 1 > maxChars)
    ) {
      batches.push(currentBatch)
      currentBatch = []
      currentChars = 0
    }
    currentBatch.push(line)
    currentChars += line.length + 1
  }
  if (currentBatch.length) batches.push(currentBatch)

  const translations = new Map<string, string>()
  let detectedSourceLanguage: string | undefined
  let completedUnique = 0

  for (const batch of batches) {
    signal.throwIfAborted()
    const payload = batch.join('\n')
    const result = await translateTextRequest(payload, sourceLanguage, targetLanguage, {
      signal,
      endpointUrl: options?.endpointUrl,
      fetchImpl: options?.fetchImpl,
    })
    if (!detectedSourceLanguage && result.detectedLanguage) {
      detectedSourceLanguage = result.detectedLanguage
    }
    const splitLines = result.translated.split('\n').map(l => l.trim())

    if (splitLines.length === batch.length && splitLines.every(Boolean)) {
      for (let i = 0; i < batch.length; i++) {
        translations.set(batch[i], splitLines[i])
      }
      completedUnique += batch.length
      onProgress?.(Math.min(99, (completedUnique / Math.max(1, uniqueOrder.length)) * 100))
    } else {
      // Alignment safety fallback: translate each line individually in this batch so cues never drift.
      for (const line of batch) {
        signal.throwIfAborted()
        const single = await translateTextRequest(line, sourceLanguage, targetLanguage, {
          signal,
          endpointUrl: options?.endpointUrl,
          fetchImpl: options?.fetchImpl,
        })
        if (!detectedSourceLanguage && single.detectedLanguage) {
          detectedSourceLanguage = single.detectedLanguage
        }
        const cleaned = single.translated.replace(/[\r\n]+/g, ' ').trim() || line
        translations.set(line, cleaned)
        completedUnique++
        onProgress?.(Math.min(99, (completedUnique / Math.max(1, uniqueOrder.length)) * 100))
      }
    }
  }

  const outCues: SubtitleCue[] = cues.map(cue => {
    const origKey = cue.original.replace(/[\r\n]+/g, ' ').trim()
    const translatedText = (translations.get(origKey) ?? cue.original)
      .replace(/-->/g, '->')
      .replace(/\0/g, '')
      .trim()
    const finalText = translatedText || cue.original
    return {
      ...cue,
      text: finalText,
      review:
        cue.review ||
        finalText.length > 84 ||
        finalText.length / Math.max(0.1, cue.end - cue.start) > 25,
    }
  })

  onProgress?.(100)
  return { cues: outCues, detectedSourceLanguage }
}
