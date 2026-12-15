// Shared types and request validation for local speech-to-text and translation.
export const SUBTITLE_LANGUAGES = {
  ar: 'Arabic',
  en: 'English',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  it: 'Italian',
  pt: 'Portuguese',
  ru: 'Russian',
  tr: 'Turkish',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
  hi: 'Hindi',
  fa: 'Persian',
  ur: 'Urdu',
  nl: 'Dutch',
  pl: 'Polish',
  uk: 'Ukrainian',
} as const
export type SubtitleLanguage = keyof typeof SUBTITLE_LANGUAGES
export type SpeechModel = 'accurate' | 'fast' | 'lite' | 'mini'
export type TranslationModel = 'standard' | 'quality'
export type RecognitionMode = 'speech' | 'music'
export type SubtitleOrigin = 'youtube-captions' | 'lrclib-lyrics' | 'embedded-track' | 'whisper-ai'
export type SubtitleExportFormat = 'srt' | 'vtt' | 'lrc'
export type SubtitleEmbedFormat = 'mp4' | 'mkv'
export type SmartSourcePreference = 'auto' | 'captions' | 'lyrics' | 'embedded'
export type SubtitleCue = {
  id: number
  start: number
  end: number
  text: string
  original: string
  review: boolean
}
export type SubtitleDocument = {
  id: string
  name: string
  sourceLanguage: string
  targetLanguage: string
  duration: number
  cues: SubtitleCue[]
  localFile?: string
  origin?: SubtitleOrigin
  originDetail?: string
}
export type SubtitlePreviewCue = {
  start: number
  end: number
  text: string
  original?: string
}
export type SubtitlePreview = {
  language: string
  vtt: string
  bilingual?: boolean
  cues?: SubtitlePreviewCue[]
}
export type SubtitleRequest = {
  source: string
  sourceLanguage: SubtitleLanguage | 'auto'
  targetLanguage: SubtitleLanguage | 'original'
  speechModel: SpeechModel
  translationModel: TranslationModel
  recognitionMode?: RecognitionMode
  compute?: 'auto' | 'cpu'
  fastTranslate?: boolean
}
export type SmartSubtitleRequest = {
  source: string
  sourceLanguage: SubtitleLanguage | 'auto'
  targetLanguage: SubtitleLanguage | 'original'
  recognitionMode?: RecognitionMode
  songQuery?: string
  sourcePreference?: SmartSourcePreference
}
export type SubtitleRetranslateRequest = {
  id: string
  targetLanguage: SubtitleLanguage | 'original'
  mode: 'fast' | 'local'
  translationModel?: TranslationModel
  compute?: 'auto' | 'cpu'
}
export type SubtitleState = {
  id: string
  mode?: 'smart' | 'local'
  stage:
    | 'idle'
    | 'installing'
    | 'preparing'
    | 'transcribing'
    | 'translating'
    | 'exporting'
    | 'ready'
    | 'canceled'
    | 'error'
  progress: number | null
  detail?: string
  error?: string
  document?: SubtitleDocument
  acceleration?: {
    speech: 'cpu' | 'gpu'
    translation: 'cpu' | 'gpu'
    device?: string
    compact?: boolean
  }
}
export type SubtitleReadiness = {
  speech: Record<'accurate' | 'fast', boolean> & Partial<Record<'lite' | 'mini', boolean>>
  translation: Record<TranslationModel, boolean>
  ramGB: number
  cpu?: { name: string }
  gpu?: {
    name: string
    memoryMB: number
    speech: Record<'accurate' | 'fast', boolean> & Partial<Record<'lite' | 'mini', boolean>>
    translation: boolean
  }
}
export function isSubtitleLanguage(value: unknown): value is SubtitleLanguage {
  return typeof value === 'string' && Object.hasOwn(SUBTITLE_LANGUAGES, value)
}
export function validateSubtitleRequest(value: unknown): asserts value is SubtitleRequest {
  const r = value as SubtitleRequest
  // 32767 matches Windows extended path limit; reject NUL bytes before calling native binaries.
  if (
    !r ||
    typeof r.source !== 'string' ||
    !r.source.trim() ||
    r.source.length > 32767 ||
    r.source.includes('\0') ||
    !(r.sourceLanguage === 'auto' || isSubtitleLanguage(r.sourceLanguage)) ||
    !(r.targetLanguage === 'original' || isSubtitleLanguage(r.targetLanguage)) ||
    !['accurate', 'fast', 'lite', 'mini'].includes(r.speechModel) ||
    !['standard', 'quality'].includes(r.translationModel) ||
    (r.recognitionMode !== undefined && !['speech', 'music'].includes(r.recognitionMode)) ||
    (r.compute !== undefined && !['auto', 'cpu'].includes(r.compute)) ||
    (r.fastTranslate !== undefined && typeof r.fastTranslate !== 'boolean')
  )
    throw new Error('Invalid subtitle request')
}
export function validateSmartSubtitleRequest(
  value: unknown,
): asserts value is SmartSubtitleRequest {
  const r = value as SmartSubtitleRequest
  if (
    !r ||
    typeof r.source !== 'string' ||
    !r.source.trim() ||
    r.source.length > 32767 ||
    r.source.includes('\0') ||
    !(r.sourceLanguage === 'auto' || isSubtitleLanguage(r.sourceLanguage)) ||
    !(r.targetLanguage === 'original' || isSubtitleLanguage(r.targetLanguage)) ||
    (r.recognitionMode !== undefined && !['speech', 'music'].includes(r.recognitionMode)) ||
    (r.songQuery !== undefined &&
      (typeof r.songQuery !== 'string' ||
        r.songQuery.length > 200 ||
        r.songQuery.includes('\0'))) ||
    (r.sourcePreference !== undefined &&
      !['auto', 'captions', 'lyrics', 'embedded'].includes(r.sourcePreference))
  )
    throw new Error('Invalid smart subtitle request')
}
export function validateRetranslateRequest(
  value: unknown,
): asserts value is SubtitleRetranslateRequest {
  const r = value as SubtitleRetranslateRequest
  if (
    !r ||
    typeof r.id !== 'string' ||
    !/^[\w-]{1,128}$/.test(r.id) ||
    !(r.targetLanguage === 'original' || isSubtitleLanguage(r.targetLanguage)) ||
    !['fast', 'local'].includes(r.mode) ||
    (r.translationModel !== undefined && !['standard', 'quality'].includes(r.translationModel)) ||
    (r.compute !== undefined && !['auto', 'cpu'].includes(r.compute))
  )
    throw new Error('Invalid subtitle retranslation request')
}
