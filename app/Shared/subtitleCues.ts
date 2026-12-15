// Whisper JSON parsing, cue validation, and SRT/WebVTT serialization.
import type { SubtitleCue } from './localSubtitles'

function cleanText(text: string): string {
  return text
    .replace(/\[_[^\]]*\]/g, '')
    .replace(/\s+/gu, ' ')
    .trim()
}
export function validateCues(cues: unknown, duration: number): asserts cues is SubtitleCue[] {
  if (
    !Array.isArray(cues) ||
    !cues.length ||
    cues.length > 50000 ||
    !Number.isFinite(duration) ||
    duration <= 0
  )
    throw new Error('No valid speech captions')
  let end = 0
  const ids = new Set<number>()
  for (const c of cues) {
    if (
      !c ||
      !Number.isFinite(c.start) ||
      !Number.isFinite(c.end) ||
      c.start < end - 0.001 ||
      c.end <= c.start ||
      c.end > duration + 0.1 ||
      !Number.isInteger(c.id) ||
      c.id < 1 ||
      ids.has(c.id) ||
      typeof c.original !== 'string' ||
      c.original.length > 4000 ||
      typeof c.review !== 'boolean' ||
      typeof c.text !== 'string' ||
      !c.text.trim() ||
      c.text.length > 4000 ||
      c.text.includes('\0') ||
      /-->|[\r\n]{2}/.test(c.text)
    )
      throw new Error('Invalid subtitle timing or text')
    ids.add(c.id)
    end = c.end
  }
}

export function parseWhisperDocument(
  value: unknown,
  duration: number,
): { language: string; cues: SubtitleCue[] } {
  const doc = value as {
    result?: { language?: string }
    transcription?: {
      offsets?: { from?: number; to?: number }
      text?: string
      tokens?: { p?: number }[]
    }[]
  }
  if (!doc || !Array.isArray(doc.transcription)) throw new Error('Invalid speech engine output')
  const cues: SubtitleCue[] = []
  for (const segment of doc.transcription) {
    const text = cleanText(segment.text ?? '')
    if (!text) continue
    const rawStart = Number(segment.offsets?.from) / 1000
    if (!Number.isFinite(rawStart) || rawStart < 0)
      throw new Error('Speech engine returned invalid timing')
    // Clamp overlapping Whisper timestamps so cues stay strictly monotonic.
    const start = Math.max(cues.at(-1)?.end ?? 0, rawStart)
    const end = Math.min(duration, Number(segment.offsets?.to) / 1000)
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start)
      throw new Error('Speech engine returned invalid timing')
    const tokens = segment.tokens?.filter(t => Number.isFinite(t.p)) ?? []
    const confidence = tokens.length ? tokens.reduce((sum, t) => sum + t.p!, 0) / tokens.length : 1
    // Flag low-confidence, overly long (>84 chars), or fast (>25 chars/s) cues for user review.
    cues.push({
      id: cues.length + 1,
      start,
      end,
      text,
      original: text,
      review: confidence < 0.55 || text.length > 84 || text.length / (end - start) > 25,
    })
  }
  validateCues(cues, duration)
  return { language: doc.result?.language ?? '', cues }
}

export function hasSpokenText(text: string): boolean {
  // Strip common English and Arabic non-speech sound tags so music/silence-only cues are dropped.
  const words = text.replace(/\[[^\]]*\]|\([^)]*\)/gu, match =>
    /^(?:\[|\()\s*(?:music|instrumental(?: music)?|silence|applause|laughter|laughing|singing|inaudible|no speech|background music|موسيقى|تصفيق|ضحك)\s*(?:\]|\))$/iu.test(
      match,
    )
      ? ''
      : match,
  )
  return (
    /[\p{L}\p{N}]/u.test(words) &&
    !/^\s*(?:music|instrumental|silence|applause|موسيقى)\s*$/iu.test(words)
  )
}

