// Application settings, engine readiness checks, updates, and uninstall controls
import React, { useEffect } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  ChevronDown,
  FileDown,
  FolderOpen,
  HardDriveDownload,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react'
import { formatMessage, languageNames, translations, type Language } from '../translations'
import { formatBytes } from '../hooks/useDownloadCardVM'
import { useLang, useSettingsStore } from '../stores/useSettingsStore'
import { CookiesVaultCard } from './CookiesVaultCard'

declare const __APP_VERSION__: string

const SettingsTab: React.FC = () => {
  const lang = useLang()
  const t = translations[lang]

  const setLang = useSettingsStore(s => s.setLang)
  const totalDownloadedBytes = useSettingsStore(s => s.totalDownloadedBytes)
  const onResetStats = useSettingsStore(s => s.onResetStats)
  const useInAppPlayer = useSettingsStore(s => s.useInAppPlayer)
  const setUseInAppPlayer = useSettingsStore(s => s.setUseInAppPlayer)
  const refreshWindowsArtwork = useSettingsStore(s => s.refreshWindowsPlayerArtwork)
  const setRefreshWindowsArtwork = useSettingsStore(s => s.setRefreshWindowsPlayerArtwork)
  const healthCheck = useSettingsStore(s => s.healthCheck)
  const healthChecking = useSettingsStore(s => s.healthChecking)
  const refreshHealth = useSettingsStore(s => s.refreshHealth)
  const concurrentDownloads = useSettingsStore(s => s.concurrentDownloads)
  const setConcurrentDownloads = useSettingsStore(s => s.setConcurrentDownloads)
  const updateState = useSettingsStore(s => s.updateState)
  const onCheckForUpdates = useSettingsStore(s => s.onCheckForUpdates)
  const onRestartAndInstall = useSettingsStore(s => s.onRestartAndInstall)
  const openUpdateModal = useSettingsStore(s => s.openUpdateModal)
  const u = t.updater
  const updatePercent = Math.min(100, Math.max(0, Math.round(updateState.progress?.percent ?? 0)))
  const engineUpdateStatus = useSettingsStore(s => s.engineUpdateStatus)
  const engineVersion = useSettingsStore(s => s.engineVersion)
  const onUpdateEngine = useSettingsStore(s => s.onUpdateEngine)
  const onUninstall = useSettingsStore(s => s.onUninstall)

  useEffect(() => {
    if (!useSettingsStore.getState().healthCheck) {
      void refreshHealth()
    }
  }, [refreshHealth])

  const healthRows = healthCheck
    ? [
        {
          label: t.health_ytdlp,
          ok: healthCheck.ytDlp.available,
          detail: healthCheck.ytDlp.available ? healthCheck.ytDlp.version : t.health_missing,
        },
        {
          label: t.health_ffmpeg,
          ok: healthCheck.ffmpeg.available,
          detail: healthCheck.ffmpeg.available
            ? healthCheck.ffmpeg.version || t.health_available
            : t.health_missing,
        },
        {
          label: t.health_js_runtime,
          ok: healthCheck.jsRuntime.available,
          detail: healthCheck.jsRuntime.available
            ? formatMessage(t.health_js_supported, { name: healthCheck.jsRuntime.name })
            : t.health_js_unsupported,
        },
        {
          label: t.health_download_directory,
          ok: healthCheck.downloadDirectory.writable,
          detail: healthCheck.downloadDirectory.writable
            ? t.health_writable
            : t.health_not_writable,
          title: healthCheck.downloadDirectory.path,
        },
      ]
    : []

  return (
    <div className="tab-content fade-in settings-page">
      <header className="settings-top-bar">
        <h1 className="settings-title">{t.settings_title}</h1>

        <div className="settings-stat-pill">
          <span className="settings-stat-icon" aria-hidden="true">
            <HardDriveDownload size={17} />
          </span>
          <div className="settings-stat-copy">
            <span className="settings-stat-value gradient-text-large" dir="ltr">
              {formatBytes(totalDownloadedBytes)}
            </span>
            <span className="settings-stat-label">{t.total_downloaded}</span>
          </div>
          <button
            type="button"
            className="reset-icon-btn"
            onClick={onResetStats}
            title={t.reset_stats}
            aria-label={t.reset_stats}
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </header>

      <section className="settings-stack">
        <div className="settings-section">
          <div className="settings-card-head">
            <span className="settings-head-badge is-sapphire" aria-hidden="true">
              <SlidersHorizontal size={15} />
            </span>
            <h3 className="section-header">{t.settings_general}</h3>
          </div>

          <div className="settings-rows">
            <div className="minimal-row">
              <div className="row-info">
                <span className="row-title">{t.language_label}</span>
              </div>
              <div className="row-control">
                <div className="custom-select-wrapper">
                  <select
                    className="custom-select"
                    value={lang}
                    onChange={e => setLang(e.target.value as Language)}
                  >
                    <option value="en">{languageNames.en}</option>
                    <option value="ar">{languageNames.ar}</option>
                  </select>
                  <span className="custom-select-icon" aria-hidden="true">
                    <ChevronDown size={15} />
                  </span>
                </div>
              </div>
            </div>

            <div className="minimal-row">
              <div className="row-info">
                <span className="row-title">{t.use_inapp_player}</span>
                <span className="row-subtitle">{t.use_inapp_player_desc}</span>
              </div>
              <div className="row-control">
                <div
                  role="switch"
                  tabIndex={0}
                  aria-label={t.use_inapp_player}
                  aria-checked={useInAppPlayer}
                  className={`toggle-switch ${useInAppPlayer ? 'active' : ''}`}
                  onClick={() => setUseInAppPlayer(!useInAppPlayer)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      setUseInAppPlayer(!useInAppPlayer)
                    }
                  }}
                >
                  <div className="toggle-switch-thumb" />
                </div>
              </div>
            </div>

            <div className="minimal-row">
              <div className="row-info">
                <span className="row-title">{t.refresh_windows_artwork}</span>
                <span className="row-subtitle">{t.refresh_windows_artwork_desc}</span>
              </div>
              <div className="row-control">
                <button
                  type="button"
                  role="switch"
                  aria-label={t.refresh_windows_artwork}
                  aria-checked={refreshWindowsArtwork}
                  className={`toggle-switch ${refreshWindowsArtwork ? 'active' : ''}`}
                  onClick={() => setRefreshWindowsArtwork(!refreshWindowsArtwork)}
                >
                  <span className="toggle-switch-thumb" />
                </button>
              </div>
            </div>

            <div className="minimal-row">
              <div className="row-info">
                <span className="row-title">{t.concurrent_title}</span>
                <span className="row-subtitle">{t.concurrent_desc}</span>
              </div>
              <div className="row-control">
                <div className="custom-select-wrapper">
                  <select
                    className="custom-select"
                    value={concurrentDownloads}
                    onChange={e => setConcurrentDownloads(Number(e.target.value))}
                  >
                    <option value={3}>3</option>
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                  </select>
                  <span className="custom-select-icon" aria-hidden="true">
                    <ChevronDown size={15} />
                  </span>
                </div>
              </div>
            </div>

            <div className="minimal-row">
              <div className="row-info">
                <span className="row-title">{t.check_for_updates}</span>
                <span className="row-subtitle">
                  {updateState.phase === 'checking' && t.checking_updates}
                  {updateState.phase === 'available' && (
                    <span className="settings-tone-info">
                      {formatMessage(u.availableInline, {
                        version: updateState.latestVersion || '',
                      })}
                    </span>
                  )}
                  {updateState.phase === 'downloading' && (
                    <span className="settings-tone-sky">
                      {formatMessage(u.downloadingInline, {
                        version: updateState.latestVersion || '',
                        percent: updatePercent,
                      })}
                    </span>
                  )}
                  {updateState.phase === 'downloaded' && (
                    <span className="settings-tone-ok">
                      {formatMessage(u.downloadedInline, {
                        version: updateState.latestVersion || '',
                      })}
                    </span>
                  )}
                  {updateState.phase === 'up-to-date' && (
                    <span className="settings-tone-ok">
                      {formatMessage(u.upToDate, {
                        version: updateState.currentVersion || __APP_VERSION__,
                      })}
                    </span>
                  )}
                  {updateState.phase === 'error' && (
                    <span className="settings-tone-err">
                      {u.errors[updateState.errorCode ?? 'unknown'] ?? t.update_error}
                    </span>
                  )}
                  {updateState.phase === 'idle' &&
                    `${t.settings_current_version}v${__APP_VERSION__}`}
                </span>
                {updateState.phase === 'downloading' && (
                  <div className="settings-update-bar" aria-hidden="true">
                    <div
                      className="settings-update-bar-fill"
                      style={{ width: `${updatePercent}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="row-control">
                {updateState.phase === 'downloaded' ? (
                  <button
                    type="button"
                    className="btn-ghost-success settings-action-btn"
                    onClick={onRestartAndInstall}
                  >
                    <RotateCcw size={15} />
                    <span>{u.restartAndInstall}</span>
                  </button>
                ) : updateState.phase === 'available' ? (
                  <button
                    type="button"
                    className="btn-ghost-primary settings-action-btn"
                    onClick={openUpdateModal}
                  >
                    <Sparkles size={15} />
                    <span>{u.viewUpdate}</span>
                  </button>
                ) : updateState.phase === 'downloading' ? (
                  <button
                    type="button"
                    className="btn-ghost-primary settings-action-btn"
                    onClick={openUpdateModal}
                  >
                    <ArrowDownToLine size={15} />
                    <span>{formatMessage(u.viewProgress, { percent: updatePercent })}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost-primary settings-action-btn"
                    onClick={onCheckForUpdates}
                    disabled={updateState.phase === 'checking'}
                  >
                    <RefreshCw
                      size={15}
                      className={updateState.phase === 'checking' ? 'spin' : ''}
                    />
                    <span>{t.check_for_updates}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="minimal-row">
              <div className="row-info">
                <span className="row-title">{t.health_ytdlp}</span>
                <span className="row-subtitle">
                  {engineUpdateStatus?.updating && engineUpdateStatus.message}
                  {engineUpdateStatus?.success === true && (
                    <span className="settings-tone-ok">{engineUpdateStatus.message}</span>
                  )}
                  {engineUpdateStatus?.success === false && (
                    <span className="settings-tone-err">{engineUpdateStatus.message}</span>
                  )}
                  {!engineUpdateStatus && engineVersion}
                </span>
              </div>
              <div className="row-control">
                <button
                  type="button"
                  className="btn-ghost-primary settings-action-btn"
                  onClick={onUpdateEngine}
                  disabled={engineUpdateStatus?.updating}
                >
                  <RefreshCw size={15} className={engineUpdateStatus?.updating ? 'spin' : ''} />
                  <span>{t.update_engine_btn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-card-head">
            <span className="settings-head-badge is-gold" aria-hidden="true">
              <KeyRound size={15} />
            </span>
            <h3 className="section-header">{t.cookies.sectionTitle}</h3>
          </div>
          <CookiesVaultCard embedded />
        </div>

        <div className="settings-section">
          <div className="settings-card-head-row">
            <div className="settings-card-head-copy">
              <div className="settings-card-head">
                <span className="settings-head-badge is-emerald" aria-hidden="true">
                  <Activity size={15} />
                </span>
                <h3 className="section-header">{t.health_title}</h3>
              </div>
              <p className="settings-card-desc">{t.health_desc}</p>
            </div>
            <button
              type="button"
              className="btn-ghost-primary settings-action-btn"
              onClick={refreshHealth}
              disabled={healthChecking}
            >
              <RefreshCw size={15} className={healthChecking ? 'spin' : ''} />
              <span>{healthChecking ? t.health_checking : t.health_refresh}</span>
            </button>
          </div>

          <div className="settings-health-meta">
            <span
              role="status"
              className={`settings-health-pill ${healthCheck?.healthy ? 'is-ok' : 'is-warn'}`}
            >
              <span className="settings-health-dot" aria-hidden="true" />
              {healthChecking
                ? t.health_checking
                : healthCheck?.healthy
                  ? t.health_ready
                  : t.health_attention}
            </span>
            <span className="settings-meta-chip" dir="ltr">
              v{__APP_VERSION__} · {__BUILD_SHA__.slice(0, 12)}
            </span>
            <span className="settings-meta-chip" dir="ltr">
              ffprobe:{' '}
              {healthCheck?.ffprobe?.version || healthCheck?.ffprobe?.message || t.health_unchecked}
            </span>
            <span className="settings-meta-chip">
              Database: {healthCheck?.database?.healthy ? t.health_healthy : t.health_unchecked}
            </span>
            <span className="settings-meta-chip">
              Media server:{' '}
              {healthCheck?.mediaServer?.healthy ? t.health_healthy : t.health_unchecked}
            </span>
            <span className="settings-meta-chip">
              Update service: {healthCheck?.updateService || t.health_unchecked}
            </span>
          </div>

          {healthRows.length > 0 && (
            <div className="settings-health-grid">
              {healthRows.map(row => (
                <div
                  key={row.label}
                  title={'title' in row ? row.title : undefined}
                  className="settings-health-item"
                >
                  <span className="settings-health-name">{row.label}</span>
                  <span className={`settings-health-val ${row.ok ? 'is-ok' : 'is-err'}`}>
                    {row.detail}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="settings-health-actions">
            <button
              type="button"
              className="settings-gold-btn"
              onClick={() => void window.cortexDl.repairEngines().then(refreshHealth)}
            >
              <Wrench size={14} />
              <span>{t.repair_engines_btn}</span>
            </button>
            <button
              type="button"
              className="btn-ghost-primary settings-action-btn"
              onClick={() => void window.cortexDl.exportDiagnostics()}
            >
              <FileDown size={14} />
              <span>{t.export_diagnostics_btn}</span>
            </button>
            <button
              type="button"
              className="btn-ghost-primary settings-action-btn"
              onClick={() => void window.cortexDl.openLogs()}
            >
              <FolderOpen size={14} />
              <span>{t.open_logs_btn}</span>
            </button>
          </div>
        </div>

        <div className="settings-section danger-zone">
          <div className="settings-card-head">
            <span className="settings-head-badge is-danger" aria-hidden="true">
              <AlertTriangle size={15} />
            </span>
            <h3 className="section-header danger-text">{t.settings_danger_zone}</h3>
          </div>
          <div className="minimal-row danger-row">
            <div className="row-info">
              <span className="row-title">{t.settings_uninstall_title}</span>
              <span className="row-subtitle">{t.settings_uninstall_desc}</span>
            </div>
            <div className="row-control">
              <button type="button" className="btn-danger-outline" onClick={onUninstall}>
                <ShieldAlert size={16} />
                <span>{t.settings_uninstall_btn}</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

export default SettingsTab
