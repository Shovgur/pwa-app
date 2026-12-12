import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'

interface SiteWelcomePopupProps {
  open: boolean
  onStart: () => void
  onDismiss: () => void
}

/** Попап первого визита на публичной главной. */
export function SiteWelcomePopup({ open, onStart, onDismiss }: SiteWelcomePopupProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onDismiss()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onDismiss])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="site-welcome-scrim"
          role="presentation"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onDismiss}
        >
          <motion.div
            className="site-welcome-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="site-welcome-title"
            aria-describedby="site-welcome-body"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="site-welcome-top">
              <span className="site-welcome-pill">
                <span className="site-welcome-pill-dot" aria-hidden />
                BookinGo
              </span>
              <button
                ref={closeRef}
                type="button"
                className="site-welcome-close"
                aria-label="Закрыть"
                onClick={onDismiss}
              >
                <X size={16} />
              </button>
            </div>

            <h2 id="site-welcome-title" className="site-welcome-title">
              Добро пожаловать!
            </h2>
            <p id="site-welcome-body" className="site-welcome-body">
              Не хотите пройти короткое руководство по сайту? Покажем, как найти площадку,
              выбрать время и оформить бронь.
            </p>

            <div className="site-welcome-actions">
              <button type="button" className="site-welcome-btn site-welcome-btn--primary" onClick={onStart}>
                Пройти руководство
              </button>
              <button type="button" className="site-welcome-btn site-welcome-btn--ghost" onClick={onDismiss}>
                Не сейчас
              </button>
            </div>

            <p className="site-welcome-hint">
              Займёт около минуты. Можно пропустить и вернуться позже.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