export function parseSpeechRecognition(
  value: unknown,
  duration: number,
): ReturnType<typeof parseWhisperDocument> | null {
  const doc = value as { transcription?: { text?: string }[] }
  if (
    Array.isArray(doc?.transcription) &&
    doc.transcription.every(segment => typeof segment.text === 'string' && !cleanText(segment.text))
  )
    return null
  const parsed = parseWhisperDocument(value, duration)
  parsed.cues = parsed.cues
    .filter(cue => hasSpokenText(cue.text))
    .map((cue, i) => ({ ...cue, id: i + 1 }))

  // Flag 3+ identical consecutive cues as likely Whisper hallucination loops.
  let runStart = 0
  for (let i = 1; i < parsed.cues.length; i++) {
    if (parsed.cues[i].text !== parsed.cues[i - 1].text) {
      runStart = i
      continue
    }
    if (i - runStart >= 2) {
      parsed.cues[runStart].review = parsed.cues[runStart + 1].review = parsed.cues[i].review = true
    }
  }
  return parsed.cues.length ? parsed : null
}
export function subtitleTimestamp(seconds: number, srt = false): string {
  const ms = Math.round(seconds * 1000)
  return `${Math.floor(ms / 3600000)
    .toString()
    .padStart(2, '0')}:${Math.floor((ms / 60000) % 60)
    .toString()
    .padStart(2, '0')}:${Math.floor((ms / 1000) % 60)
    .toString()
    .padStart(2, '0')}${srt ? ',' : '.'}${(ms % 1000).toString().padStart(3, '0')}`
}
function wrapText(text: string): string {
  const words = text.trim().split(/\s+/u),
    lines = ['']
  for (const word of words) {
    const last = lines.length - 1
    // Count Unicode code points via Array.from so surrogate pairs don't skew the 42-char wrap width.
    if (lines[last] && Array.from(lines[last] + ' ' + word).length > 42) lines.push(word)
    else lines[last] += (lines[last] ? ' ' : '') + word
  }
  return lines.join('\n')
}
export type SubtitleSerializeOptions = {
  bilingual?: boolean
}

function escapeCaptionText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code)
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const n = parseInt(hex, 16)
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ''
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
}

function sanitizeCueText(text: string): string {
  return text.replace(/\0/g, '').replace(/-->/g, '->').replace(/\s+/gu, ' ').trim().slice(0, 3900)
}

export function parseTimestampToSeconds(raw: string): number {
  const cleaned = raw.trim().replace(',', '.')
  const match = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/.exec(cleaned)
  if (!match) return NaN
  const hours = match[1] ? Number(match[1]) : 0
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  const fracRaw = match[4] ?? '0'
  const millis = Number(fracRaw.padEnd(3, '0').slice(0, 3))
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || !Number.isFinite(seconds)) return NaN
  return hours * 3600 + minutes * 60 + seconds + millis / 1000
}

function stripVttMarkup(line: string): string {
  return decodeHtmlEntities(
    line
      .replace(/<\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, '')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/\{\\[^}]*\}/g, ''),
  )
    .replace(/\s+/gu, ' ')
    .trim()
}

