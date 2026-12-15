// Canvas rendering and WebAudio DSP hooks: 10-band EQ, 200% boost, peak-hold 60fps visualizer, and 15fps video ambilight.
import { useEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import { clearMediaCanvas, releaseAudioGraph, stopPlayerFrame } from './mediaSession'
import { markAudioContext } from './mediaDiagnostics'
import { dbToLinearGain, EQ_BANDS, type EqualizerState } from './audioEqualizer'

export interface AudioDspNodes {
  preamp: GainNode
  boost: GainNode
  filters: BiquadFilterNode[]
}

interface AudioVisualizerOptions {
  isOpen: boolean
  mediaType: 'video' | 'audio' | 'gif' | 'unknown'
  safeMode: boolean
  filePath: string
  currentTheme: string
  volume: number
  isMuted: boolean
  equalizer: EqualizerState
  audioRef: RefObject<HTMLAudioElement | null>
  canvasRef: RefObject<HTMLCanvasElement | null>
  isMiniModeRef: MutableRefObject<boolean>
  sessionClosedRef: MutableRefObject<boolean>
  animationFrameRef: MutableRefObject<number | null>
  audioContextRef: MutableRefObject<AudioContext | null>
  analyserRef: MutableRefObject<AnalyserNode | null>
  sourceRef: MutableRefObject<MediaElementAudioSourceNode | null>
  audioCleanupRef: MutableRefObject<(() => Promise<void>) | null>
}

interface ThemePalette {
  stops: [string, string, string]
  peak: string
}

const THEME_PALETTES: Record<string, ThemePalette> = {
  midnight: {
    stops: ['rgba(56, 189, 248, 0.96)', 'rgba(99, 102, 241, 0.92)', 'rgba(192, 132, 252, 0.85)'],
    peak: 'rgba(224, 242, 254, 0.95)',
  },
  crimson: {
    stops: ['rgba(251, 113, 133, 0.96)', 'rgba(244, 63, 94, 0.92)', 'rgba(251, 191, 36, 0.88)'],
    peak: 'rgba(254, 240, 138, 0.95)',
  },
  emerald: {
    stops: ['rgba(45, 212, 191, 0.96)', 'rgba(16, 185, 129, 0.92)', 'rgba(56, 189, 248, 0.85)'],
    peak: 'rgba(204, 251, 241, 0.95)',
  },
  onyx: {
    stops: ['rgba(226, 232, 240, 0.95)', 'rgba(148, 163, 184, 0.88)', 'rgba(56, 189, 248, 0.85)'],
    peak: 'rgba(248, 250, 252, 0.96)',
  },
}

function createEqFilters(audioCtx: AudioContext): BiquadFilterNode[] {
  return EQ_BANDS.map((band, index) => {
    const filter = audioCtx.createBiquadFilter()
    filter.type = index === 0 ? 'lowshelf' : index === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking'
    filter.frequency.value = band.freq
    filter.Q.value = 1.4
    filter.gain.value = 0
    return filter
  })
}

function applyDspSettings(
  dsp: AudioDspNodes | null,
  equalizer: EqualizerState,
  volume: number,
  isMuted: boolean,
): void {
  if (!dsp) return
  const boostFactor = isMuted ? 1 : volume > 1 ? Math.min(2, volume) : 1
  dsp.boost.gain.value = boostFactor
  dsp.preamp.gain.value = equalizer.enabled ? dbToLinearGain(equalizer.preampDb) : 1
  for (let i = 0; i < dsp.filters.length; i++) {
    dsp.filters[i].gain.value = equalizer.enabled ? (equalizer.gains[i] ?? 0) : 0
  }
}

export function useAudioVisualizer({
  isOpen,
  mediaType,
  safeMode,
  filePath,
  currentTheme,
  volume,
  isMuted,
  equalizer,
  audioRef,
  canvasRef,
  isMiniModeRef,
  sessionClosedRef,
  animationFrameRef,
  audioContextRef,
  analyserRef,
  sourceRef,
  audioCleanupRef,
}: AudioVisualizerOptions): void {
  const graphGeneration = useRef(0)
  const dspRef = useRef<AudioDspNodes | null>(null)
  const themeRef = useRef(currentTheme)
  themeRef.current = currentTheme

  useEffect(() => {
    applyDspSettings(dspRef.current, equalizer, volume, isMuted)
  }, [equalizer, volume, isMuted])

  useEffect(() => {
    if (!isOpen || mediaType !== 'audio' || safeMode) return

    const audioEl = audioRef.current
    const canvas = canvasRef.current
    if (!audioEl || !canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (sessionClosedRef.current) return
    const generation = ++graphGeneration.current
    // StrictMode replays effects on the same media element. Chromium permits only
    // one source node per element, even after its AudioContext has been closed.
    const releaseAfterReplay = (cleanup: () => Promise<void>) => () => {
      queueMicrotask(() => {
        if (graphGeneration.current === generation) void cleanup()
      })
    }
    if (audioContextRef.current && audioCleanupRef.current) {
      applyDspSettings(dspRef.current, equalizer, volume, isMuted)
      return releaseAfterReplay(audioCleanupRef.current)
    }

    let audioCtx: AudioContext | null = null
    let analyser: AnalyserNode
    let source: MediaElementAudioSourceNode
    let preamp: GainNode
    let boost: GainNode
    let filters: BiquadFilterNode[]
    let rafId: number | null = null

    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioCtx = new AudioCtxCtor()
      source = audioCtx.createMediaElementSource(audioEl)
      preamp = audioCtx.createGain()
      filters = createEqFilters(audioCtx)
      boost = audioCtx.createGain()
      analyser = audioCtx.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = 0.82

      // Chain: source -> preamp -> 10-band EQ -> boost (>100%) -> analyser -> speakers.
      let tail: AudioNode = source
      tail.connect(preamp)
      tail = preamp
      for (const filter of filters) {
        tail.connect(filter)
        tail = filter
      }
      tail.connect(boost)
      boost.connect(analyser)
      analyser.connect(audioCtx.destination)

      dspRef.current = { preamp, boost, filters }
      applyDspSettings(dspRef.current, equalizer, volume, isMuted)
    } catch (e) {
      console.warn('[Visualizer] Web Audio setup failed:', e)
      if (audioCtx) void audioCtx.close().catch(() => {})
      return
    }

    audioContextRef.current = audioCtx
    markAudioContext(true)
    analyserRef.current = analyser
    sourceRef.current = source
    if (!audioEl.paused && audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {})
    }

    const bufferLength = analyser.frequencyBinCount
    const dataArray = new Uint8Array(bufferLength)
    const barCount = 64
    const peaks = new Float32Array(barCount)

    // Cache a single vertical gradient per theme/height instead of allocating 64 gradients per frame.
    let cachedGrad: CanvasGradient | null = null
    let cachedTheme = ''
    let cachedHeight = 0

    const draw = () => {
      if (sessionClosedRef.current || cleaned) {
        rafId = null
        animationFrameRef.current = null
        return
      }
      if (audioEl.paused || audioEl.ended) {
        rafId = null
        animationFrameRef.current = null
        return
      }
      rafId = requestAnimationFrame(draw)
      animationFrameRef.current = rafId

      if (isMiniModeRef.current) return

      analyser.getByteFrequencyData(dataArray)

      const W = canvas.width
      const H = canvas.height
      if (W === 0 || H === 0) return
      ctx.clearRect(0, 0, W, H)

      const theme = themeRef.current
      const palette = THEME_PALETTES[theme] ?? THEME_PALETTES.midnight
      if (!cachedGrad || cachedTheme !== theme || cachedHeight !== H) {
        cachedGrad = ctx.createLinearGradient(0, H, 0, 0)
        cachedGrad.addColorStop(0, palette.stops[0])
        cachedGrad.addColorStop(0.55, palette.stops[1])
        cachedGrad.addColorStop(1, palette.stops[2])
        cachedTheme = theme
        cachedHeight = H
      }

      const gap = 3
      const barW = Math.max((W - gap * (barCount - 1)) / barCount, 2)
      const step = Math.max(1, Math.floor((bufferLength * 0.85) / barCount))
      const radius = Math.min(barW / 2, 4)

      ctx.fillStyle = cachedGrad
      for (let i = 0; i < barCount; i++) {
        const value = dataArray[i * step] ?? 0
        const barH = Math.max(2, (value / 255) * (H * 0.86))
        const x = i * (barW + gap)
        const y = H - barH

        if (barH > peaks[i]) {
          peaks[i] = barH
        } else {
          peaks[i] = Math.max(2, peaks[i] - 0.85)
        }

        if (barH >= 3) {
          ctx.beginPath()
          ctx.roundRect(x, y, barW, barH, [radius, radius, 0, 0])
          ctx.fill()
        }
      }

      // Draw smooth falling peak caps in a single style pass.
      ctx.fillStyle = palette.peak
      for (let i = 0; i < barCount; i++) {
        if (peaks[i] > 5) {
          const x = i * (barW + gap)
          const peakY = Math.max(2, H - peaks[i] - 3)
          ctx.fillRect(x, peakY, barW, 2)
        }
      }
    }

    const startDraw = () => {
      if (
        !cleaned &&
        !sessionClosedRef.current &&
        rafId === null &&
        !audioEl.paused &&
        !audioEl.ended
      ) {
        draw()
      }
    }

    let cleaned = false
    audioEl.addEventListener('play', startDraw)
    audioEl.addEventListener('playing', startDraw)
    if (!audioEl.paused && !audioEl.ended) startDraw()

    const extraNodes: AudioNode[] = [preamp, boost, ...filters]
    const cleanup = async () => {
      if (cleaned) return
      cleaned = true
      audioEl.removeEventListener('play', startDraw)
      audioEl.removeEventListener('playing', startDraw)
      stopPlayerFrame(rafId)
      rafId = null
      animationFrameRef.current = null

      dspRef.current = null
      audioContextRef.current = null
      analyserRef.current = null
      sourceRef.current = null
      if (audioCleanupRef.current === cleanup) audioCleanupRef.current = null
      clearMediaCanvas(canvas)
      await releaseAudioGraph(audioCtx!, source, analyser, extraNodes)
      markAudioContext(false)
    }
    audioCleanupRef.current = cleanup

    return releaseAfterReplay(cleanup)
    // equalizer/volume/isMuted updates are applied live via the lightweight effect above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    safeMode,
    isOpen,
    mediaType,
    filePath,
    audioRef,
    canvasRef,
    isMiniModeRef,
    sessionClosedRef,
    animationFrameRef,
    audioContextRef,
    analyserRef,
    sourceRef,
    audioCleanupRef,
  ])
}

