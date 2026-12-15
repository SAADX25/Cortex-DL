// VLC-compatible 10-band graphic equalizer bands, curated presets, and persistent state.
export const EQ_BANDS = [
  { freq: 60, label: '60' },
  { freq: 170, label: '170' },
  { freq: 310, label: '310' },
  { freq: 600, label: '600' },
  { freq: 1000, label: '1K' },
  { freq: 3000, label: '3K' },
  { freq: 6000, label: '6K' },
  { freq: 12000, label: '12K' },
  { freq: 14000, label: '14K' },
  { freq: 16000, label: '16K' },
] as const

export type EqualizerPresetId =
  | 'flat'
  | 'rock'
  | 'pop'
  | 'bass'
  | 'vocal'
  | 'classical'
  | 'jazz'
  | 'cinema'
  | 'headphones'
  | 'electronic'

export const EQ_PRESETS: Record<EqualizerPresetId, readonly number[]> = {
  flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  rock: [5, 3, -3, -5, -2, 2, 5, 7, 7, 7],
  pop: [-1, 3, 4.5, 5, 3, 0, -1.5, -1.5, -1, -1],
  bass: [8, 6.5, 5, 2.5, 0, -1, 0, 1, 2, 2],
  vocal: [-2, -2, 0, 3, 5, 5, 3, 1, -1, -2],
  classical: [0, 0, 0, 0, 0, 0, -4, -4, -4, -5],
  jazz: [3, 2, 1, 2, -1.5, -1.5, 0, 1.5, 3, 4],
  cinema: [5, 4, 2, 0, 1, 3, 3.5, 4, 3, 2],
  headphones: [3, 6, 3, -2, -1, 1, 3, 6, 8, 9],
  electronic: [5, 4, 1, 0, -2, 2, 1, 2, 5, 6],
}

export interface EqualizerState {
  enabled: boolean
  preset: EqualizerPresetId | 'custom'
  preampDb: number
  gains: number[]
}

const EQ_STORAGE_KEY = 'cortexdl_player_eq_v1'

export const DEFAULT_EQUALIZER_STATE: EqualizerState = {
  enabled: false,
  preset: 'flat',
  preampDb: 0,
  gains: [...EQ_PRESETS.flat],
}

export function clampEqDb(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(-12, Math.min(12, Math.round(value * 2) / 2))
}

export function loadEqualizerState(): EqualizerState {
  try {
    const raw = localStorage.getItem(EQ_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_EQUALIZER_STATE, gains: [...DEFAULT_EQUALIZER_STATE.gains] }
    const parsed = JSON.parse(raw) as Partial<EqualizerState>
    const gains =
      Array.isArray(parsed.gains) && parsed.gains.length === EQ_BANDS.length
        ? parsed.gains.map(g => clampEqDb(Number(g)))
        : [...EQ_PRESETS.flat]
    const preset =
      typeof parsed.preset === 'string' &&
      (parsed.preset === 'custom' || parsed.preset in EQ_PRESETS)
        ? (parsed.preset as EqualizerPresetId | 'custom')
        : 'flat'
    return {
      enabled: Boolean(parsed.enabled),
      preset,
      preampDb: clampEqDb(Number(parsed.preampDb ?? 0)),
      gains,
    }
  } catch {
    return { ...DEFAULT_EQUALIZER_STATE, gains: [...DEFAULT_EQUALIZER_STATE.gains] }
  }
}

export function saveEqualizerState(state: EqualizerState): void {
  try {
    localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage errors.
  }
}

export function dbToLinearGain(db: number): number {
  return Math.pow(10, clampEqDb(db) / 20)
}
