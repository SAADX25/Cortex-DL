// Persisted user preferences, engine health/update state, and app-level settings actions.
import { create } from 'zustand'
import { formatMessage, translations, type Language } from '../translations'
import { useUIStore } from './useUIStore'
import { initialAppUpdateState, type AppUpdateState } from '../../../Shared/appUpdate'
import type { CookieVaultPlatformId, CookieVaultSummary } from '../../../Shared/cookieVault'

const EMPTY_COOKIE_VAULT: CookieVaultSummary = {
  hasCookies: false,
  cookieCount: 0,
  updatedAtMs: null,
  platforms: [],
  encryptionAvailable: true,
}

const currentAppVersion = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'

let pendingHealthRefresh: Promise<void> | null = null

function storageGet(key: string): string | null {
  return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null
}

function storageSet(key: string, value: string): void {
  if (typeof localStorage !== 'undefined') localStorage.setItem(key, value)
}

function readInitialLanguage(): Language {
  const saved = storageGet('language')
  return saved === 'ar' ? 'ar' : 'en'
}

function readInitialConcurrency(): number {
  const saved = parseInt(storageGet('cortex-concurrent') || '', 10)
  return [3, 5, 10].includes(saved) ? saved : 3
}

interface SettingsStoreState {
  lang: Language
  setLang: (lang: Language) => void

  concurrentDownloads: number
  setConcurrentDownloads: (v: number, persist?: boolean) => void

  cookieVault: CookieVaultSummary
  cookieImporting: boolean
  cookieError: string | null
  clearCookieError: () => void
  applyCookieVaultSummary: (summary: CookieVaultSummary) => void
  refreshCookieVault: () => Promise<void>
  importCookiesFile: (onImported?: () => void) => Promise<boolean>
  removeCookiePlatform: (platformId: CookieVaultPlatformId) => Promise<void>
  clearCookieVault: () => void

  useInAppPlayer: boolean
  setUseInAppPlayer: (v: boolean) => void

  refreshWindowsPlayerArtwork: boolean
  setRefreshWindowsPlayerArtwork: (v: boolean) => void

  totalDownloadedBytes: number
  setTotalDownloadedBytes: (updater: number | ((prev: number) => number)) => void

  updateState: AppUpdateState
  updateModalOpen: boolean
  updateDismissedVersion: string | null
  applyUpdateState: (next: AppUpdateState) => void
  openUpdateModal: () => void
  closeUpdateModal: () => void

  engineVersion: string
  setEngineVersion: (v: string) => void

  engineUpdateStatus: { updating: boolean; message?: string; success?: boolean } | null
  setEngineUpdateStatus: (
    v: { updating: boolean; message?: string; success?: boolean } | null,
  ) => void

  healthCheck: AppHealthCheck | null
  setHealthCheck: (v: AppHealthCheck | null) => void

  healthChecking: boolean
  setHealthChecking: (v: boolean) => void

  refreshHealth: () => Promise<void>
  onCheckForUpdates: () => Promise<void>
  onDownloadUpdate: () => Promise<void>
  onCancelUpdateDownload: () => Promise<void>
  onUpdateEngine: () => Promise<void>
  onResetStats: () => void
  onRestartAndInstall: () => Promise<void>
  onUninstall: () => void
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  lang: readInitialLanguage(),
  setLang: lang => set({ lang: lang === 'ar' ? 'ar' : 'en' }),

  concurrentDownloads: readInitialConcurrency(),
  setConcurrentDownloads: (v, persist = true) => {
    const normalized = [3, 5, 10].includes(v) ? v : 3
    if (persist) {
      storageSet('cortex-concurrent', String(normalized))
      window.cortexDl?.setConcurrency?.(normalized).catch(() => {})
    }
    set({ concurrentDownloads: normalized })
  },