interface VideoAudioDspOptions {
  isOpen: boolean
  mediaType: 'video' | 'audio' | 'gif' | 'unknown'
  safeMode: boolean
  volume: number
  isMuted: boolean
  equalizer: EqualizerState
  videoRef: RefObject<HTMLVideoElement | null>
  sessionClosedRef: MutableRefObject<boolean>
  audioContextRef: MutableRefObject<AudioContext | null>
  audioCleanupRef: MutableRefObject<(() => Promise<void>) | null>
}

// Lazily attaches the WebAudio 10-band EQ + 200% boost chain to <video> only once boost (>100%) or EQ is used.
export function useVideoAudioDsp({
  isOpen,
  mediaType,
  safeMode,
  volume,
  isMuted,
  equalizer,
  videoRef,
  sessionClosedRef,
  audioContextRef,
  audioCleanupRef,
}: VideoAudioDspOptions): void {
  const dspRef = useRef<AudioDspNodes | null>(null)
  const attachedRef = useRef(false)
  const needsDsp = equalizer.enabled || (!isMuted && volume > 1.001)

  useEffect(() => {
    if (!isOpen || mediaType !== 'video' || safeMode) return
    if (attachedRef.current) {
      applyDspSettings(dspRef.current, equalizer, volume, isMuted)
      return
    }
    if (!needsDsp || sessionClosedRef.current) return
    const videoEl = videoRef.current
    if (!videoEl) return

    let audioCtx: AudioContext | null = null
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audioCtx = new AudioCtxCtor()
      const source = audioCtx.createMediaElementSource(videoEl)
      const preamp = audioCtx.createGain()
      const filters = createEqFilters(audioCtx)
      const boost = audioCtx.createGain()
      const analyser = audioCtx.createAnalyser()
      analyser.fftSize = 32

      let tail: AudioNode = source
      tail.connect(preamp)
      tail = preamp
      for (const filter of filters) {
        tail.connect(filter)
        tail = filter
      }
      tail.connect(boost)
      boost.connect(analyser)
      analyser.connect(audioCtx.destination)

      attachedRef.current = true
      dspRef.current = { preamp, boost, filters }
      audioContextRef.current = audioCtx
      markAudioContext(true)
      applyDspSettings(dspRef.current, equalizer, volume, isMuted)
      if (!videoEl.paused && audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {})
      }

      const extraNodes: AudioNode[] = [preamp, boost, ...filters]
      let cleaned = false
      audioCleanupRef.current = async () => {
        if (cleaned) return
        cleaned = true
        attachedRef.current = false
        dspRef.current = null
        audioContextRef.current = null
        await releaseAudioGraph(audioCtx!, source, analyser, extraNodes)
        markAudioContext(false)
      }
    } catch (e) {
      console.warn('[VideoDSP] Web Audio attach failed:', e)
      if (audioCtx) void audioCtx.close().catch(() => {})
    }
  }, [
    isOpen,
    mediaType,
    safeMode,
    needsDsp,
    volume,
    isMuted,
    equalizer,
    videoRef,
    sessionClosedRef,
    audioContextRef,
    audioCleanupRef,
  ])
}

