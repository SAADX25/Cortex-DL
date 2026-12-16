// Root application shell; keeps all tab panes mounted to preserve form and scroll state
import React, { useState, useEffect, lazy, Suspense } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import './App.css'
import ConfirmModal from './components/ConfirmModal'
import DownloadList from './components/DownloadList'
import Sidebar from './components/Sidebar'
import AddDownloadTab from './components/AddDownloadTab'
import { formatMessage, translations } from './translations'
import { useUIStore } from './stores/useUIStore'
import { useSettingsStore } from './stores/useSettingsStore'
import { useCommentsStore, initCommentsStore } from './stores/useCommentsStore'
import { useSettingsInit } from './hooks/useSettingsInit'
import { useDownloadInit } from './hooks/useDownloadInit'

const MediaLibrary = lazy(() => import('./components/MediaLibrary'))
const SettingsTab = lazy(() => import('./components/SettingsTab'))
const SubtitleStudio = lazy(() => import('./components/Subtitles/SubtitleStudio'))
const MediaPlayerModal = lazy(() => import('./components/MediaPlayer/MediaPlayerModal'))
const UpdateModal = lazy(() => import('./components/UpdateModal'))
const SetupOverlay = lazy(() => import('./components/SetupOverlay'))

const tabPaneStyle = (isActive: boolean): React.CSSProperties => ({
  width: '100%',
  minHeight: '100%',
  display: isActive ? 'flex' : 'none',
  flexDirection: 'column',
  opacity: isActive ? 1 : 0,
  transition: 'opacity 0.18s ease',
})

