// Unified On-Device AI Subtitle Studio: ultra-light 57 MB / 181 MB & Large v3 Whisper speech recognition,
// 0-MB fast online or offline Gemma translation, GPU/CPU toggle, pro cue review, and SRT/VTT/LRC/MP4/MKV export.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Captions,
  FolderOpen,
  Download,
  CheckCircle2,
  ShieldCheck,
  X,
  AlertCircle,
  LoaderCircle,
  Trash2,
  Mic,
  Music,
  Info,
  ChevronDown,
  Zap,
  ArrowLeftRight,
  ClipboardPaste,
  Upload,
  Check,
} from 'lucide-react'
import {
  SUBTITLE_LANGUAGES,
  type SubtitleCue,
  type SubtitleExportFormat,
  type SubtitleLanguage,
  type SubtitleState,
  type SubtitleReadiness,
  type SpeechModel,
  type TranslationModel,
  type RecognitionMode,
} from '../../../../Shared/localSubtitles'
import { useLang } from '../../stores/useSettingsStore'
import { useUIStore } from '../../stores/useUIStore'
import { useSubtitleStudioStore } from '../../stores/useSubtitleStudioStore'
import { translations } from '../../translations'
import './SubtitleStudio.css'
import { serializeSubtitles } from '../../../../Shared/subtitleCues'
import SubtitleLanguageSelect from './SubtitleLanguageSelect'
import { SubtitleComputeSelector } from './SubtitleComputeSelector'
import { SubtitleReviewPanel } from './SubtitleReviewPanel'

const AUDIO_FILE_RE = /\.(?:mp3|wav|m4a|aac|opus|flac|ogg|wma)$/i
const VIDEO_FILE_RE = /\.(?:mp4|mkv|webm|mov|avi|m4v|ogv)$/i
const SUPPORTED_DROP_RE = /\.(?:mp4|mkv|webm|mov|avi|m4v|ogv|mp3|wav|m4a|aac|opus|flac|ogg|wma)$/i