interface VideoAmbilightOptions {
  mediaType: 'video' | 'audio' | 'gif' | 'unknown'
  safeMode: boolean
  floatingWindow: Window | null
  isPlaying: boolean
  videoRef: RefObject<HTMLVideoElement | null>
  ambilightRef: RefObject<HTMLCanvasElement | null>
  stopAmbilightRef: MutableRefObject<(() => void) | null>
}

export function useVideoAmbilight({
  mediaType,
  safeMode,
  floatingWindow,
  isPlaying,
  videoRef,
  ambilightRef,
  stopAmbilightRef,
}: VideoAmbilightOptions): void {
  useEffect(() => {
    if (mediaType !== 'video' || safeMode || floatingWindow) return

    let rafId: number | null = null
    let isActive = true
    let lastTime = 0
    const fpsLimit = 1000 / 15

    const drawAmbilightFrame = (timestamp: number) => {
      if (!isActive) return

      if (timestamp - lastTime >= fpsLimit) {
        const video = videoRef.current
        const canvas = ambilightRef.current

        if (video && canvas && !video.paused && !video.ended) {
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            if (canvas.width !== 160) {
              canvas.width = 160
              canvas.height = Math.round((160 * video.videoHeight) / video.videoWidth)
            }
            const ctx = canvas.getContext('2d')
            if (ctx && video.videoWidth <= 2560) {
              try {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
              } catch (error) {
                console.debug('[Player canvas]', error)
              }
            }
          }
        }
        lastTime = timestamp
      }

      if (isActive) {
        rafId = requestAnimationFrame(drawAmbilightFrame)
      }
    }

    if (isPlaying) {
      rafId = requestAnimationFrame(drawAmbilightFrame)
    }

    const stop = () => {
      isActive = false
      stopPlayerFrame(rafId)
    }
    stopAmbilightRef.current = stop
    return () => {
      stop()
      if (stopAmbilightRef.current === stop) stopAmbilightRef.current = null
    }
  }, [floatingWindow, safeMode, isPlaying, mediaType, videoRef, ambilightRef, stopAmbilightRef])
}
