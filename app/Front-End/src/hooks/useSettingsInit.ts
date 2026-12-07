// Hydrates persisted settings/credentials on mount and syncs updates back to Electron IPC and localStorage.
import { useEffect } from 'react'
import { useSettingsStore } from '../stores/useSettingsStore'

export function useSettingsInit(): void {
  const lang = useSettingsStore(s => s.lang)
  const totalDownloadedBytes = useSettingsStore(s => s.totalDownloadedBytes)
  const setConcurrentDownloads = useSettingsStore(s => s.setConcurrentDownloads)
  const applyCookieVaultSummary = useSettingsStore(s => s.applyCookieVaultSummary)
  const setEngineVersion = useSettingsStore(s => s.setEngineVersion)
  const applyUpdateState = useSettingsStore(s => s.applyUpdateState)
  const setTotalDownloadedBytes = useSettingsStore(s => s.setTotalDownloadedBytes)

  useEffect(() => {
    window.cortexDl
      .getConcurrency()
      .then(val => {
        if ([3, 5, 10].includes(val)) {
          localStorage.setItem('cortex-concurrent', String(val))
          setConcurrentDownloads(val, false)
        }
      })
      .catch(() => {})
    localStorage.removeItem('cortex-browser-session-mode')
    localStorage.removeItem('cortex-username')
    localStorage.removeItem('cortex-password')
    localStorage.removeItem('secure_cortex-username')
    localStorage.removeItem('secure_cortex-password')
    window.cortexDl
      .getCookieVaultSummary?.()
      .then(summary => {
        if (summary) applyCookieVaultSummary(summary)
      })
      .catch(() => {})
  }, [setConcurrentDownloads, applyCookieVaultSummary])

  useEffect(() => {
    const loadEngineVersion = async () => {
      try {
        setEngineVersion(await window.cortexDl.getEngineVersion())
      } catch {
        setEngineVersion('Error')
      }
    }
    void loadEngineVersion()
  }, [setEngineVersion])

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.documentElement.lang = lang
    localStorage.setItem('language', lang)
  }, [lang])

  useEffect(() => {
    let disposed = false
    let receivedEvent = false
    const unsubscribe = window.cortexDl.onUpdateStatus(status => {
      receivedEvent = true
      applyUpdateState(status)
    })
    if (window.cortexDl.getUpdateState) {
      void window.cortexDl
        .getUpdateState()
        .then(initial => {
          if (!disposed && !receivedEvent && initial) {
            applyUpdateState(initial)
          }
        })
        .catch(() => {})
    }
    return () => {
      disposed = true
      unsubscribe()
    }
  }, [applyUpdateState])

  useEffect(() => {
    localStorage.setItem('cortex-notifications', 'true')
  }, [])

  // Debounce persistence so frequent download stats ticks don't hammer synchronous localStorage writes.
  useEffect(() => {
    const timer = setTimeout(
      () => localStorage.setItem('cortex-total-bytes', String(totalDownloadedBytes)),
      1000,
    )
    return () => clearTimeout(timer)
  }, [totalDownloadedBytes])

  useEffect(() => {
    const statsDispose = window.cortexDl.onStatsUpdated(({ addedBytes }) => {
      setTotalDownloadedBytes(current => current + addedBytes)
    })
    return () => {
      statsDispose()
    }
  }, [setTotalDownloadedBytes])
}