// Parses WebVTT or SRT into validated, strictly monotonic cues, deduplicating YouTube's rolling auto-captions.
export function parseVttOrSrtToCues(
  rawText: string,
  durationHint?: number,
): { cues: SubtitleCue[]; duration: number } {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const blocks = normalized.split(/\n{2,}/)
  type RawEntry = { start: number; end: number; lines: string[] }
  const rawEntries: RawEntry[] = []

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
    if (!lines.length) continue
    if (/^(?:WEBVTT|NOTE\b|STYLE\b|REGION\b)/i.test(lines[0])) continue
    const timingIndex = lines.findIndex(line => line.includes('-->'))
    if (timingIndex < 0) continue
    const timingLine = lines[timingIndex]
    const match =
      /^((?:\d{1,3}:)?\d{1,2}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d{1,3}:)?\d{1,2}:\d{1,2}[.,]\d{1,3})/.exec(
        timingLine,
      )
    if (!match) continue
    const start = parseTimestampToSeconds(match[1])
    const end = parseTimestampToSeconds(match[2])
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) continue
    const textLines = lines
      .slice(timingIndex + 1)
      .map(stripVttMarkup)
      .filter(Boolean)
    if (!textLines.length) continue
    rawEntries.push({ start, end, lines: textLines })
  }

  // Deduplicate rolling-window captions (e.g. YouTube auto-VTT repeating line 1 above line 2).
  const merged: { start: number; end: number; text: string; tailLine: string }[] = []
  for (const entry of rawEntries) {
    const prev = merged.at(-1)
    let keptLines = entry.lines
    if (prev) {
      const fullJoined = sanitizeCueText(keptLines.join(' '))
      if (!fullJoined) continue
      // Identical repeat (common 10ms YouTube transition cues): extend end time.
      if (fullJoined === prev.text) {
        prev.end = Math.max(prev.end, entry.end)
        continue
      }
      // Rolling overlap: first line matches previous cue's full text or trailing line.
      if (keptLines.length > 1) {
        const firstNorm = sanitizeCueText(keptLines[0])
        if (firstNorm === prev.text || firstNorm === prev.tailLine) {
          keptLines = keptLines.slice(1)
        }
      } else if (
        prev.end - prev.start <= 0.12 &&
        entry.start - prev.start <= 0.15 &&
        fullJoined.startsWith(prev.text)
      ) {
        prev.text = fullJoined
        prev.tailLine = sanitizeCueText(keptLines.at(-1) ?? fullJoined)
        prev.end = Math.max(prev.end, entry.end)
        continue
      }
    }
    const text = sanitizeCueText(keptLines.join(' '))
    if (!text) continue
    const tailLine = sanitizeCueText(keptLines.at(-1) ?? text)
    if (prev && text === prev.text) {
      prev.end = Math.max(prev.end, entry.end)
      continue
    }
    merged.push({ start: entry.start, end: entry.end, text, tailLine })
  }

  const cues: SubtitleCue[] = []
  for (let i = 0; i < merged.length; i++) {
    const item = merged[i]
    const prevEnd = cues.at(-1)?.end ?? 0
    const start = Math.round(Math.max(prevEnd, item.start) * 1000) / 1000
    let end = Math.round(item.end * 1000) / 1000
    const nextStart = merged[i + 1]?.start
    if (nextStart !== undefined && end > nextStart && nextStart > start + 0.08) {
      end = Math.round(nextStart * 1000) / 1000
    }
    if (end <= start) {
      end = Math.round((start + 0.25) * 1000) / 1000
    }
    cues.push({
      id: cues.length + 1,
      start,
      end,
      text: item.text,
      original: item.text,
      review: item.text.length > 84 || item.text.length / (end - start) > 25,
    })
  }

  const lastEnd = cues.at(-1)?.end ?? 0
  const duration = Math.max(
    durationHint && Number.isFinite(durationHint) && durationHint > 0 ? durationHint : 0,
    lastEnd,
  )
  validateCues(cues, duration)
  return { cues, duration }
}

