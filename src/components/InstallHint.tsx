import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Download, Share, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useCookieConsentPending } from '../hooks/useCookieConsentPending'
import {
  INSTALL_HINT_CHANGE_EVENT,
  dismissInstallHint,
  promptInstall,
  resolveInstallHintKind,
  type InstallHintKind,
} from '../lib/pwaInstall'
import {
  SITE_GUIDE_CHANGE_EVENT,
  isSiteGuideRunning,
  readSiteProgress,
  shouldShowSiteWelcome,
} from '../utils/siteGuideStorage'

function isBookingPath(pathname: string): boolean {
  return /^\/(pools|poker|venue|sport|loft)\/[^/]+/.test(pathname)
    || pathname.startsWith('/booking/')
}

function welcomeBlocking(pathname: string, isAuthenticated: boolean, cookiePending: boolean): boolean {
  if (cookiePending || isAuthenticated || pathname !== '/') return false
  return shouldShowSiteWelcome(readSiteProgress())
}

/** Компактная подсказка. Не перекрывает оплату: на карточке площадки её нет. */
export function InstallHint() {
  const { pathname } = useLocation()
  const { isAuthenticated } = useAuth()
  const cookiePending = useCookieConsentPending()
  const [kind, setKind] = useState<InstallHintKind>(() => resolveInstallHintKind())
  const [busy, setBusy] = useState(false)
  const [, setGuideTick] = useState(0)

  useEffect(() => {
    function sync() {
      setKind(resolveInstallHintKind())
      setGuideTick((n) => n + 1)
    }
    window.addEventListener(INSTALL_HINT_CHANGE_EVENT, sync)
    window.addEventListener(SITE_GUIDE_CHANGE_EVENT, sync)
    const media = typeof window.matchMedia === 'function'
      ? window.matchMedia('(display-mode: standalone)')
      : null
    const phoneWidth = typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 900px)')
      : null
    media?.addEventListener?.('change', sync)
    phoneWidth?.addEventListener?.('change', sync)
    window.addEventListener('resize', sync)
    return () => {
      window.removeEventListener(INSTALL_HINT_CHANGE_EVENT, sync)
      window.removeEventListener(SITE_GUIDE_CHANGE_EVENT, sync)
      window.removeEventListener('resize', sync)
      media?.removeEventListener?.('change', sync)
      phoneWidth?.removeEventListener?.('change', sync)
    }
  }, [])

  const visible = Boolean(
    kind
    && !isBookingPath(pathname)
    && !cookiePending
    && !welcomeBlocking(pathname, isAuthenticated, cookiePending)
    && !isSiteGuideRunning(),
  )

  useEffect(() => {
    document.body.classList.toggle('has-install-hint', visible)
    return () => document.body.classList.remove('has-install-hint')
  }, [visible])

  if (!visible) return null

  async function install() {
    setBusy(true)
    try {
      await promptInstall()
    } finally {
      setBusy(false)
      setKind(resolveInstallHintKind())
    }
  }

  return (
    <div className="install-hint" role="dialog" aria-modal="false" aria-label="Установка BookinGo">
      <div className="install-hint-inner">
        <p className="install-hint-text">
          {kind === 'ios' ? (
            <>
              Добавьте BookinGo на экран «Домой»: нажмите{' '}
              <Share size={13} aria-hidden className="install-hint-icon" />
              {' '}«Поделиться», затем «На экран „Домой“».
            </>
          ) : (
            'Установите BookinGo — сайт откроется как приложение.'
          )}
        </p>
        <div className="install-hint-actions">
          {kind === 'prompt' && (
            <button
              type="button"
              className="install-hint-btn install-hint-btn--primary"
              onClick={() => void install()}
              disabled={busy}
            >
              <Download size={13} aria-hidden />
              Установить
            </button>
          )}
          <button
            type="button"
            className="install-hint-close"
            aria-label="Закрыть подсказку"
            onClick={() => {
              dismissInstallHint()
              setKind(null)
            }}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}
