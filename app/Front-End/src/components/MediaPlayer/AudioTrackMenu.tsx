// Multi-language audio track selector popover for MKV/MP4/MOV containers.
import { useEffect, useId, useRef, useState } from 'react'
import { AudioLines, Check, ChevronDown } from 'lucide-react'
import type { PlayerAudioTrack } from '../../../../Shared/types'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

function formatTrackLanguage(track: PlayerAudioTrack, lang: string): string {
  const code = track.language.trim()
  if (code && !['und', 'unknown'].includes(code.toLowerCase())) {
    try {
      const name = new Intl.DisplayNames([lang], { type: 'language' }).of(code)
      if (name && name !== code) return name
    } catch {
      // Fall back to track label.
    }
  }
  return track.label
}

interface AudioTrackMenuProps {
  tracks: PlayerAudioTrack[]
  activeTrackIndex: number
  onChange: (audioIndex: number) => void
  onOpenChange?: (open: boolean) => void
}

export function AudioTrackMenu({
  tracks,
  activeTrackIndex,
  onChange,
  onOpenChange,
}: AudioTrackMenuProps) {
  const lang = useLang()
  const p = translations[lang].player
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const id = useId()

  useEffect(() => {
    onOpenChange?.(open)
    return () => onOpenChange?.(false)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    const doc = wrapperRef.current?.ownerDocument ?? window.document
    const onOutside = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    doc.addEventListener('pointerdown', onOutside, true)
    doc.addEventListener('keydown', onEscape, true)
    return () => {
      doc.removeEventListener('pointerdown', onOutside, true)
      doc.removeEventListener('keydown', onEscape, true)
    }
  }, [open])

  if (tracks.length <= 1) return null

  const current = tracks.find(t => t.audioIndex === activeTrackIndex) ?? tracks[0]
  const currentName = formatTrackLanguage(current, lang)

  return (
    <div
      className="audio-track-wrapper"
      ref={wrapperRef}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`control-btn audio-track-trigger ${open ? 'active' : ''}`}
        title={p.audioTracksTitle}
        aria-label={`${p.audioTracksTitle}: ${currentName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(v => !v)}
      >
        <AudioLines size={18} />
        <span className="audio-track-current" dir="auto">
          {currentName}
        </span>
        <ChevronDown size={13} />
      </button>

      {open && (
        <div
          id={id}
          className="audio-track-menu"
          role="menu"
          aria-label={p.audioTracksTitle}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="subtitle-menu-title">
            <AudioLines size={15} />
            {p.audioTracksTitle}
          </div>
          {tracks.map(track => {
            const name = formatTrackLanguage(track, lang)
            const selected = track.audioIndex === activeTrackIndex
            return (
              <button
                key={track.streamIndex}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className="audio-track-option"
                onClick={() => {
                  onChange(track.audioIndex)
                  setOpen(false)
                  triggerRef.current?.focus()
                }}
              >
                <span>
                  <span dir="auto">{name}</span>
                  {track.label !== name && <small dir="ltr">{track.label}</small>}
                </span>
                {selected && <Check size={16} />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