// Parses standard LRC synced lyrics ([mm:ss.xx] or [mm:ss.xxx], including multi-timestamp lines).
export function parseLrcToCues(
  lrcText: string,
  durationHint?: number,
): { cues: SubtitleCue[]; duration: number } {
  const normalized = lrcText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  let offsetSec = 0
  const offsetMatch = /^\[offset:\s*([+-]?\d+)\s*\]$/im.exec(normalized)
  if (offsetMatch) {
    const ms = Number(offsetMatch[1])
    if (Number.isFinite(ms)) offsetSec = ms / 1000
  }

  const events: { time: number; text: string }[] = []
  const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g

  for (const rawLine of normalized.split('\n')) {
    const timestamps: number[] = []
    let match: RegExpExecArray | null
    tagRe.lastIndex = 0
    while ((match = tagRe.exec(rawLine)) !== null) {
      const mins = Number(match[1])
      const secs = Number(match[2])
      const frac = match[3] ?? '0'
      const millis = frac.length === 2 ? Number(frac) * 10 : Number(frac.padEnd(3, '0').slice(0, 3))
      const t = Math.max(0, mins * 60 + secs + millis / 1000 - offsetSec)
      if (Number.isFinite(t)) timestamps.push(t)
    }
    if (!timestamps.length) continue
    const text = sanitizeCueText(rawLine.replace(tagRe, ''))
    for (const time of timestamps) {
      events.push({ time, text })
    }
  }

  events.sort((a, b) => a.time - b.time)

  const cues: SubtitleCue[] = []
  for (let i = 0; i < events.length; i++) {
    const current = events[i]
    if (!current.text) continue
    const prevEnd = cues.at(-1)?.end ?? 0
    const start = Math.round(Math.max(prevEnd, current.time) * 1000) / 1000
    // Find the next timestamp (even a blank instrumental break marker) to bound this lyric line.
    const nextEvent = events.slice(i + 1).find(ev => ev.time > start + 0.15)
    let rawEnd = nextEvent
      ? Math.min(nextEvent.time, start + 12)
      : durationHint && Number.isFinite(durationHint) && durationHint > start + 0.5
        ? Math.min(durationHint, start + 8)
        : start + 5
    if (durationHint && Number.isFinite(durationHint) && durationHint > 0) {
      rawEnd = Math.min(rawEnd, durationHint)
    }
    const end = Math.round(Math.max(start + 0.25, rawEnd) * 1000) / 1000
    cues.push({
      id: cues.length + 1,
      start,
      end,
      text: current.text,
      original: current.text,
      review: current.text.length > 84,
    })
  }

  const lastEnd = cues.at(-1)?.end ?? 0
  const duration = Math.max(
    durationHint && Number.isFinite(durationHint) && durationHint > 0 ? durationHint : 0,
    lastEnd,
  )
  validateCues(cues, duration)
  return { cues, duration }
}

export function lrcTimestamp(seconds: number): string {
  const totalCs = Math.max(0, Math.round(seconds * 100))
  const mins = Math.floor(totalCs / 6000)
  const secs = Math.floor((totalCs % 6000) / 100)
  const cs = totalCs % 100
  return `[${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}]`
}

export function serializeLrc(
  cues: SubtitleCue[],
  duration: number,
  options?: SubtitleSerializeOptions,
): string {
  validateCues(cues, duration)
  const bilingual = Boolean(options?.bilingual)
  return (
    cues
      .map(cue => {
        const ts = lrcTimestamp(cue.start)
        const text = cue.text.replace(/[\r\n]+/g, ' ').trim()
        const orig = cue.original.replace(/[\r\n]+/g, ' ').trim()
        if (bilingual && orig && orig !== text) {
          return `${ts}${orig}\n${ts}${text}`
        }
        return `${ts}${text}`
      })
      .join('\n') + '\n'
  )
}

export function serializeSubtitles(
  cues: SubtitleCue[],
  duration: number,
  format: 'srt' | 'vtt',
  options?: SubtitleSerializeOptions,
): string {
  validateCues(cues, duration)
  const srt = format === 'srt'
  const bilingual = Boolean(options?.bilingual)
  return (
    (srt ? '' : 'WEBVTT\n\n') +
    cues
      .map((cue, i) => {
        const primary = wrapText(escapeCaptionText(cue.text))
        const orig = cue.original.trim()
        const body =
          bilingual && orig && orig !== cue.text.trim()
            ? `${primary}\n${wrapText(escapeCaptionText(orig))}`
            : primary
        return `${i + 1}\n${subtitleTimestamp(cue.start, srt)} --> ${subtitleTimestamp(cue.end, srt)}\n${body}\n`
      })
      .join('\n')
  )
}
