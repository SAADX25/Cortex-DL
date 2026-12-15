// VLC-inspired 10-band graphic equalizer popover with presets, preamp, and reset controls.
import { useEffect, useId, useRef, useState } from 'react'
import { RotateCcw, Sliders } from 'lucide-react'
import {
  DEFAULT_EQUALIZER_STATE,
  EQ_BANDS,
  EQ_PRESETS,
  type EqualizerPresetId,
  type EqualizerState,
} from './audioEqualizer'
import { useLang } from '../../stores/useSettingsStore'
import { translations } from '../../translations'

interface EqualizerPanelProps {
  state: EqualizerState
  onChange: (next: EqualizerState) => void
  onOpenChange?: (open: boolean) => void
  disabled?: boolean
}

const PRESET_IDS = Object.keys(EQ_PRESETS) as EqualizerPresetId[]

export function EqualizerPanel({ state, onChange, onOpenChange, disabled }: EqualizerPanelProps) {
  const lang = useLang()
  const p = translations[lang].player
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelId = useId()

  useEffect(() => {
    onOpenChange?.(open)
    return () => onOpenChange?.(false)
  }, [open, onOpenChange])

  useEffect(() => {
    if (!open) return
    const doc = wrapperRef.current?.ownerDocument ?? window.document
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    doc.addEventListener('pointerdown', onPointerDown, true)
    doc.addEventListener('keydown', onKeyDown, true)
    return () => {
      doc.removeEventListener('pointerdown', onPointerDown, true)
      doc.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const selectPreset = (presetId: EqualizerPresetId) => {
    onChange({
      ...state,
      enabled: true,
      preset: presetId,
      gains: [...EQ_PRESETS[presetId]],
    })
  }

  const updateBand = (index: number, db: number) => {
    const gains = [...state.gains]
    gains[index] = db
    onChange({ ...state, enabled: true, preset: 'custom', gains })
  }

  const resetEq = () => {
    onChange({ ...DEFAULT_EQUALIZER_STATE, gains: [...DEFAULT_EQUALIZER_STATE.gains] })
  }

  if (disabled) return null

  return (
    <div
      className="eq-menu-wrapper"
      ref={wrapperRef}
      onClick={e => e.stopPropagation()}
      onKeyDown={e => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`control-btn eq-trigger ${open || state.enabled ? 'active' : ''}`}
        onClick={() => setOpen(v => !v)}
        title={p.equalizerTitle}
        aria-label={p.equalizerTitle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
      >
        <Sliders size={19} />
      </button>

      {open && (
        <div
          id={panelId}
          className="eq-panel"
          role="dialog"
          aria-label={p.equalizerTitle}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="eq-header">
            <div className="eq-title-group">
              <Sliders size={15} />
              <span>{p.equalizerTitle}</span>
            </div>
            <div className="eq-header-actions">
              <label className="eq-toggle">
                <input
                  type="checkbox"
                  checked={state.enabled}
                  onChange={e => onChange({ ...state, enabled: e.target.checked })}
                />
                <span>{p.equalizerEnable}</span>
              </label>
              <button
                type="button"
                className="eq-reset-btn"
                onClick={resetEq}
                title={p.equalizerReset}
                aria-label={p.equalizerReset}
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          <div className="eq-presets">
            {PRESET_IDS.map(id => (
              <button
                key={id}
                type="button"
                className={`eq-preset-chip ${state.enabled && state.preset === id ? 'selected' : ''}`}
                onClick={() => selectPreset(id)}
              >
                {p.equalizerPresets[id]}
              </button>
            ))}
          </div>

          <div className="eq-preamp-row">
            <span className="eq-preamp-label">{p.equalizerPreamp}</span>
            <input
              type="range"
              className="eq-preamp-slider"
              min={-12}
              max={12}
              step={0.5}
              value={state.preampDb}
              onChange={e =>
                onChange({ ...state, enabled: true, preampDb: parseFloat(e.target.value) })
              }
              aria-label={p.equalizerPreamp}
            />
            <span className="eq-preamp-val" dir="ltr">
              {state.preampDb > 0 ? `+${state.preampDb}` : state.preampDb} dB
            </span>
          </div>

          <div className="eq-bands-grid" dir="ltr">
            {EQ_BANDS.map((band, idx) => {
              const val = state.gains[idx] ?? 0
              return (
                <div key={band.freq} className="eq-band-col">
                  <span className="eq-band-val">{val > 0 ? `+${val}` : val}</span>
                  <div className="eq-band-track">
                    <input
                      type="range"
                      className="eq-band-slider"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={val}
                      onChange={e => updateBand(idx, parseFloat(e.target.value))}
                      aria-label={`${band.label} Hz`}
                    />
                  </div>
                  <span className="eq-band-freq">{band.label}</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
