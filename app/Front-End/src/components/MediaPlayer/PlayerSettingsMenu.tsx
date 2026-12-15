// VLC-style playback settings popover: speed, aspect ratio, A-B loop, and embedded chapters.
import { useEffect, useRef } from 'react'
import { Bookmark, ExternalLink, Gauge, Maximize2, Repeat } from 'lucide-react'
import type { PlayerChapter } from '../../../../Shared/types'
import {
  ASPECT_RATIO_MODES,
  formatPlayerTime,
  PLAYBACK_SPEEDS,
  type AspectRatioMode,
} from './playerUtils'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

export interface AbLoopRange {
  start: number | null
  end: number | null
}

interface PlayerSettingsMenuProps {
  open: boolean
  onClose: () => void
  mediaType: 'video' | 'audio'
  playbackSpeed: number
  onSpeedChange: (speed: number) => void
  aspectRatio?: AspectRatioMode
  onAspectRatioChange?: (mode: AspectRatioMode) => void
  abLoop?: AbLoopRange
  onSetLoopA?: () => void
  onSetLoopB?: () => void
  onClearLoop?: () => void
  chapters?: PlayerChapter[]
  onSeekChapter?: (seconds: number) => void
  onOpenExternal?: () => void
}

export function PlayerSettingsMenu({
  open,
  onClose,
  mediaType,
  playbackSpeed,
  onSpeedChange,
  aspectRatio = 'contain',
  onAspectRatioChange,
  abLoop,
  onSetLoopA,
  onSetLoopB,
  onClearLoop,
  chapters,
  onSeekChapter,
  onOpenExternal,
}: PlayerSettingsMenuProps) {
  const lang = useLang()
  const p = translations[lang].player
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const doc = panelRef.current?.ownerDocument ?? window.document
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && !panelRef.current?.parentElement?.contains(target)) {
        onClose()
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    doc.addEventListener('pointerdown', onPointerDown, true)
    doc.addEventListener('keydown', onKeyDown, true)
    return () => {
      doc.removeEventListener('pointerdown', onPointerDown, true)
      doc.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open, onClose])

  if (!open) return null

  const aspectLabel = (mode: AspectRatioMode): string => {
    if (mode === 'contain') return p.aspectContain
    if (mode === 'cover') return p.aspectCover
    if (mode === 'fill') return p.aspectFill
    return mode
  }

  return (
    <div
      ref={panelRef}
      className="pro-settings-menu"
      role="dialog"
      aria-label={p.settingsTitle}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
    >
      <div className="pro-settings-section">
        <div className="pro-settings-heading">
          <Gauge size={14} />
          <span>{p.speedTitle}</span>
          <strong dir="ltr">{playbackSpeed}x</strong>
        </div>
        <div className="pro-chip-grid" dir="ltr">
          {PLAYBACK_SPEEDS.map(speed => (
            <button
              key={speed}
              type="button"
              className={`speed-option pro-chip ${playbackSpeed === speed ? 'selected' : ''}`}
              onClick={() => onSpeedChange(speed)}
            >
              {speed}x
            </button>
          ))}
        </div>
      </div>

      {mediaType === 'video' && onAspectRatioChange && (
        <div className="pro-settings-section">
          <div className="pro-settings-heading">
            <Maximize2 size={14} />
            <span>{p.aspectTitle}</span>
          </div>
          <div className="pro-chip-grid">
            {ASPECT_RATIO_MODES.map(mode => (
              <button
                key={mode}
                type="button"
                className={`pro-chip ${aspectRatio === mode ? 'selected' : ''}`}
                onClick={() => onAspectRatioChange(mode)}
              >
                {aspectLabel(mode)}
              </button>
            ))}
          </div>
        </div>
      )}

      {onSetLoopA && onSetLoopB && onClearLoop && (
        <div className="pro-settings-section">
          <div className="pro-settings-heading">
            <Repeat size={14} />
            <span>{p.abLoopTitle}</span>
            {abLoop && (abLoop.start !== null || abLoop.end !== null) && (
              <strong dir="ltr">
                {abLoop.start !== null ? formatPlayerTime(abLoop.start) : '--'} →{' '}
                {abLoop.end !== null ? formatPlayerTime(abLoop.end) : '--'}
              </strong>
            )}
          </div>
          <div className="pro-ab-row">
            <button
              type="button"
              className={`pro-chip ${abLoop?.start !== null && abLoop?.start !== undefined ? 'selected' : ''}`}
              onClick={onSetLoopA}
            >
              {p.abLoopSetA}
            </button>
            <button
              type="button"
              className={`pro-chip ${abLoop?.end !== null && abLoop?.end !== undefined ? 'selected' : ''}`}
              onClick={onSetLoopB}
            >
              {p.abLoopSetB}
            </button>
            <button
              type="button"
              className="pro-chip"
              disabled={!abLoop || (abLoop.start === null && abLoop.end === null)}
              onClick={onClearLoop}
            >
              {p.abLoopClear}
            </button>
          </div>
        </div>
      )}

      {chapters && chapters.length > 0 && onSeekChapter && (
        <div className="pro-settings-section">
          <div className="pro-settings-heading">
            <Bookmark size={14} />
            <span>{p.chaptersTitle}</span>
            <strong dir="ltr">{chapters.length}</strong>
          </div>
          <div className="pro-chapters-list">
            {chapters.map(chapter => (
              <button
                key={chapter.id}
                type="button"
                className="pro-chapter-item"
                onClick={() => {
                  onSeekChapter(chapter.startSeconds)
                  onClose()
                }}
              >
                <span className="pro-chapter-title" dir="auto">
                  {chapter.title}
                </span>
                <span className="pro-chapter-time" dir="ltr">
                  {formatPlayerTime(chapter.startSeconds)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {onOpenExternal && (
        <div className="pro-settings-footer">
          <button
            type="button"
            className="pro-external-btn"
            onClick={() => {
              onClose()
              onOpenExternal()
            }}
          >
            <ExternalLink size={14} />
            <span>{p.openExternal}</span>
          </button>
        </div>
      )}
    </div>
  )
}