  cookieVault: EMPTY_COOKIE_VAULT,
  cookieImporting: false,
  cookieError: null,
  clearCookieError: () => set({ cookieError: null }),
  applyCookieVaultSummary: summary => {
    if (!summary) return
    set({ cookieVault: summary })
  },
  refreshCookieVault: async () => {
    try {
      const summary = await window.cortexDl.getCookieVaultSummary?.()
      if (summary) set({ cookieVault: summary })
    } catch (err) {
      console.error('Failed to load cookie vault summary:', err)
    }
  },
  importCookiesFile: async onImported => {
    if (get().cookieImporting) return false
    const t = translations[get().lang]
    set({ cookieImporting: true, cookieError: null })
    try {
      const result = await window.cortexDl.importCookiesFile()
      if (result?.summary) set({ cookieVault: result.summary })
      if (result?.canceled) return false
      if (!result?.success) {
        const message =
          (result?.errorCode && t.cookies.errors[result.errorCode]) ||
          t.cookies.errors.COOKIE_VAULT_READ_ERROR
        set({ cookieError: message })
        useUIStore.getState().showToast(`⚠️ ${message}`)
        return false
      }
      const count = result.importedCount ?? result.summary.cookieCount
      useUIStore
        .getState()
        .showToast(
          `✅ ${formatMessage(onImported ? t.cookies.importedReanalyzeToast : t.cookies.importedToast, { count })}`,
        )
      onImported?.()
      return true
    } catch (err) {
      console.error('Failed to import cookies file:', err)
      const message = t.cookies.errors.COOKIE_VAULT_READ_ERROR
      set({ cookieError: message })
      useUIStore.getState().showToast(`⚠️ ${message}`)
      return false
    } finally {
      set({ cookieImporting: false })
    }
  },
  removeCookiePlatform: async platformId => {
    const t = translations[get().lang]
    set({ cookieError: null })
    try {
      const summary = await window.cortexDl.removeCookieVaultPlatform(platformId)
      if (summary) set({ cookieVault: summary })
      useUIStore
        .getState()
        .showToast(
          `🗑️ ${formatMessage(t.cookies.removedPlatformToast, { platform: t.cookies.platforms[platformId] })}`,
        )
    } catch (err) {
      console.error('Failed to remove platform cookies:', err)
    }
  },
  clearCookieVault: () => {
    const t = translations[get().lang]
    useUIStore.getState().setModalConfig({
      isOpen: true,
      title: t.cookies.clearConfirmTitle,
      message: t.cookies.clearConfirmDesc,
      confirmText: t.modal_confirm,
      cancelText: t.modal_cancel,
      type: 'danger',
      onConfirm: async () => {
        try {
          const summary = await window.cortexDl.clearCookieVault()
          set({ cookieVault: summary ?? EMPTY_COOKIE_VAULT, cookieError: null })
          useUIStore.getState().showToast(`🧹 ${t.cookies.clearedToast}`)
        } catch (err) {
          console.error('Failed to clear cookie vault:', err)
        } finally {
          useUIStore.getState().closeModal()
        }
      },
    })
  },

  // Default player and Windows artwork refresh options to enabled unless explicitly turned off.
  useInAppPlayer: storageGet('cortex-inapp-player') !== 'false',
  setUseInAppPlayer: v => {
    storageSet('cortex-inapp-player', String(v))
    set({ useInAppPlayer: v })
  },

  refreshWindowsPlayerArtwork: storageGet('cortex-refresh-windows-artwork') !== 'false',
  setRefreshWindowsPlayerArtwork: v => {
    storageSet('cortex-refresh-windows-artwork', String(v))
    set({ refreshWindowsPlayerArtwork: v })
  },

  totalDownloadedBytes: parseInt(storageGet('cortex-total-bytes') || '0', 10),
  setTotalDownloadedBytes: updater =>
    set(state => ({
      totalDownloadedBytes:
        typeof updater === 'function' ? updater(state.totalDownloadedBytes) : updater,
    })),

  updateState: initialAppUpdateState(currentAppVersion),
  updateModalOpen: false,
  updateDismissedVersion: null,
  applyUpdateState: next =>
    set(state => {
      const prev = state.updateState
      let updateModalOpen = state.updateModalOpen
      let updateDismissedVersion = state.updateDismissedVersion

      if (next.phase === 'available') {
        const isFreshVersion =
          !!next.latestVersion && next.latestVersion !== state.updateDismissedVersion
        const justFinishedManualCheck = next.manualCheck && prev.phase === 'checking'
        if (isFreshVersion || justFinishedManualCheck) {
          updateModalOpen = true
          if (justFinishedManualCheck) updateDismissedVersion = null
        }
      } else if (next.phase === 'downloaded') {
        if (prev.phase !== 'downloaded') {
          updateModalOpen = true
        }
      } else if (next.phase === 'up-to-date' || next.phase === 'idle') {
        updateModalOpen = false
      }

      return { updateState: next, updateModalOpen, updateDismissedVersion }
    }),
  openUpdateModal: () => set({ updateModalOpen: true }),
  closeUpdateModal: () =>
    set(state => ({
      updateModalOpen: false,
      updateDismissedVersion:
        state.updateState.phase === 'available' && state.updateState.latestVersion
          ? state.updateState.latestVersion
          : state.updateDismissedVersion,
    })),

  engineVersion: '...',
  setEngineVersion: v => set({ engineVersion: v }),

  engineUpdateStatus: null,
  setEngineUpdateStatus: v => set({ engineUpdateStatus: v }),

