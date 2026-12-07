// Main download composer: URL drop/paste, format & quality selection, visual trimmer, and batch queue
import { primaryAnalysis } from '../lib/analysisSession'
import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { formatMessage, translations } from '../translations'
import {
  FolderPlus,
  Scissors,
  UploadCloud,
  AlertCircle,
  KeyRound,
  Upload,
  ExternalLink,
} from 'lucide-react'
import { GET_COOKIES_EXTENSION_URL } from '../../../Shared/cookieVault'
import { CookiesVaultModal } from './CookiesVaultCard'
import AnimatedSegmentedControl from './AnimatedSegmentedControl'
import type { TrimRange } from './AdvancedTrimmer/AdvancedTrimmer'
import { getTrimmerContext } from './AdvancedTrimmer/trimSource'

const AdvancedTrimmer = lazy(() => import('./AdvancedTrimmer/AdvancedTrimmer'))
import UrlInputBar from './UrlInputBar'
import SmartImage from './SmartImage'
import QuickAccessBar from '../platforms/QuickAccessBar'
import { variantLabel } from '../lib/variantLabel'
import { MAX_BATCH_ITEMS } from '../constants/limits'
import { useUIStore } from '../stores/useUIStore'
import { useLang, useSettingsStore } from '../stores/useSettingsStore'
import { useFormStore, useAvailableVideoQualities } from '../stores/useFormStore'
import {
  onPasteAndAnalyze,
  handleAnalyzeUrlDirectly,
  onPickFolder,
  onDownloadNow,
  onAddToList,
  onStartBatchDownload,
  onOpenExternal,
  removeAnalyzedPlaylistVideo,
  togglePlaylistItemSelected,
  selectAllPlaylistItems,
  deselectAllPlaylistItems,
  clearPlaylistItems,
} from '../actions/downloadActions'
import { useCommentsStore } from '../stores/useCommentsStore'

import AnalysisActivity from './AddDownloadTab/AnalysisActivity'
import UrlAnalysisView from './AddDownloadTab/UrlAnalysisView'
import PlaylistView from './AddDownloadTab/PlaylistView'
import BatchListView from './AddDownloadTab/BatchListView'

export type BatchItemStatus = 'pending' | 'processing' | 'success' | 'error'

export type BatchItem = {
  id: string
  url: string
  title?: string
  thumbnail?: string
  format: any
  loading?: boolean
  quality?: string | null
  authSource?: AuthSource
  status?: BatchItemStatus
  errorMessage?: string
}