export default function SubtitleStudio() {
  const lang = useLang(),
    t = translations[lang].subtitles.studio,
    ar = lang === 'ar'
  const enhancedUi = typeof window.cortexDl?.retranslateSubtitles === 'function'
  const errorLabel = (msg: string) => t.errors[msg] ?? msg
  const displayNames = useMemo(() => {
    try {
      return new Intl.DisplayNames([lang], { type: 'language' })
    } catch {
      return null
    }
  }, [lang])
  const languageName = useCallback(
    (code: string, fallback: string) => {
      try {
        return displayNames?.of(code) || fallback
      } catch {
        return fallback
      }
    },
    [displayNames],
  )
  const source = useSubtitleStudioStore(s => s.source),
    setSource = useSubtitleStudioStore(s => s.setSource)
  const [spoken, setSpoken] = useState<SubtitleLanguage | 'auto'>('auto')
  const [target, setTarget] = useState<SubtitleLanguage | 'original'>('ar')
  const [speech, setSpeech] = useState<SpeechModel>(enhancedUi ? 'lite' : 'accurate')
  const [translation, setTranslation] = useState<TranslationModel>('standard')
  const [fastLocalTranslate, setFastLocalTranslate] = useState(enhancedUi)
  const [recognitionMode, setRecognitionMode] = useState<RecognitionMode>(() =>
    AUDIO_FILE_RE.test(source.trim()) ? 'music' : 'speech',
  )
  const [compute, setCompute] = useState<'auto' | 'cpu'>('auto')
  const [readiness, setReadiness] = useState<SubtitleReadiness | null>(null)
  const [state, setState] = useState<SubtitleState>({ id: '', stage: 'idle', progress: null })
  const [pending, setPending] = useState(false),
    [message, setMessage] = useState('')
  const [cues, setCues] = useState<SubtitleCue[]>([]),
    [offset, setOffset] = useState(0),
    [onlyReview, setOnlyReview] = useState(false),
    [searchQuery, setSearchQuery] = useState(''),
    [bilingual, setBilingual] = useState(false),
    [page, setPage] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const dragDepthRef = useRef(0)
  const prevSourceRef = useRef(source)
  const activeTab = useUIStore(s => s.activeTab)

  useEffect(() => {
    if (source === prevSourceRef.current) return
    prevSourceRef.current = source
    const trimmed = source.trim()
    if (!trimmed) return
    if (AUDIO_FILE_RE.test(trimmed)) setRecognitionMode('music')
    else if (VIDEO_FILE_RE.test(trimmed)) setRecognitionMode('speech')
  }, [source])

  const busy = ['installing', 'preparing', 'transcribing', 'translating', 'exporting'].includes(
    state.stage,
  )
  const translated = target !== 'original' && target !== spoken
  const needsLocalTranslationModel = translated && !fastLocalTranslate
  const isLightSpeechModel = speech === 'mini' || speech === 'lite'
  const ready =
    !!readiness?.speech[speech] &&
    (!needsLocalTranslationModel || !!readiness?.translation[translation])
  const lowMemory =
    needsLocalTranslationModel && translation === 'quality' && !!readiness && readiness.ramGB < 24
  const gpuReady =
    (isLightSpeechModel ? true : !!readiness?.gpu?.speech[speech]) &&
    (!needsLocalTranslationModel || !!readiness?.gpu?.translation)
  const gpuSelected = compute === 'auto' && !isLightSpeechModel && gpuReady
  const cpuName = readiness?.cpu?.name?.trim()
  const cpuLabel = cpuName ? `CPU · ${cpuName}` : t.cpuDevice

  const detailLabel = useMemo(() => {
    switch (state.detail) {
      case 'retrying-full-audio':
        return t.retryingSpeech
      case 'retrying-speech-timing':
        return t.retryingTiming
      case 'gpu-fallback':
        return t.gpuFallback
      case 'optimizing-gpu-model':
        return t.optimizingGpu
      case 'fast-translate':
        return t.fastTranslating
      default:
        return state.detail
    }
  }, [state.detail, t])

  const activeDevice =
    state.acceleration && ['transcribing', 'translating'].includes(state.stage)
      ? state.acceleration[state.stage === 'translating' ? 'translation' : 'speech']
      : null

  useEffect(() => {
    if (!busy) {
      setElapsedSec(0)
      return
    }
    const startedAt = Date.now()
    setElapsedSec(0)
    const timer = setInterval(() => {
      setElapsedSec(Math.round((Date.now() - startedAt) / 100) / 10)
    }, 100)
    return () => clearInterval(timer)
  }, [busy, state.id])

  useEffect(() => {
    let disposed = false
    void window.cortexDl
      .getLocalSubtitleState()
      .then(current => {
        if (!disposed) setState(current)
      })
      .catch(error => {
        if (!disposed) setMessage(error instanceof Error ? error.message : String(error))
      })
    return () => {
      disposed = true
    }
  }, [])

  useEffect(() => {
    if (busy || activeTab !== 'subtitles') return
    let disposed = false,
      inFlight = false,
      refreshQueued = false,
      timer: ReturnType<typeof setTimeout> | undefined
    const refresh = async () => {
      if (disposed) return
      if (inFlight) {
        refreshQueued = true
        return
      }
      inFlight = true
      clearTimeout(timer)
      try {
        const models = await window.cortexDl.getLocalSubtitleReadiness()
        if (!disposed) setReadiness(models)
      } catch (error) {
        if (!disposed) setMessage(error instanceof Error ? error.message : String(error))
      } finally {
        inFlight = false
        if (!disposed && refreshQueued) {
          refreshQueued = false
          void refresh()
        } else if (!disposed && activeTab === 'subtitles')
          timer = setTimeout(() => void refresh(), 30000)
      }
    }
    const focus = () => {
      if (activeTab === 'subtitles' && !window.document.hidden) void refresh()
    }
    void refresh()
    window.addEventListener('focus', focus)
    window.document.addEventListener('visibilitychange', focus)
    return () => {
      disposed = true
      clearTimeout(timer)
      window.removeEventListener('focus', focus)
      window.document.removeEventListener('visibilitychange', focus)
    }
  }, [busy, state.id, activeTab])

  useEffect(() => {
    if (!busy) return
    let disposed = false,
      timer: ReturnType<typeof setTimeout>
    const poll = async () => {
      try {
        const current = await window.cortexDl.getLocalSubtitleState()
        if (disposed) return
        setState(current)
        if (!['idle', 'ready', 'canceled', 'error'].includes(current.stage))
          timer = setTimeout(poll, 700)
      } catch (error) {
        if (!disposed) {
          setMessage(error instanceof Error ? error.message : String(error))
          timer = setTimeout(poll, 1500)
        }
      }
    }
    timer = setTimeout(poll, 250)
    return () => {
      disposed = true
      clearTimeout(timer)
    }
  }, [busy, state.id])

  useEffect(() => {
    if (state.document && ['ready', 'error', 'canceled'].includes(state.stage)) {
      setCues(state.document.cues)
      setOffset(0)
      setPage(0)
      setOnlyReview(false)
      setSearchQuery('')
    }
  }, [state.document, state.stage])

  const invoke = async (action: () => Promise<void>) => {
    setPending(true)
    setMessage('')
    try {
      await action()
    } catch (error) {
      setMessage(errorLabel(error instanceof Error ? error.message : String(error)))
    } finally {
      setPending(false)
    }
  }

  const begin = (install: boolean) =>
    void invoke(async () => {
      const id = install
        ? await window.cortexDl.installSubtitleModels(
            speech,
            needsLocalTranslationModel ? translation : null,
            compute,
          )
        : await window.cortexDl.startLocalSubtitles({
            source,
            sourceLanguage: spoken,
            targetLanguage: target,
            speechModel: speech,
            translationModel: translation,
            recognitionMode,
            compute,
            ...(fastLocalTranslate ? { fastTranslate: true } : {}),
          })
      setState({ id, mode: 'local', stage: install ? 'installing' : 'preparing', progress: null })
      setCues([])
    })

  const handlePaste = () => {
    if (!navigator.clipboard?.readText) return
    void navigator.clipboard
      .readText()
      .then(text => {
        const cleaned = text.trim()
        if (cleaned) setSource(cleaned)
      })
      .catch(() => {})
  }

  const handleSwapLanguages = () => {
    if (spoken === 'auto' || target === 'original' || spoken === target) return
    const prevSpoken = spoken
    setSpoken(target)
    setTarget(prevSpoken)
  }

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    if (busy || pending) return
    dragDepthRef.current += 1
    if (e.dataTransfer?.types?.includes('Files')) setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    dragDepthRef.current = 0
    setIsDragging(false)
    if (busy || pending) return
    const files = Array.from(e.dataTransfer.files ?? [])
    if (!files.length) return
    const resolvedPaths = window.cortexDl.getDroppedMediaPaths?.(files) ?? []
    const match = resolvedPaths.find(p => SUPPORTED_DROP_RE.test(p))
    if (match) {
      setSource(match)
      if (AUDIO_FILE_RE.test(match)) {
        setRecognitionMode('music')
      }
    }
  }

  const document = state.document
  const localVideo = !!document?.localFile && VIDEO_FILE_RE.test(document.localFile)
  const localAudio = !!document?.localFile && AUDIO_FILE_RE.test(document.localFile)
  const adjusted = useMemo(
    () =>
      cues.map(cue => ({
        ...cue,
        start: Math.round((cue.start + offset) * 1000) / 1000,
        end: Math.round((cue.end + offset) * 1000) / 1000,
      })),
    [cues, offset],
  )
  const valid =
    !!document &&
    adjusted.length > 0 &&
    adjusted.every(
      (c, i) =>
        c.text.trim() &&
        Number.isFinite(c.start) &&
        Number.isFinite(c.end) &&
        c.start >= 0 &&
        c.end > c.start &&
        c.end <= document.duration + 0.1 &&
        (!i || c.start >= adjusted[i - 1].end - 0.001),
    )
  const reviewed = cues.filter(cue => cue.review).length
  const visible = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return cues.filter(cue => {
      if (onlyReview && !cue.review) return false
      if (q && !cue.text.toLowerCase().includes(q) && !cue.original.toLowerCase().includes(q))
        return false
      return true
    })
  }, [cues, onlyReview, searchQuery])
  const pages = Math.max(1, Math.ceil(visible.length / 20)),
    currentPage = Math.min(page, pages - 1)
  const updateCue = (id: number, patch: Partial<SubtitleCue>) =>
    setCues(old => old.map(cue => (cue.id === id ? { ...cue, ...patch } : cue)))

  const save = (format: SubtitleExportFormat) =>
    void invoke(async () => {
      const file = await window.cortexDl.exportLocalSubtitles(
        document!.id,
        adjusted,
        format,
        bilingual,
      )
      if (file) window.dispatchEvent(new Event('cortex:subtitle-files-changed'))
      if (file) useUIStore.getState().showToast(t.saved)
    })

  const copyAll = () => {
    const lines = adjusted.map(cue =>
      bilingual && cue.original.trim() && cue.original.trim() !== cue.text.trim()
        ? `${cue.text}\n${cue.original}`
        : cue.text,
    )
    void navigator.clipboard
      ?.writeText(lines.join('\n\n'))
      .then(() => useUIStore.getState().showToast(t.copied))
      .catch(() => {})
  }

  const handleRetranslate = (nextTarget: SubtitleLanguage | 'original') => {
    if (!document || !window.cortexDl.retranslateSubtitles) return
    void invoke(async () => {
      const id = await window.cortexDl.retranslateSubtitles!({
        id: document.id,
        targetLanguage: nextTarget,
        mode: fastLocalTranslate ? 'fast' : 'local',
        translationModel: translation,
        compute,
      })
      setState(prev => ({ ...prev, id, stage: 'translating', progress: null }))
    })
  }

  const clearSession = () =>
    void invoke(async () => {
      const current = await window.cortexDl.clearLocalSubtitles(state.id)
      const ui = useUIStore.getState()
      if (ui.mediaPlayerFile?.subtitlePreview) ui.setMediaPlayerFile(null)
      setState(current)
      setSource('')
      setCues([])
      setOffset(0)
      setOnlyReview(false)
      setSearchQuery('')
      setBilingual(false)
      setPage(0)
      ui.showToast(t.cleared)
    })

  const pipelineStep =
    state.stage === 'preparing' || state.stage === 'installing'
      ? 0
      : state.stage === 'transcribing'
        ? 1
        : state.stage === 'translating' || state.stage === 'exporting'
          ? 2
          : 0

  return (
    <section
      className={`subtitle-studio custom-scrollbar ${isDragging ? 'is-dragging' : ''}`}
      dir={ar ? 'rtl' : 'ltr'}
      onDragEnter={handleDragEnter}
      onDragOver={e => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="ss-inner">
        {isDragging && (
          <div className="ss-drop-overlay" aria-hidden="true">
            <div className="ss-drop-card">
              <Upload size={34} />
              <strong>{t.dropHint}</strong>
            </div>
          </div>
        )}

        <header className="ss-header">
          <div className="ss-header-copy">
            <h1>{t.title}</h1>
            <p>{t.intro}</p>
          </div>
          <div className="ss-header-actions">
            <span className="ss-local">
              <ShieldCheck size={15} />
              {t.local}
            </span>
            {(source || state.id) && (
              <button
                type="button"
                className="ss-button ss-clear"
                disabled={busy || pending}
                onClick={clearSession}
              >
                <Trash2 size={15} />
                {t.clear}
              </button>
            )}
          </div>
        </header>

        <div className="ss-card ss-source">
          <label htmlFor="ss-source">
            <span className="ss-source-badge" aria-hidden="true">
              <Captions size={16} />
            </span>
            {t.source}
          </label>
          <div className="ss-input-row">
            <input
              id="ss-source"
              dir="ltr"
              value={source}
              onChange={event => setSource(event.target.value)}
              placeholder={t.placeholder}
              disabled={busy || pending}
            />
            {enhancedUi && (
              <button
                type="button"
                className="ss-button ss-paste"
                disabled={busy || pending}
                onClick={handlePaste}
                title={t.pasteLink}
              >
                <ClipboardPaste size={16} />
                {t.pasteLink}
              </button>
            )}
            <button
              type="button"
              className="ss-button ss-folder"
              disabled={busy || pending}
              onClick={() =>
                void invoke(async () => {
                  const file = await window.cortexDl.selectSubtitleMedia()
                  if (file) {
                    setSource(file)
                    if (AUDIO_FILE_RE.test(file)) setRecognitionMode('music')
                  }
                })
              }
            >
              <FolderOpen size={17} />
              {t.choose}
            </button>
          </div>

          <div className="ss-options">
            <SubtitleLanguageSelect
              label={t.spoken}
              lang={lang}
              value={spoken}
              disabled={busy || pending}
              onChange={value => setSpoken(value as typeof spoken)}
              options={[
                { value: 'auto', label: t.auto },
                ...Object.entries(SUBTITLE_LANGUAGES).map(([code, name]) => ({
                  value: code,
                  label: languageName(code, name),
                  keywords: name,
                })),
              ]}
            />
            <button
              type="button"
              className="ss-swap-btn"
              title={t.swapLanguages}
              aria-label={t.swapLanguages}
              disabled={busy || pending || spoken === 'auto' || target === 'original'}
              onClick={handleSwapLanguages}
            >
              <ArrowLeftRight size={18} />
            </button>
            <SubtitleLanguageSelect
              label={t.target}
              lang={lang}
              value={target}
              disabled={busy || pending}
              onChange={value => setTarget(value as typeof target)}
              options={[
                { value: 'original', label: t.original },
                ...Object.entries(SUBTITLE_LANGUAGES).map(([code, name]) => ({
                  value: code,
                  label: languageName(code, name),
                  keywords: name,
                })),
              ]}
            />
          </div>

          <div className="ss-options ss-model-options">
            <label>
              {t.accuracy}
              <span className="ss-select-wrap">
                <select
                  value={speech}
                  disabled={busy || pending}
                  onChange={e => setSpeech(e.target.value as SpeechModel)}
                >
                  {enhancedUi && <option value="mini">{t.miniModel}</option>}
                  {enhancedUi && <option value="lite">{t.liteModel}</option>}
                  <option value="accurate">{t.accurate}</option>
                  <option value="fast">{t.fast}</option>
                </select>
                <ChevronDown size={16} className="ss-select-chevron" aria-hidden="true" />
              </span>
            </label>
            {translated && (
              <label>
                {t.translation}
                <span className="ss-select-wrap">
                  <select
                    value={fastLocalTranslate ? 'fast-online' : translation}
                    disabled={busy || pending}
                    onChange={e => {
                      if (e.target.value === 'fast-online') {
                        setFastLocalTranslate(true)
                      } else {
                        setFastLocalTranslate(false)
                        setTranslation(e.target.value as TranslationModel)
                      }
                    }}
                  >
                    <option value="standard">{t.standard}</option>
                    <option value="quality">{t.quality}</option>
                    {enhancedUi && <option value="fast-online">{t.fastCloudTranslation}</option>}
                  </select>
                  <ChevronDown size={16} className="ss-select-chevron" aria-hidden="true" />
                </span>
              </label>
            )}
          </div>
          {translated && fastLocalTranslate && (
            <p className="ss-audio-hint ss-fast-cloud-note">
              <Zap size={14} aria-hidden="true" />
              <span>{t.fastCloudHint}</span>
            </p>
          )}
          <div className="ss-options ss-content-options">
            <label htmlFor="ss-audio-content">{t.content}</label>
            <div className="ss-audio-picker">
              {recognitionMode === 'music' ? (
                <Music size={18} className="ss-audio-icon is-music" aria-hidden="true" />
              ) : (
                <Mic size={18} className="ss-audio-icon is-speech" aria-hidden="true" />
              )}
              <select
                id="ss-audio-content"
                aria-describedby="ss-audio-hint"
                value={recognitionMode}
                disabled={busy || pending}
                onChange={e => setRecognitionMode(e.target.value as RecognitionMode)}
              >
                <option value="speech">{t.speechContent}</option>
                <option value="music">{t.musicContent}</option>
              </select>
              <ChevronDown size={16} className="ss-audio-chevron" aria-hidden="true" />
            </div>
            <p id="ss-audio-hint" className="ss-audio-hint">
              <Info size={14} aria-hidden="true" />
              <span>{recognitionMode === 'music' ? t.musicHint : t.speechHint}</span>
            </p>
          </div>
          <SubtitleComputeSelector
            t={t}
            compute={compute}
            speech={speech}
            readiness={readiness}
            gpuSelected={gpuSelected}
            cpuName={cpuName}
            cpuLabel={cpuLabel}
            disabled={busy || pending}
            onChange={setCompute}
          />

          {lowMemory && (
            <p className="ss-warning">
              <AlertCircle size={16} />
              {t.memory}
            </p>
          )}

          <div className="ss-start-row">
            <button
              type="button"
              className="ss-button ss-primary"
              disabled={busy || pending || !ready || !source.trim() || lowMemory}
              onClick={() => begin(false)}
            >
              <Captions size={17} />
              {t.start}
            </button>
            {ready && (
              <span className="ss-ready">
                <CheckCircle2 size={15} />
                {t.ready}
              </span>
            )}
          </div>
        </div>

        {!ready && (
          <div className="ss-card ss-setup">
            <div>
              <h2>
                <Download size={19} />
                {t.setup}
              </h2>
              <p>{t.setupNote}</p>
              <small dir="ltr">
                {speech === 'mini'
                  ? 'Base Q5 · 57 MB'
                  : speech === 'lite'
                    ? 'Small Q5 · 181 MB'
                    : speech === 'accurate'
                      ? 'Large v3 · 3.10 GB'
                      : 'Large v3 Turbo · 547 MB'}
                {needsLocalTranslationModel
                  ? translation === 'standard'
                    ? ' + TranslateGemma 4B · 2.49 GB + engines · 29 MB'
                    : ' + TranslateGemma 12B · 7.30 GB + engines · 29 MB'
                  : ' + engine · 10 MB'}
              </small>
            </div>
            <button
              type="button"
              className="ss-button ss-setup-btn"
              disabled={busy || pending || lowMemory || !readiness}
              onClick={() => begin(true)}
            >
              <Download size={16} />
              {t.download}
            </button>
            {needsLocalTranslationModel && (
              <a href="https://ai.google.dev/gemma/terms" target="_blank" rel="noreferrer">
                {t.license}
              </a>
            )}
          </div>
        )}

        {ready && readiness?.gpu && compute === 'auto' && !gpuReady && (
          <div className="ss-card ss-setup ss-gpu-setup">
            <div>
              <h2>
                <ShieldCheck size={19} />
                {t.gpuSetup}
              </h2>
              <p>{t.gpuNote}</p>
              <small>
                {readiness.gpu.name} · {Math.round(readiness.gpu.memoryMB / 1024)} GB
              </small>
            </div>
            <button
              type="button"
              className="ss-button ss-setup-btn"
              disabled={busy || pending || lowMemory}
              onClick={() => begin(true)}
            >
              <Download size={16} />
              {t.gpuDownload}
            </button>
          </div>
        )}

        {busy && (
          <div className="ss-card ss-operation" role="status" aria-live="polite">
            <div className="ss-operation-title">
              <LoaderCircle size={18} className="spin" />
              <strong>
                {
                  t[
                    state.stage as
                      'installing' | 'preparing' | 'transcribing' | 'translating' | 'exporting'
                  ]
                }
              </strong>
              <span className="ss-elapsed-pill" dir="ltr">
                {elapsedSec.toFixed(1)}s
              </span>
              <button
                type="button"
                className="ss-button ss-cancel"
                disabled={pending}
                onClick={() => void invoke(() => window.cortexDl.cancelLocalSubtitles(state.id))}
              >
                <X size={16} />
                {t.cancel}
              </button>
            </div>

            {state.stage !== 'installing' && state.stage !== 'exporting' && (
              <div className="ss-pipeline" aria-hidden="true">
                {[t.stepFetch, t.stepSync, t.stepTranslate].map((stepLabel, idx) => {
                  const done = idx < pipelineStep
                  const current = idx === pipelineStep
                  return (
                    <div
                      key={stepLabel}
                      className={`ss-pipeline-step ${done ? 'done' : ''} ${current ? 'current' : ''}`}
                    >
                      <span className="ss-pipeline-dot">
                        {done ? <Check size={11} /> : idx + 1}
                      </span>
                      <span>{stepLabel}</span>
                    </div>
                  )
                })}
              </div>
            )}

            <div
              className={`ss-progress ${state.progress === null ? 'indeterminate' : ''}`}
              role="progressbar"
              aria-label={t.start}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={state.progress ?? undefined}
            >
              <span style={{ width: state.progress === null ? '35%' : `${state.progress}%` }} />
            </div>
            {activeDevice && (
              <small className="ss-active-device">
                <bdi>
                  {activeDevice === 'gpu' ? `GPU · ${state.acceleration?.device}` : cpuLabel}
                </bdi>
                {state.stage === 'transcribing' && state.acceleration?.compact
                  ? ` · ${t.gpuCompact}`
                  : ''}
              </small>
            )}
            <small>
              {state.progress === null ? t.preparingHint : `${Math.round(state.progress)}%`}
              {state.detail && state.detail !== 'ready' ? ` · ${detailLabel}` : ''}
            </small>
          </div>
        )}

        {(message || state.error) && (
          <div className="ss-error" role="alert">
            <AlertCircle size={18} />
            <div className="ss-error-body">
              <span>{message || errorLabel(state.error!)}</span>
            </div>
          </div>
        )}

        {state.stage === 'canceled' && <p className="ss-muted">{t.canceled}</p>}

        {document && !busy && (
          <SubtitleReviewPanel
            t={t}
            document={document}
            cues={cues}
            visible={visible}
            reviewed={reviewed}
            onlyReview={onlyReview}
            searchQuery={searchQuery}
            bilingual={bilingual}
            offset={offset}
            valid={valid}
            pending={pending}
            localVideo={localVideo}
            localAudio={localAudio}
            pages={pages}
            currentPage={currentPage}
            languageName={languageName}
            onPlayPreview={() =>
              void invoke(async () => {
                useUIStore.getState().setMediaPlayerFile({
                  filePath: document.localFile!,
                  title: document.name,
                  subtitlePreview: {
                    language: document.targetLanguage,
                    vtt: serializeSubtitles(adjusted, document.duration, 'vtt', { bilingual }),
                    bilingual,
                    cues: adjusted.map(cue => ({
                      start: cue.start,
                      end: cue.end,
                      text: cue.text,
                      original: cue.original,
                    })),
                  },
                })
              })
            }
            onEmbedVideo={format =>
              void invoke(async () => {
                const id = await window.cortexDl.embedLocalSubtitles(
                  document.id,
                  adjusted,
                  format,
                  bilingual,
                )
                if (id)
                  setState({ id, mode: 'local', stage: 'exporting', progress: null, document })
              })
            }
            onSave={save}
            onCopyAll={copyAll}
            onSelectOnlyReview={next => {
              setOnlyReview(next)
              setPage(0)
            }}
            onSearchChange={next => {
              setSearchQuery(next)
              setPage(0)
            }}
            onToggleBilingual={() => setBilingual(v => !v)}
            onOffsetChange={setOffset}
            onUpdateCue={updateCue}
            onPageChange={setPage}
            onRetranslate={
              typeof window.cortexDl?.retranslateSubtitles === 'function'
                ? handleRetranslate
                : undefined
            }
          />
        )}
      </div>
    </section>
  )
}