  healthCheck: null,
  setHealthCheck: v => set({ healthCheck: v }),

  healthChecking: false,
  setHealthChecking: v => set({ healthChecking: v }),

  refreshHealth: async () => {
    if (pendingHealthRefresh) return pendingHealthRefresh
    set({ healthChecking: true })
    pendingHealthRefresh = (async () => {
      try {
        const health = await window.cortexDl.getHealthCheck()
        const jsRuntime = health.jsRuntime ?? (await window.cortexDl.checkJsRuntime())
        set({ healthCheck: { ...health, jsRuntime }, engineVersion: health.ytDlp.version })
      } catch (err) {
        console.error('Health check failed:', err)
        set({ healthCheck: null })
      } finally {
        pendingHealthRefresh = null
        set({ healthChecking: false })
      }
    })()
    return pendingHealthRefresh
  },

  onCheckForUpdates: async () => {
    const current = get().updateState
    if (current.phase === 'downloading' || current.phase === 'downloaded') {
      set({ updateModalOpen: true })
      return
    }
    set({
      updateState: {
        ...current,
        phase: 'checking',
        errorCode: null,
        errorDetail: null,
        manualCheck: true,
      },
    })
    try {
      const next = await window.cortexDl.checkForUpdates()
      if (next) get().applyUpdateState(next)
    } catch (err) {
      console.error(err)
      set(state => ({
        updateState: {
          ...state.updateState,
          phase: 'error',
          errorCode: 'unknown',
          errorDetail: err instanceof Error ? err.message : null,
          manualCheck: true,
        },
      }))
    }
  },

  onDownloadUpdate: async () => {
    set({ updateModalOpen: true })
    try {
      const next = await window.cortexDl.downloadUpdate()
      if (next) get().applyUpdateState(next)
    } catch (err) {
      console.error(err)
      set(state => ({
        updateState: {
          ...state.updateState,
          phase: 'error',
          errorCode: 'download',
          errorDetail: err instanceof Error ? err.message : null,
        },
      }))
    }
  },

  onCancelUpdateDownload: async () => {
    try {
      const next = await window.cortexDl.cancelUpdateDownload()
      if (next) get().applyUpdateState(next)
    } catch (err) {
      console.error(err)
    }
  },

  onUpdateEngine: async () => {
    const t = translations[get().lang]
    set({ engineUpdateStatus: { updating: true, message: t.updating_engine } })
    try {
      const result = await window.cortexDl.updateEngine()
      if (result.success) {
        set({ engineUpdateStatus: { updating: false, success: true, message: result.message } })
        if (result.version) set({ engineVersion: result.version })
        else set({ engineVersion: await window.cortexDl.getEngineVersion() })
        await get().refreshHealth()
        setTimeout(() => set({ engineUpdateStatus: null }), 5000)
      } else {
        set({ engineUpdateStatus: { updating: false, success: false, message: result.message } })
        setTimeout(() => set({ engineUpdateStatus: null }), 5000)
      }
    } catch (err) {
      console.error('Engine update error:', err)
      set({
        engineUpdateStatus: { updating: false, success: false, message: t.engine_update_failed },
      })
      setTimeout(() => set({ engineUpdateStatus: null }), 5000)
    }
  },

  onResetStats: () => {
    const t = translations[get().lang]
    useUIStore.getState().setModalConfig({
      isOpen: true,
      title: t.reset_stats,
      message: t.confirm_reset_stats,
      confirmText: t.modal_confirm,
      cancelText: t.modal_cancel,
      type: 'warning',
      onConfirm: () => {
        set({ totalDownloadedBytes: 0 })
        localStorage.setItem('cortex-total-bytes', '0')
        useUIStore.getState().closeModal()
      },
    })
  },

  onRestartAndInstall: async () => {
    try {
      await window.cortexDl.restartApp()
    } catch (err) {
      console.error(err)
    }
  },

  onUninstall: () => {
    const t = translations[get().lang]
    useUIStore.getState().setModalConfig({
      isOpen: true,
      title: t.settings_modal_title,
      message: t.settings_modal_desc,
      confirmText: t.settings_confirm_uninstall,
      cancelText: t.settings_cancel,
      type: 'danger',
      onConfirm: async () => {
        try {
          await window.cortexDl.uninstallApp()
        } catch {
          // Fall back to Windows Apps & Features if the built-in uninstaller cannot be launched.
          await window.cortexDl.openExternal('ms-settings:appsfeatures')
        }
        useUIStore.getState().closeModal()
      },
    })
  },
}))

export const useLang = () => useSettingsStore(s => s.lang)