const AddDownloadTab: React.FC = () => {
  useEffect(
    () => () => {
      primaryAnalysis.cancel()
      useUIStore.getState().setAnalyzing(false)
    },
    [],
  )
  const lang = useLang()
  const t = translations[lang]

  const url = useUIStore(s => s.url)
  const setUrl = useUIStore(s => s.setUrl)
  const directory = useUIStore(s => s.directory)
  const batchItems = useUIStore(s => s.batchItems)
  const setBatchItems = useUIStore(s => s.setBatchItems)
  const globalError = useUIStore(s => s.globalError)
  const analyzeResult = useUIStore(s => s.analyzeResult)
  const analyzing = useUIStore(s => s.analyzing)
  const analysisStage = useUIStore(s => s.analysisStage)
  const showToast = useUIStore(s => s.showToast)

  const subfolderName = useFormStore(s => s.subfolderName)
  const setSubfolderName = useFormStore(s => s.setSubfolderName)
  const speedLimit = useFormStore(s => s.speedLimit)
  const setSpeedLimit = useFormStore(s => s.setSpeedLimit)
  const targetFormat = useFormStore(s => s.targetFormat)
  const setTargetFormat = useFormStore(s => s.setTargetFormat)
  const isAudioMode = useFormStore(s => s.isAudioMode)
  const setIsAudioMode = useFormStore(s => s.setIsAudioMode)
  const selectedQuality = useFormStore(s => s.selectedQuality)
  const setSelectedQuality = useFormStore(s => s.setSelectedQuality)
  const selectedVariantUrl = useFormStore(s => s.selectedVariantUrl)
  const setSelectedVariantUrl = useFormStore(s => s.setSelectedVariantUrl)
  const startTime = useFormStore(s => s.startTime)
  const setStartTime = useFormStore(s => s.setStartTime)
  const endTime = useFormStore(s => s.endTime)
  const setEndTime = useFormStore(s => s.setEndTime)
  const trimMode = useFormStore(s => s.trimMode)
  const setTrimMode = useFormStore(s => s.setTrimMode)
  const setSelectedYtdlpFormatId = useFormStore(s => s.setSelectedYtdlpFormatId)
  const availableVideoQualities = useAvailableVideoQualities()

  const setCommentsSuccessPath = useCommentsStore(s => s.setCommentsSuccessPath)
  const setIsCommentsDownloading = useCommentsStore(s => s.setIsCommentsDownloading)

  const cookieVault = useSettingsStore(s => s.cookieVault)
  const cookieImporting = useSettingsStore(s => s.cookieImporting)
  const importCookiesFile = useSettingsStore(s => s.importCookiesFile)

  const [isTrimmerOpen, setIsTrimmerOpen] = useState(false)
  const [isDraggingOver, setIsDraggingOver] = useState(false)
  const [isCookiesModalOpen, setIsCookiesModalOpen] = useState(false)

  const isAuthError = Boolean(
    globalError &&
    [t.youtube_auth_required, t.platform_auth_required, t.threads_post_unavailable].includes(
      globalError,
    ),
  )

  const reanalyzeIfUrlPresent = () => {
    const trimmed = useUIStore.getState().url.trim()
    if (/^https?:\/\//i.test(trimmed)) {
      void handleAnalyzeUrlDirectly(trimmed)
    }
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isDraggingOver) setIsDraggingOver(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDraggingOver(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDraggingOver(false)

    const droppedText =
      e.dataTransfer.getData('text') ||
      e.dataTransfer.getData('text/plain') ||
      e.dataTransfer.getData('URL')
    if (droppedText) {
      const trimmed = droppedText.trim()
      if (trimmed) {
        setUrl(trimmed)
        void handleAnalyzeUrlDirectly(trimmed)
        showToast(t.drag_drop_toast)
      }
    }
  }

  const trimmerSource = useMemo(() => {
    return getTrimmerContext(analyzeResult, selectedQuality, selectedVariantUrl)
  }, [analyzeResult, selectedQuality, selectedVariantUrl])

  useEffect(() => {
    setIsTrimmerOpen(false)
  }, [url])

  const applyTrimRange = (range: TrimRange) => {
    setStartTime(range.startTime)
    setEndTime(range.endTime)
  }

  return (
    <div
      className="tab-content fade-in centered-layout flex flex-col h-full relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <AnimatePresence>
        {isDraggingOver && (
          <motion.div
            className="drag-drop-overlay"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            <div className="drag-drop-dashed-border">
              <motion.div
                animate={{ y: [0, -10, 0] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(56, 189, 248, 0.15)',
                  padding: '20px',
                  borderRadius: '50%',
                }}
              >
                <UploadCloud size={54} className="text-cyan-400" />
              </motion.div>

              <div style={{ textAlign: 'center' }}>
                <h2
                  style={{
                    fontSize: '1.4rem',
                    fontWeight: 700,
                    color: '#f8fafc',
                    margin: 0,
                    marginBottom: '8px',
                  }}
                >
                  {t.drag_drop_title}
                </h2>
                <p style={{ fontSize: '0.95rem', color: '#94a3b8', margin: 0 }}>
                  {t.drag_drop_subtitle}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <header className="content-header centered-header">
        <h1 className="gradient-text">{t.add_title}</h1>
      </header>

      <section className="minimal-panel">
        <div className="input-group">
          <div className="w-full">
            <UrlInputBar
              analyzing={analyzing}
              analyzingText={t.analyzing}
              batchCount={batchItems.length}
              maxBatchItems={MAX_BATCH_ITEMS}
              placeholderText={t.url_placeholder}
              pasteAndGoText={t.paste_and_go || 'Paste & Go'}
              analyzeText={t.analyze_btn}
              batchFullText={formatMessage(t.batch_full_placeholder, { max: MAX_BATCH_ITEMS })}
              onPasteAndAnalyze={onPasteAndAnalyze}
              onAnalyze={handleAnalyzeUrlDirectly}
              onClear={() => setUrl('')}
              initialUrl={url}
            />
          </div>

          <div className="modern-chips-grid flex flex-row justify-between items-center w-full">
            <div className="chip-group flex flex-row items-center gap-2">
              <button
                className={`modern-chip transition-all duration-300 ease-in-out transform hover:scale-105 hover:-translate-y-1 ${!isAudioMode ? 'chip-active-blue hover:shadow-[0_8px_30px_rgba(34,211,238,0.4)]' : ''}`}
                onClick={() => {
                  setIsAudioMode(false)
                  setTargetFormat('mp4')
                }}
              >
                {t.btn_video}
              </button>
              <button
                className={`modern-chip transition-all duration-300 ease-in-out transform hover:scale-105 hover:-translate-y-1 ${isAudioMode ? 'chip-active-purple hover:shadow-[0_8px_30px_rgba(168,85,247,0.4)]' : ''}`}
                onClick={() => {
                  setIsAudioMode(true)
                  setTargetFormat('mp3')
                  setSelectedQuality('')
                  setSelectedYtdlpFormatId(null)
                }}
              >
                {t.btn_audio}
              </button>
            </div>

            <div className="chip-group flex flex-row items-center gap-3">
              <button type="button" className="cortex-pill cursor-pointer" onClick={onPickFolder}>
                <span className="text-lg">📁</span>
                <span className="text-white text-sm font-medium">
                  {directory ? directory.split(/[\\/]/).pop() : t.save_to}
                </span>
              </button>

              <div className="cortex-pill">
                <FolderPlus size={16} className="text-cyan-400" />
                <input
                  className="cortex-pill-input"
                  placeholder={t.new_folder_placeholder}
                  value={subfolderName}
                  onChange={e => setSubfolderName(e.target.value)}
                />
              </div>

              <select
                className="speed-select h-[42px] rounded-full"
                value={speedLimit}
                onChange={e => setSpeedLimit(e.target.value)}
                title="Download Speed Limit"
              >
                <option value="auto">⚡ {t.speed_auto}</option>
                <option value="1M">1 MB/s</option>
                <option value="10M">10 MB/s</option>
                <option value="50M">50 MB/s</option>
                <option value="100M">100 MB/s</option>
              </select>

              <button
                type="button"
                className={`cortex-pill cursor-pointer${cookieVault.hasCookies ? ' cookies-pill--active' : ''}`}
                title={t.cookies.pillTooltip}
                onClick={() => setIsCookiesModalOpen(true)}
              >
                {cookieVault.hasCookies ? (
                  <span className="cookies-pill-dot" aria-hidden="true" />
                ) : (
                  <KeyRound size={15} className="text-cyan-400" />
                )}
                <span className="text-white text-sm font-medium">
                  {cookieVault.hasCookies
                    ? formatMessage(t.cookies.pillActive, { count: cookieVault.platforms.length })
                    : t.cookies.pillLabel}
                </span>
              </button>
            </div>
          </div>

          {analyzing && !analyzeResult && (
            <AnalysisActivity key={url} stage={analysisStage} lang={lang} />
          )}

          {analyzeResult && (
            <div className="fade-in">
              {analyzeResult.kind === 'playlist' ? (
                <PlaylistView
                  analyzeResult={analyzeResult}
                  lang={lang}
                  MAX_BATCH_ITEMS={MAX_BATCH_ITEMS}
                  SmartImage={SmartImage}
                  removeAnalyzedPlaylistVideo={removeAnalyzedPlaylistVideo}
                  togglePlaylistItemSelected={togglePlaylistItemSelected}
                  selectAllPlaylistItems={selectAllPlaylistItems}
                  deselectAllPlaylistItems={deselectAllPlaylistItems}
                  clearPlaylistItems={clearPlaylistItems}
                />
              ) : (
                <UrlAnalysisView
                  key={url}
                  analyzeResult={analyzeResult}
                  analyzing={analyzing}
                  analysisStage={analysisStage}
                  url={url}
                  lang={lang}
                  SmartImage={SmartImage}
                  setCommentsSuccessPath={setCommentsSuccessPath}
                  setIsCommentsDownloading={setIsCommentsDownloading}
                  showToast={showToast}
                />
              )}

              <div className="advanced-options">
                <div className="format-quality-row">
                  <div className="option-box">
                    <label className="option-label">{t.format_label || 'File Format'}</label>
                    <div className="flex flex-wrap gap-2" style={{ padding: 6 }}>
                      <AnimatedSegmentedControl
                        wrap={true}
                        options={
                          !isAudioMode
                            ? [
                                { value: 'mp4', label: 'MP4' },
                                { value: 'mkv', label: 'MKV' },
                                { value: 'avi', label: 'AVI' },
                                { value: 'mov', label: 'MOV' },
                                { value: 'webm', label: 'WEBM' },
                                { value: 'ogv', label: 'OGV' },
                                { value: 'm4v', label: 'M4V' },
                              ]
                            : [
                                { value: 'mp3', label: 'MP3' },
                                { value: 'wav', label: 'WAV' },
                                { value: 'm4a', label: 'M4A' },
                                { value: 'ogg', label: 'OGG' },
                                { value: 'flac', label: 'FLAC' },
                                { value: 'aac', label: 'AAC' },
                                { value: 'opus', label: 'OPUS' },
                                { value: 'wma', label: 'WMA' },
                              ]
                        }
                        value={targetFormat}
                        onChange={v => setTargetFormat(v as any)}
                        size="md"
                      />
                    </div>
                  </div>

                  {!isAudioMode && (
                    <div className="option-box">
                      <label className="option-label">{t.quality_label}</label>
                      {analyzing ? (
                        <div className="analysis-quality-loading" aria-hidden="true">
                          <span />
                          <span />
                        </div>
                      ) : (
                        <select
                          className="quality-select"
                          value={selectedQuality}
                          onChange={e => {
                            setSelectedQuality(e.target.value)
                            setSelectedYtdlpFormatId(e.target.value || null)
                          }}
                        >
                          <option value="">
                            {t.quality_best || 'Best Auto'}
                            {availableVideoQualities?.[0]
                              ? ` (${availableVideoQualities[0].height}p)`
                              : ''}
                          </option>
                          {availableVideoQualities && availableVideoQualities.length > 0
                            ? availableVideoQualities.map(q => (
                                <option key={`${q.height}p`} value={`${q.height}p`}>
                                  {q.height}p {q.fps > 0 ? `(${q.fps}fps)` : ''}
                                </option>
                              ))
                            : analyzeResult?.kind !== 'ytdlp' && (
                                <>
                                  <option value="2160p">{t.quality_4k || '4K'}</option>
                                  <option value="1440p">{t.quality_2k || '2K'}</option>
                                  <option value="1080p">{t.quality_1080p || '1080p'}</option>
                                  <option value="720p">{t.quality_720p || '720p'}</option>
                                </>
                              )}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {trimmerSource ? (
                  <>
                    <button
                      type="button"
                      className={`trimmer-toggle-btn${isTrimmerOpen ? ' trimmer-toggle-btn--active' : ''}`}
                      onClick={() => {
                        const next = !isTrimmerOpen
                        setIsTrimmerOpen(next)
                        if (!next) {
                          setStartTime('')
                          setEndTime('')
                        }
                      }}
                    >
                      <Scissors size={15} />
                      <span>
                        {isTrimmerOpen
                          ? t.trimmer.closeTrimmer
                          : trimmerSource.isLive
                            ? t.trimmer.clipLiveBtn
                            : t.trimmer.advancedTrimBtn}
                      </span>
                      {(startTime || endTime) && (
                        <span className="trimmer-toggle-badge" dir="ltr">
                          {startTime || '00:00:00'} → {endTime || 'END'}
                        </span>
                      )}
                    </button>

                    <div
                      className={`trimmer-collapse${isTrimmerOpen ? ' trimmer-collapse--open' : ''}`}
                    >
                      {isTrimmerOpen && (
                        <Suspense
                          fallback={
                            <div className="advanced-trimmer__loading-overlay" role="status">
                              <span>{t.trimmer.preparingPreview}</span>
                            </div>
                          }
                        >
                          <AdvancedTrimmer
                            key={url}
                            videoUrl={trimmerSource.videoUrl}
                            originalUrl={url}
                            duration={trimmerSource.duration}
                            isLive={trimmerSource.isLive}
                            initialStreamType={trimmerSource.streamType}
                            lang={lang}
                            initialStartTime={startTime}
                            initialEndTime={endTime}
                            trimMode={trimMode}
                            onTrimModeChange={setTrimMode}
                            onChange={applyTrimRange}
                            onConfirm={range => {
                              applyTrimRange(range)
                              showToast(
                                formatMessage(t.trimmer.trimSaved, {
                                  start: range.startTime,
                                  end: range.endTime,
                                }),
                              )
                            }}
                          />
                        </Suspense>
                      )}
                    </div>
                  </>
                ) : null}

                {analyzeResult.kind === 'hls-master' && (
                  <div className="option-box">
                    <label className="option-label">{t.quality_label}</label>
                    <select
                      className="quality-select"
                      value={selectedVariantUrl ?? ''}
                      onChange={e => setSelectedVariantUrl(e.target.value)}
                    >
                      {analyzeResult.variants.map((v: any) => (
                        <option value={v.url} key={v.url}>
                          {variantLabel(v, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
                <button
                  className="download-main-btn-large"
                  style={{
                    flex: 1,
                    opacity:
                      analyzeResult?.kind === 'playlist' &&
                      (analyzeResult.items.filter((i: any) => i.selected).length >
                        MAX_BATCH_ITEMS ||
                        analyzeResult.items.filter((i: any) => i.selected).length === 0)
                        ? 0.4
                        : 1,
                    cursor:
                      analyzeResult?.kind === 'playlist' &&
                      (analyzeResult.items.filter((i: any) => i.selected).length >
                        MAX_BATCH_ITEMS ||
                        analyzeResult.items.filter((i: any) => i.selected).length === 0)
                        ? 'not-allowed'
                        : 'pointer',
                  }}
                  onClick={onDownloadNow}
                  disabled={
                    analyzeResult?.kind === 'playlist' &&
                    (analyzeResult.items.filter((i: any) => i.selected).length > MAX_BATCH_ITEMS ||
                      analyzeResult.items.filter((i: any) => i.selected).length === 0)
                  }
                >
                  {t.start_download}
                </button>
                <button
                  style={{
                    flex: 1,
                    padding: '14px 20px',
                    borderRadius: 12,
                    border: '1px solid rgba(255,255,255,0.12)',
                    background: 'rgba(255,255,255,0.05)',
                    color: '#d1d5db',
                    fontWeight: 600,
                    fontSize: 15,
                    cursor:
                      batchItems.length >= MAX_BATCH_ITEMS ||
                      (analyzeResult?.kind === 'playlist' &&
                        (analyzeResult.items.filter((i: any) => i.selected).length >
                          MAX_BATCH_ITEMS ||
                          analyzeResult.items.filter((i: any) => i.selected).length === 0))
                        ? 'not-allowed'
                        : 'pointer',
                    opacity:
                      batchItems.length >= MAX_BATCH_ITEMS ||
                      (analyzeResult?.kind === 'playlist' &&
                        (analyzeResult.items.filter((i: any) => i.selected).length >
                          MAX_BATCH_ITEMS ||
                          analyzeResult.items.filter((i: any) => i.selected).length === 0))
                        ? 0.4
                        : 1,
                    transition: 'background 0.2s',
                  }}
                  onClick={onAddToList}
                  disabled={
                    batchItems.length >= MAX_BATCH_ITEMS ||
                    (analyzeResult?.kind === 'playlist' &&
                      (analyzeResult.items.filter((i: any) => i.selected).length >
                        MAX_BATCH_ITEMS ||
                        analyzeResult.items.filter((i: any) => i.selected).length === 0))
                  }
                  onMouseEnter={e => {
                    if (!(
                      batchItems.length >= MAX_BATCH_ITEMS ||
                      (analyzeResult?.kind === 'playlist' &&
                        (analyzeResult.items.filter((i: any) => i.selected).length >
                          MAX_BATCH_ITEMS ||
                          analyzeResult.items.filter((i: any) => i.selected).length === 0))
                    ))
                      e.currentTarget.style.background = 'rgba(255,255,255,0.1)'
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.background = 'rgba(255,255,255,0.05)'
                  }}
                >
                  {t.add_to_batch}
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-2">
            <BatchListView
              batchItems={batchItems}
              setBatchItems={setBatchItems}
              SmartImage={SmartImage}
            />
          </div>
        </div>

        {globalError ? (
          <div className="global-error-banner" role="alert" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
            <AlertCircle size={19} />
            <div className="error-banner-body">
              <span>{globalError}</span>
              {isAuthError && (
                <div className="error-banner-actions">
                  <button
                    type="button"
                    className="error-banner-btn error-banner-btn--primary"
                    disabled={cookieImporting}
                    onClick={() => void importCookiesFile(reanalyzeIfUrlPresent)}
                  >
                    <Upload size={14} />
                    <span>{cookieImporting ? t.cookies.importing : t.cookies.importBtn}</span>
                  </button>
                  <button
                    type="button"
                    className="error-banner-btn error-banner-btn--secondary"
                    onClick={() => void onOpenExternal(GET_COOKIES_EXTENSION_URL)}
                  >
                    <ExternalLink size={14} />
                    <span>{t.cookies.getExtensionBtn}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </section>

      <CookiesVaultModal
        isOpen={isCookiesModalOpen}
        onClose={() => setIsCookiesModalOpen(false)}
        onImported={reanalyzeIfUrlPresent}
      />

      {batchItems.length > 0 && (
        <div className="w-full mt-auto pt-4 flex-none">
          <div className="w-full max-w-full mx-auto px-2">
            {(() => {
              const isBatchProcessing = batchItems.some(b => b.status === 'processing')
              const errorCount = batchItems.filter(b => b.status === 'error').length
              return (
                <button
                  className="download-main-btn-large fade-in w-full"
                  onClick={onStartBatchDownload}
                  disabled={batchItems.length === 0 || isBatchProcessing}
                  style={{ opacity: isBatchProcessing ? 0.7 : 1, position: 'relative' }}
                >
                  {isBatchProcessing ? (
                    <span
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <div
                        className="spinner-sm"
                        style={{ width: 16, height: 16, borderWidth: 2 }}
                      ></div>
                      {t.processing_batch}
                    </span>
                  ) : errorCount > 0 ? (
                    formatMessage(t.retry_failed_batch, {
                      failed: errorCount,
                      count: batchItems.length,
                      max: MAX_BATCH_ITEMS,
                    })
                  ) : (
                    formatMessage(t.start_batch_download, {
                      count: batchItems.length,
                      max: MAX_BATCH_ITEMS,
                    })
                  )}
                </button>
              )
            })()}
          </div>
        </div>
      )}

      <QuickAccessBar onOpenExternal={onOpenExternal} />
    </div>
  )
}

export default AddDownloadTab
