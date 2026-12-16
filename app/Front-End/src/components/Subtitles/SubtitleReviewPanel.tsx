// Pro subtitle cue review studio: origin badge, live stats, search, timing nudges, bilingual mode,
// instant re-translate, copy transcript, SRT/VTT/LRC export, and MP4/MKV embedding.
import React, { useMemo, useState } from 'react'
import {
  Captions,
  CheckCircle2,
  ChevronDown,
  ClipboardCopy,
  Download,
  Film,
  Globe,
  Layers,
  Music,
  PencilLine,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tv,
  X,
} from 'lucide-react'
import {
  SUBTITLE_LANGUAGES,
  type SubtitleCue,
  type SubtitleDocument,
  type SubtitleEmbedFormat,
  type SubtitleExportFormat,
  type SubtitleLanguage,
} from '../../../../Shared/localSubtitles'
import type { Translations } from '../../locales/types'

export interface SubtitleReviewPanelProps {
  t: Translations['subtitles']['studio']
  document: SubtitleDocument
  cues: SubtitleCue[]
  visible: SubtitleCue[]
  reviewed: number
  onlyReview: boolean
  searchQuery: string
  bilingual: boolean
  offset: number
  valid: boolean
  pending: boolean
  localVideo: boolean
  localAudio: boolean
  pages: number
  currentPage: number
  languageName: (code: string, fallback: string) => string
  onPlayPreview: () => void
  onEmbedVideo: (format: SubtitleEmbedFormat) => void
  onSave: (format: SubtitleExportFormat) => void
  onCopyAll: () => void
  onSelectOnlyReview: (onlyReview: boolean) => void
  onSearchChange: (query: string) => void
  onToggleBilingual: () => void
  onOffsetChange: (offset: number) => void
  onUpdateCue: (id: number, patch: Partial<SubtitleCue>) => void
  onPageChange: (page: number) => void
  onRetranslate?: (targetLanguage: SubtitleLanguage | 'original') => void
  onSwitchToWhisper?: () => void
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00'
  const total = Math.floor(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0
    ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    : `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

function formatCueClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  const tenth = Math.floor((seconds * 10) % 10)
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${tenth}`
}

export const SubtitleReviewPanel: React.FC<SubtitleReviewPanelProps> = ({
  t,
  document,
  cues,
  visible,
  reviewed,
  onlyReview,
  searchQuery,
  bilingual,
  offset,
  valid,
  pending,
  localVideo,
  localAudio,
  pages,
  currentPage,
  languageName,
  onPlayPreview,
  onEmbedVideo,
  onSave,
  onCopyAll,
  onSelectOnlyReview,
  onSearchChange,
  onToggleBilingual,
  onOffsetChange,
  onUpdateCue,
  onPageChange,
  onRetranslate,
  onSwitchToWhisper,
}) => {
  const [retranslateTarget, setRetranslateTarget] = useState<SubtitleLanguage | 'original'>(
    document.targetLanguage === 'ar' ? 'en' : 'ar',
  )
  const hasTranslation =
    document.sourceLanguage !== document.targetLanguage &&
    cues.some(c => c.original.trim() && c.original.trim() !== c.text.trim())

  const wordCount = useMemo(
    () =>
      cues.reduce(
        (sum, cue) => sum + (cue.text.trim() ? cue.text.trim().split(/\s+/u).length : 0),
        0,
      ),
    [cues],
  )

  const originMeta = useMemo(() => {
    switch (document.origin) {
      case 'youtube-captions':
        return { label: t.originYoutube, icon: Tv, cls: 'origin-yt' }
      case 'lrclib-lyrics':
        return { label: t.originLyrics, icon: Music, cls: 'origin-lrc' }
      case 'embedded-track':
        return { label: t.originEmbedded, icon: Film, cls: 'origin-emb' }
      default:
        return { label: t.originWhisper, icon: ShieldCheck, cls: 'origin-ai' }
    }
  }, [document.origin, t])
  const OriginIcon = originMeta.icon

  const nudgeOffset = (delta: number) => {
    const next = Math.round((offset + delta) * 100) / 100
    onOffsetChange(next)
  }

  return (
    <div className="ss-card ss-review">
      <div className="ss-review-header">
        <div className="ss-review-title-block">
          <div className="ss-review-heading-row">
            <h2>
              <PencilLine size={19} />
              {t.review}
            </h2>
            <span className={`ss-origin-badge ${originMeta.cls}`}>
              <OriginIcon size={13} />
              <span>{originMeta.label}</span>
              {document.originDetail && (
                <bdi className="ss-origin-detail">· {document.originDetail}</bdi>
              )}
            </span>
          </div>
          <p>{t.reviewNote}</p>
          <div className="ss-stats-strip">
            <span className="ss-stat-name" title={document.name}>
              <bdi>{document.name}</bdi>
            </span>
            <span className="ss-stat-pill" dir="ltr">
              {document.sourceLanguage.toUpperCase()} → {document.targetLanguage.toUpperCase()}
            </span>
            <span className="ss-stat-pill">
              {cues.length} {t.statCues}
            </span>
            <span className="ss-stat-pill">
              {wordCount} {t.statWords}
            </span>
            <span className="ss-stat-pill" dir="ltr">
              {formatClock(document.duration)}
            </span>
          </div>
        </div>
        <div className="ss-export">
          {(localVideo || localAudio) && (
            <button
              type="button"
              className="ss-button ss-play"
              disabled={pending || !valid}
              onClick={onPlayPreview}
            >
              <Play size={15} />
              {localAudio && !localVideo ? t.playAudio : t.play}
            </button>
          )}
          {localVideo && (
            <>
              <button
                type="button"
                className="ss-button ss-embed-mp4"
                disabled={pending || !valid}
                onClick={() => onEmbedVideo('mp4')}
              >
                <Captions size={15} />
                {t.embedMp4}
              </button>
              <button
                type="button"
                className="ss-button"
                disabled={pending || !valid}
                onClick={() => onEmbedVideo('mkv')}
              >
                <Captions size={15} />
                {t.embedMkv}
              </button>
            </>
          )}
          <button
            type="button"
            className="ss-button"
            disabled={pending || !valid}
            onClick={() => onSave('srt')}
          >
            <Download size={15} />
            {t.saveSrt}
          </button>
          <button
            type="button"
            className="ss-button"
            disabled={pending || !valid}
            onClick={() => onSave('vtt')}
          >
            <Download size={15} />
            {t.saveVtt}
          </button>
          <button
            type="button"
            className="ss-button ss-lrc-btn"
            disabled={pending || !valid}
            onClick={() => onSave('lrc')}
          >
            <Music size={15} />
            {t.saveLrc}
          </button>
          <button
            type="button"
            className="ss-button ss-copy-btn"
            disabled={pending || !cues.length}
            onClick={onCopyAll}
          >
            <ClipboardCopy size={15} />
            {t.copyAll}
          </button>
        </div>
      </div>

      {document.origin === 'lrclib-lyrics' && onSwitchToWhisper && (
        <div className="ss-lyrics-notice">
          <div className="ss-lyrics-notice-copy">
            <Music size={15} aria-hidden="true" />
            <span>{t.lyricsMatchNotice}</span>
          </div>
          <button
            type="button"
            className="ss-button ss-lyrics-whisper-btn"
            disabled={pending}
            onClick={onSwitchToWhisper}
          >
            <ShieldCheck size={14} />
            {t.transcribeAudioInstead}
          </button>
        </div>
      )}

      {onRetranslate && (
        <div className="ss-retranslate-bar">
          <div className="ss-retranslate-label">
            <Sparkles size={15} />
            <span>{t.retranslateLabel}</span>
          </div>
          <div className="ss-retranslate-controls">
            <span className="ss-select-wrap ss-retranslate-select-wrap">
              <select
                aria-label={t.retranslateLabel}
                value={retranslateTarget}
                disabled={pending}
                onChange={e =>
                  setRetranslateTarget(e.target.value as SubtitleLanguage | 'original')
                }
              >
                <option value="original">{t.original}</option>
                {Object.entries(SUBTITLE_LANGUAGES).map(([code, name]) => (
                  <option key={code} value={code}>
                    {languageName(code, name)}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} className="ss-select-chevron" aria-hidden="true" />
            </span>
            <button
              type="button"
              className="ss-button ss-retranslate-btn"
              disabled={pending || retranslateTarget === document.targetLanguage}
              onClick={() => onRetranslate(retranslateTarget)}
            >
              <Globe size={15} />
              {t.retranslateBtn}
            </button>
          </div>
        </div>
      )}

      <div className="ss-review-tools">
        <div className="ss-tools-left">
          <div className="ss-filter">
            <button
              type="button"
              aria-pressed={!onlyReview}
              onClick={() => onSelectOnlyReview(false)}
            >
              {t.all} <span>{cues.length}</span>
            </button>
            <button
              type="button"
              aria-pressed={onlyReview}
              onClick={() => onSelectOnlyReview(true)}
            >
              {t.onlyReview} <span>{reviewed}</span>
            </button>
          </div>
          {hasTranslation && (
            <button
              type="button"
              className={`ss-bilingual-toggle ${bilingual ? 'active' : ''}`}
              aria-pressed={bilingual}
              title={t.bilingualHint}
              onClick={onToggleBilingual}
            >
              <Layers size={14} />
              <span>{t.bilingualToggle}</span>
            </button>
          )}
        </div>
        <div className="ss-cue-search">
          <Search size={14} className="ss-cue-search-icon" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => onSearchChange(e.target.value)}
            placeholder={t.searchCuesPlaceholder}
            aria-label={t.searchCuesPlaceholder}
          />
          {searchQuery && (
            <button
              type="button"
              className="ss-cue-search-clear"
              aria-label={t.cancel}
              onClick={() => onSearchChange('')}
            >
              <X size={13} />
            </button>
          )}
        </div>
        <div className="ss-offset-group">
          <span className="ss-offset-label">{t.offset}</span>
          <div className="ss-nudge-row" dir="ltr">
            <button type="button" className="ss-nudge" onClick={() => nudgeOffset(-0.5)}>
              -0.5s
            </button>
            <button type="button" className="ss-nudge" onClick={() => nudgeOffset(-0.1)}>
              -0.1s
            </button>
            <input
              type="number"
              dir="ltr"
              step="0.1"
              aria-label={t.offset}
              value={offset}
              onChange={e => onOffsetChange(Number(e.target.value))}
            />
            <button type="button" className="ss-nudge" onClick={() => nudgeOffset(0.1)}>
              +0.1s
            </button>
            <button type="button" className="ss-nudge" onClick={() => nudgeOffset(0.5)}>
              +0.5s
            </button>
            {offset !== 0 && (
              <button
                type="button"
                className="ss-nudge ss-nudge-reset"
                title={t.resetOffset}
                aria-label={t.resetOffset}
                onClick={() => onOffsetChange(0)}
              >
                <RotateCcw size={12} />
              </button>
            )}
          </div>
        </div>
      </div>

      {!valid && <p className="ss-warning">{t.invalid}</p>}

      <div className="ss-cues">
        {visible.slice(currentPage * 20, currentPage * 20 + 20).map(cue => {
          const duration = Math.max(0.05, cue.end - cue.start)
          const cps = Math.round(cue.text.length / duration)
          return (
            <article key={cue.id} className={`ss-cue ${cue.review ? 'needs-review' : ''}`}>
              <div className="ss-cue-timing">
                <span className="ss-cue-number">#{cue.id}</span>
                <span className="ss-cue-clock" dir="ltr">
                  {formatCueClock(Math.max(0, cue.start + offset))} →{' '}
                  {formatCueClock(Math.max(0, cue.end + offset))}
                </span>
                <label>
                  {t.startTime}
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    value={cue.start}
                    onChange={e => onUpdateCue(cue.id, { start: Number(e.target.value) })}
                  />
                </label>
                <label>
                  {t.endTime}
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    value={cue.end}
                    onChange={e => onUpdateCue(cue.id, { end: Number(e.target.value) })}
                  />
                </label>
                <span className={`ss-cue-cps ${cps > 25 ? 'fast' : ''}`} dir="ltr">
                  {cps} ch/s
                </span>
                {cue.review && (
                  <button
                    type="button"
                    className="ss-reviewed"
                    onClick={() => onUpdateCue(cue.id, { review: false })}
                    title={t.markReviewed}
                    aria-label={t.markReviewedAria}
                  >
                    <CheckCircle2 size={18} />
                  </button>
                )}
              </div>
              {document.sourceLanguage !== document.targetLanguage && (
                <p className="ss-original" dir="auto" aria-label={t.originalText}>
                  {cue.original}
                </p>
              )}
              <textarea
                dir="auto"
                aria-label={`${t.translatedText} ${cue.id}`}
                value={cue.text}
                rows={2}
                onChange={e =>
                  onUpdateCue(cue.id, { text: e.target.value.replace(/[\r\n]+/g, ' ') })
                }
              />
            </article>
          )
        })}
      </div>

      {!visible.length && (
        <p className="ss-muted">{searchQuery.trim() ? t.noSearchMatches : t.noReview}</p>
      )}

      {pages > 1 && (
        <div className="ss-pagination">
          <button
            type="button"
            className="ss-button"
            disabled={!currentPage}
            onClick={() => onPageChange(currentPage - 1)}
          >
            {t.previous}
          </button>
          <span>
            {t.page} {currentPage + 1} / {pages}
          </span>
          <button
            type="button"
            className="ss-button"
            disabled={currentPage + 1 >= pages}
            onClick={() => onPageChange(currentPage + 1)}
          >
            {t.next}
          </button>
        </div>
      )}
    </div>
  )
}