function App() {
  useEffect(() => {
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => window.cortexDl.reportFirstUiRender())
    })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
    }
  }, [])
  useSettingsInit()
  useDownloadInit()
  useEffect(() => {
    const dispose = initCommentsStore()
    return () => dispose()
  }, [])

  const lang = useSettingsStore(s => s.lang)
  const t = translations[lang]
  const refreshHealth = useSettingsStore(s => s.refreshHealth)
  const setEngineVersion = useSettingsStore(s => s.setEngineVersion)
  const updateModalOpen = useSettingsStore(s => s.updateModalOpen)

  const activeTab = useUIStore(s => s.activeTab)
  const visitedTabs = useUIStore(s => s.visitedTabs)
  const toastMsg = useUIStore(s => s.toastMsg)
  const modalConfig = useUIStore(s => s.modalConfig)
  const closeModal = useUIStore(s => s.closeModal)
  const mediaPlayerFile = useUIStore(s => s.mediaPlayerFile)
  const setMediaPlayerFile = useUIStore(s => s.setMediaPlayerFile)

  useEffect(
    () => window.cortexDl.onCloseMediaPlayer(() => setMediaPlayerFile(null)),
    [setMediaPlayerFile],
  )

  const isCommentsDownloading = useCommentsStore(s => s.isCommentsDownloading)
  const commentsSuccessPath = useCommentsStore(s => s.commentsSuccessPath)
  const commentsProgress = useCommentsStore(s => s.commentsProgress)
  const setIsCommentsDownloading = useCommentsStore(s => s.setIsCommentsDownloading)
  const setCommentsSuccessPath = useCommentsStore(s => s.setCommentsSuccessPath)

  const [setupState, setSetupState] = useState<{
    status: string
    progress: number
    message: string
  } | null>(null)

  useEffect(() => {
    if (window.cortexDl && window.cortexDl.onSetupProgress) {
      let disposed = false
      let receivedProgress = false
      const syncSetupMetadata = (status: string) => {
        if (status === 'ready') {
          void window.cortexDl
            .getEngineVersion()
            .then(setEngineVersion)
            .catch(() => {})
        }
        // Only run the full health probe (DB quick_check, disk probe, network check) once Settings has been opened.
        if (
          ['ready', 'degraded', 'repair-required'].includes(status) &&
          useUIStore.getState().visitedTabs.has('settings')
        ) {
          void refreshHealth()
        }
      }

      const unsubscribe = window.cortexDl.onSetupProgress(state => {
        receivedProgress = true
        setSetupState(state)
        syncSetupMetadata(state.status)
      })

      void window.cortexDl
        .getSetupState()
        .then(state => {
          if (!disposed && !receivedProgress) {
            setSetupState(state)
            syncSetupMetadata(state.status)
          }
        })
        .catch(error => console.error('[Setup] State request failed:', error))
      return () => {
        disposed = true
        unsubscribe()
      }
    }
  }, [refreshHealth, setEngineVersion])

  return (
    <div
      className={`app-container${window.cortexDl.customTitleBar ? ' has-titlebar' : ''}`}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
    >
      {window.cortexDl.customTitleBar && (
        <div className="app-titlebar" aria-hidden="true">
          <div className="app-titlebar-drag" />
        </div>
      )}
      {setupState &&
        ['repairing', 'repair-required', 'degraded', 'fatal'].includes(setupState.status) && (
          <Suspense fallback={null}>
            <SetupOverlay setupState={setupState} />
          </Suspense>
        )}
      <Sidebar />

      <main className="main-content">
        <AnimatePresence>
          {toastMsg && (
            <motion.div
              className="toast-notification"
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, x: 40, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.95 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              {toastMsg}
            </motion.div>
          )}
        </AnimatePresence>

        <div style={tabPaneStyle(activeTab === 'add')}>
          <AddDownloadTab />
        </div>

        <div style={tabPaneStyle(activeTab === 'downloads')}>
          {visitedTabs.has('downloads') && <DownloadList />}
        </div>

        <div style={tabPaneStyle(activeTab === 'library')}>
          {visitedTabs.has('library') && (
            <Suspense
              fallback={
                <div className="tab-content" role="status">
                  {t.app.loadingLibrary}
                </div>
              }
            >
              <MediaLibrary />
            </Suspense>
          )}
        </div>

        <div style={tabPaneStyle(activeTab === 'settings')}>
          {visitedTabs.has('settings') && (
            <Suspense fallback={<div className="tab-content" role="status" />}>
              <SettingsTab />
            </Suspense>
          )}
        </div>
        <div style={tabPaneStyle(activeTab === 'subtitles')}>
          {visitedTabs.has('subtitles') && (
            <Suspense fallback={<div className="tab-content" role="status" />}>
              <SubtitleStudio />
            </Suspense>
          )}
        </div>
      </main>

      {updateModalOpen && (
        <Suspense fallback={null}>
          <UpdateModal />
        </Suspense>
      )}

      <ConfirmModal
        isOpen={modalConfig.isOpen}
        title={modalConfig.title}
        message={modalConfig.message}
        confirmText={modalConfig.confirmText}
        cancelText={modalConfig.cancelText}
        type={modalConfig.type}
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        onConfirm={modalConfig.onConfirm}
        onCancel={() => {
          closeModal()
          modalConfig.onCancel?.()
        }}
        onDismiss={() => {
          closeModal()
          modalConfig.onDismiss?.()
        }}
      />

      {mediaPlayerFile && (
        <Suspense fallback={null}>
          <MediaPlayerModal
            key={mediaPlayerFile.filePath}
            isOpen
            filePath={mediaPlayerFile.filePath}
            title={mediaPlayerFile.title}
            subtitlePreview={mediaPlayerFile.subtitlePreview}
            dir={lang === 'ar' ? 'rtl' : 'ltr'}
            onClose={() => setMediaPlayerFile(null)}
          />
        </Suspense>
      )}

      <AnimatePresence>
        {isCommentsDownloading && (
          <motion.div
            className="modal-overlay"
            style={{ zIndex: 9999 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.div
              className="modal-container"
              style={{ width: '400px', padding: '32px', textAlign: 'center' }}
              initial={{ opacity: 0, scale: 0.92, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 16 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              {!commentsSuccessPath ? (
                <>
                  <div
                    className="spinner-sm"
                    style={{
                      margin: '0 auto 16px auto',
                      borderTopColor: '#3b82f6',
                      width: '36px',
                      height: '36px',
                      borderWidth: '3px',
                    }}
                  ></div>
                  <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.25rem', fontWeight: 600 }}>
                    {t.app.downloadingComments}
                  </h3>
                  <p
                    style={{
                      marginTop: '12px',
                      color: '#94a3b8',
                      fontSize: '0.95rem',
                      marginBottom: 0,
                      animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
                    }}
                  >
                    {commentsProgress
                      ? formatMessage(t.app.extractingComments, {
                          current: commentsProgress.current,
                          total: commentsProgress.total,
                        })
                      : t.app.connecting}
                  </p>
                </>
              ) : (
                <>
                  <div
                    style={{
                      margin: '0 auto 16px auto',
                      width: '48px',
                      height: '48px',
                      backgroundColor: 'rgba(34, 197, 94, 0.1)',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#22c55e',
                    }}
                  >
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                  </div>
                  <h3
                    style={{
                      margin: 0,
                      color: '#f8fafc',
                      fontSize: '1.25rem',
                      fontWeight: 600,
                      marginBottom: '24px',
                    }}
                  >
                    {t.app.commentsDownloaded}
                  </h3>
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        if (commentsSuccessPath) {
                          window.cortexDl.openFile(commentsSuccessPath)
                        }
                        setIsCommentsDownloading(false)
                        setCommentsSuccessPath(null)
                      }}
                      style={{ padding: '8px 16px', fontSize: '0.9rem' }}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{
                          marginRight: lang === 'ar' ? '0' : '6px',
                          marginLeft: lang === 'ar' ? '6px' : '0',
                        }}
                      >
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                        <polyline points="14 2 14 8 20 8"></polyline>
                        <line x1="16" y1="13" x2="8" y2="13"></line>
                        <line x1="16" y1="17" x2="8" y2="17"></line>
                        <polyline points="10 9 9 9 8 9"></polyline>
                      </svg>
                      {t.app.openFile}
                    </button>
                    <button
                      className="btn"
                      onClick={() => {
                        setIsCommentsDownloading(false)
                        setCommentsSuccessPath(null)
                      }}
                      style={{
                        padding: '8px 16px',
                        fontSize: '0.9rem',
                        backgroundColor: '#334155',
                        color: '#f8fafc',
                        border: '1px solid #475569',
                      }}
                    >
                      {t.app.close}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default App
