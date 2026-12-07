// Reusable calm Cookies Vault panel & full-viewport portal modal for Facebook, Instagram, YouTube, TikTok, and more.
import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ExternalLink, KeyRound, ShieldAlert, Trash2, Upload, X } from 'lucide-react'
import { GET_COOKIES_EXTENSION_URL, type CookieVaultPlatformId } from '../../../Shared/cookieVault'
import { onOpenExternal } from '../actions/downloadActions'
import { useLang, useSettingsStore } from '../stores/useSettingsStore'
import { formatMessage, translations } from '../translations'
import './CookiesVaultCard.css'

const PLATFORM_DOT_COLORS: Record<CookieVaultPlatformId, string> = {
  facebook: '#1877f2',
  instagram: '#e4405f',
  youtube: '#ff0000',
  tiktok: '#25f4ee',
  x: '#e2e8f0',
  threads: '#cbd5e1',
  pinterest: '#e60023',
  reddit: '#ff4500',
  kick: '#53fc18',
  other: '#38bdf8',
}

interface CookiesVaultCardProps {
  onImported?: () => void
  embedded?: boolean
}

export const CookiesVaultCard: React.FC<CookiesVaultCardProps> = ({ onImported, embedded }) => {
  const lang = useLang()
  const t = translations[lang].cookies

  const cookieVault = useSettingsStore(s => s.cookieVault)
  const cookieImporting = useSettingsStore(s => s.cookieImporting)
  const cookieError = useSettingsStore(s => s.cookieError)
  const importCookiesFile = useSettingsStore(s => s.importCookiesFile)
  const removeCookiePlatform = useSettingsStore(s => s.removeCookiePlatform)
  const clearCookieVault = useSettingsStore(s => s.clearCookieVault)

  return (
    <div
      className={`cookies-vault-card${embedded ? ' cookies-vault-card--embedded' : ''}`}
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="cookies-vault-actions">
        <button
          type="button"
          className="cookies-btn-primary"
          disabled={cookieImporting || !cookieVault.encryptionAvailable}
          onClick={() => void importCookiesFile(onImported)}
        >
          <Upload size={15} />
          <span>
            {cookieImporting ? t.importing : cookieVault.hasCookies ? t.addMoreBtn : t.importBtn}
          </span>
        </button>

        <button
          type="button"
          className="cookies-btn-secondary"
          onClick={() => void onOpenExternal(GET_COOKIES_EXTENSION_URL)}
        >
          <ExternalLink size={15} />
          <span>{t.getExtensionBtn}</span>
        </button>

        {cookieVault.hasCookies && (
          <button type="button" className="cookies-btn-danger" onClick={clearCookieVault}>
            <Trash2 size={14} />
            <span>{t.clearAllBtn}</span>
          </button>
        )}
      </div>

      {!cookieVault.encryptionAvailable && (
        <div className="cookies-vault-alert cookies-vault-alert--warn" role="status">
          <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{t.encryptionUnavailable}</span>
        </div>
      )}

      {cookieError && (
        <div className="cookies-vault-alert cookies-vault-alert--error" role="alert">
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{cookieError}</span>
        </div>
      )}

      {cookieVault.hasCookies ? (
        <div className="cookies-vault-platforms-box">
          <div className="cookies-vault-platforms-label">
            {formatMessage(t.activePlatforms, { count: cookieVault.cookieCount })}
          </div>
          <div className="cookies-vault-platform-chips">
            {cookieVault.platforms.map(platform => {
              const label = t.platforms[platform.id] ?? platform.id
              return (
                <div
                  key={platform.id}
                  className="cookies-platform-chip"
                  title={platform.domains.join(', ')}
                >
                  <span
                    className="cookies-platform-dot"
                    style={{ background: PLATFORM_DOT_COLORS[platform.id] }}
                  />
                  <span>{label}</span>
                  <span className="cookies-platform-count">({platform.cookieCount})</span>
                  <button
                    type="button"
                    className="cookies-platform-remove"
                    aria-label={formatMessage(t.removePlatformAria, { platform: label })}
                    title={formatMessage(t.removePlatformAria, { platform: label })}
                    onClick={() => void removeCookiePlatform(platform.id)}
                  >
                    <X size={11} />
                  </button>
                </div>
              )
            })}
          </div>
          <p className="cookies-vault-note">{t.mergeNote}</p>
        </div>
      ) : (
        <ol className="cookies-vault-steps">
          <li>
            <span className="cookies-step-num">1</span>
            <span>{t.step1}</span>
          </li>
          <li>
            <span className="cookies-step-num">2</span>
            <span>{t.step2}</span>
          </li>
          <li>
            <span className="cookies-step-num">3</span>
            <span>{t.step3}</span>
          </li>
        </ol>
      )}
    </div>
  )
}

interface CookiesVaultModalProps {
  isOpen: boolean
  onClose: () => void
  onImported?: () => void
}

export const CookiesVaultModal: React.FC<CookiesVaultModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const lang = useLang()
  const t = translations[lang].cookies
  const clearCookieError = useSettingsStore(s => s.clearCookieError)

  useEffect(() => {
    if (!isOpen) return
    clearCookieError()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose, clearCookieError])

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="cookies-modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={t.modalTitle}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={e => {
            if (e.target === e.currentTarget) onClose()
          }}
        >
          <motion.div
            className="cookies-modal-dialog"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="cookies-modal-top">
              <h2 className="cookies-modal-heading">
                <span className="cookies-modal-icon-badge" aria-hidden="true">
                  <KeyRound size={16} />
                </span>
                <span>{t.modalTitle}</span>
              </h2>
              <button
                type="button"
                className="cookies-modal-close"
                aria-label={t.closeModal}
                onClick={onClose}
              >
                <X size={16} />
              </button>
            </div>

            <CookiesVaultCard
              embedded
              onImported={() => {
                onClose()
                onImported?.()
              }}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
