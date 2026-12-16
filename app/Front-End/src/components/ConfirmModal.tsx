// Confirmation dialog with backdrop dismiss and Framer Motion enter/exit transitions.
import React, { useEffect } from 'react'
import { AlertTriangle, Info, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import '../App.css'

interface ConfirmModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  type?: 'danger' | 'warning' | 'info'
  dir?: 'rtl' | 'ltr'
  onConfirm: () => void
  onCancel: () => void
  onDismiss?: () => void
}

const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  type = 'danger',
  dir = 'ltr',
  onConfirm,
  onCancel,
  onDismiss,
}) => {
  const handleDismiss = onDismiss ?? onCancel

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleDismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, handleDismiss])

  const newlineIdx = message.indexOf('\n')
  const subjectLine = newlineIdx > 0 ? message.slice(0, newlineIdx).trim() : null
  const bodyText = newlineIdx > 0 ? message.slice(newlineIdx + 1).trim() : message

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="modal-overlay"
          dir={dir}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={e => {
            if (e.target === e.currentTarget) handleDismiss()
          }}
        >
          <motion.div
            className={`modal-container modal-tone-${type}`}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="modal-header">
              <div className="modal-title-group">
                <div className={`modal-icon ${type}`} aria-hidden="true">
                  {type === 'info' ? <Info size={19} /> : <AlertTriangle size={19} />}
                </div>
                <h3 className="modal-title" id="confirm-modal-title">
                  {title}
                </h3>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={handleDismiss}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              {subjectLine && (
                <div className="modal-subject" dir="auto" title={subjectLine}>
                  {subjectLine}
                </div>
              )}
              <p className="modal-desc">{bodyText}</p>
            </div>

            <div className="modal-footer">
              <button type="button" className="modal-btn cancel" onClick={onCancel}>
                {cancelText}
              </button>
              <button type="button" className={`modal-btn confirm ${type}`} onClick={onConfirm}>
                {confirmText}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export default ConfirmModal
