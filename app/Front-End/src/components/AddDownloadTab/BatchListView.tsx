// Animated obsidian Batch Queue Studio with smooth row enter/exit transitions, capacity bar, and integrated start CTA.
import React from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  DownloadCloud,
  Film,
  Layers,
  Loader2,
  Music2,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import CustomDropdown from '../CustomDropdown'
import { VIDEO_FORMATS, AUDIO_FORMATS } from '../../constants/formats'
import { formatMessage, translations, type Language } from '../../translations'
import type { BatchItem } from '../AddDownloadTab'

interface BatchListViewProps {
  batchItems: BatchItem[]
  setBatchItems: React.Dispatch<React.SetStateAction<BatchItem[]>>
  SmartImage: React.FC<any>
  maxBatchItems: number
  lang: Language
  onStartBatchDownload: () => void
}

const BatchListView: React.FC<BatchListViewProps> = ({
  batchItems,
  setBatchItems,
  SmartImage,
  maxBatchItems,
  lang,
  onStartBatchDownload,
}) => {
  const t = translations[lang]
  const isBatchProcessing = batchItems.some(b => b.status === 'processing')
  const errorCount = batchItems.filter(b => b.status === 'error').length
  const fillPercent = Math.min(100, Math.round((batchItems.length / maxBatchItems) * 100))

  return (
    <AnimatePresence>
      {batchItems.length > 0 && (
        <motion.section
          key="batch-studio"
          className="batch-studio-card"
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.985 }}
          transition={{ type: 'spring', stiffness: 340, damping: 28 }}
        >
          <header className="batch-header">
            <div className="batch-header-left">
              <span className="batch-header-badge" aria-hidden="true">
                <Layers size={15} />
              </span>
              <span className="batch-header-title">{t.batch_queue_title}</span>
              <motion.span
                key={batchItems.length}
                className="batch-count-pill"
                dir="ltr"
                initial={{ scale: 0.8, opacity: 0.5 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 480, damping: 22 }}
              >
                {batchItems.length} / {maxBatchItems}
              </motion.span>
            </div>

            <div className="batch-header-right">
              <div className="batch-capacity-track" aria-hidden="true">
                <motion.div
                  className="batch-capacity-fill"
                  initial={false}
                  animate={{ width: `${fillPercent}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                />
              </div>
              <button
                type="button"
                className="batch-clear-btn"
                disabled={isBatchProcessing}
                onClick={() => setBatchItems([])}
              >
                <Trash2 size={13} />
                <span>{t.batch_clear_all}</span>
              </button>
            </div>
          </header>

          <div className="batch-list">
            <AnimatePresence initial={false} mode="popLayout">
              {batchItems.map((item, idx) => {
                const isItemError = item.status === 'error'
                const isItemProcessing = item.status === 'processing'
                const isItemLocked = isItemProcessing || item.status === 'success'
                const isAudio = AUDIO_FORMATS.includes(item.format)

                return (
                  <motion.div
                    key={item.id}
                    layout="position"
                    className={`batch-row${isItemError ? ' is-error' : ''}${isItemProcessing ? ' is-processing' : ''}${isAudio ? ' is-audio' : ' is-video'}`}
                    initial={{ opacity: 0, y: -10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, x: lang === 'ar' ? -24 : 24, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                  >
                    <div className="batch-row-main">
                      <span className="batch-row-index" dir="ltr">
                        {isItemProcessing ? (
                          <Loader2 size={13} className="spin" />
                        ) : isItemError ? (
                          <AlertCircle size={13} />
                        ) : (
                          String(idx + 1).padStart(2, '0')
                        )}
                      </span>

                      <div className="batch-row-thumb">
                        {isItemProcessing || item.loading ? (
                          <Loader2 size={16} className="spin batch-thumb-icon" />
                        ) : item.thumbnail ? (
                          <SmartImage src={item.thumbnail} alt="" className="batch-thumb-img" />
                        ) : isItemError ? (
                          <AlertCircle size={16} className="batch-thumb-icon is-err" />
                        ) : isAudio ? (
                          <Music2 size={16} className="batch-thumb-icon is-audio" />
                        ) : (
                          <Film size={16} className="batch-thumb-icon is-video" />
                        )}
                      </div>

                      <div className="batch-row-copy">
                        <div className="batch-row-title" dir="auto" title={item.title || item.url}>
                          {item.title || (item.loading ? t.analyzing : item.url)}
                        </div>
                        {item.quality && (
                          <div className="batch-row-sub">
                            <span className="batch-quality-tag" dir="ltr">
                              {item.quality}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="batch-row-controls">
                        {isItemProcessing ? (
                          <span className="batch-processing-pill">
                            <Loader2 size={12} className="spin" />
                            {t.batch_adding}
                          </span>
                        ) : (
                          <div className={`batch-format-wrap${isItemLocked ? ' is-locked' : ''}`}>
                            <CustomDropdown
                              value={item.format}
                              onChange={v =>
                                setBatchItems(prev =>
                                  prev.map(b =>
                                    b.id === item.id ? { ...b, format: v as any } : b,
                                  ),
                                )
                              }
                              groups={[
                                { label: 'Video', options: VIDEO_FORMATS },
                                { label: 'Audio', options: AUDIO_FORMATS },
                              ]}
                            />
                          </div>
                        )}
                        <button
                          type="button"
                          className="batch-remove-btn"
                          onClick={() => setBatchItems(prev => prev.filter(b => b.id !== item.id))}
                          disabled={isItemProcessing}
                          aria-label={t.app.close}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>

                    {isItemError && item.errorMessage && (
                      <div className="batch-row-error">
                        <AlertCircle size={13} />
                        <span>{item.errorMessage}</span>
                      </div>
                    )}
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>

          <footer className="batch-footer">
            <motion.button
              type="button"
              className="download-main-btn-large batch-start-btn"
              onClick={onStartBatchDownload}
              disabled={batchItems.length === 0 || isBatchProcessing}
              whileHover={isBatchProcessing ? undefined : { y: -2, scale: 1.006 }}
              whileTap={isBatchProcessing ? undefined : { scale: 0.985, y: 0 }}
              transition={{ type: 'spring', stiffness: 440, damping: 24 }}
            >
              <span className="action-btn-icon" aria-hidden="true">
                {isBatchProcessing ? (
                  <Loader2 size={17} className="spin" />
                ) : errorCount > 0 ? (
                  <RotateCcw size={17} />
                ) : (
                  <DownloadCloud size={18} />
                )}
              </span>
              <span>
                {isBatchProcessing
                  ? t.processing_batch
                  : errorCount > 0
                    ? formatMessage(t.retry_failed_batch, {
                        failed: errorCount,
                        count: batchItems.length,
                        max: maxBatchItems,
                      })
                    : formatMessage(t.start_batch_download, {
                        count: batchItems.length,
                        max: maxBatchItems,
                      })}
              </span>
            </motion.button>
          </footer>
        </motion.section>
      )}
    </AnimatePresence>
  )
}

export default BatchListView
