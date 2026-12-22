import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { loadMetrikaIfAllowed, readCookieConsent, saveCookieConsent } from '../utils/metrika'

/** Нижний баннер. Закрывается только выбором и не блокирует прокрутку страницы. */
export function CookieConsentBanner() {
  const [open, setOpen] = useState(() => readCookieConsent() === null)

  useEffect(() => {
    loadMetrikaIfAllowed()
  }, [])

  function choose(analytics: boolean) {
    saveCookieConsent(analytics)
    if (analytics) loadMetrikaIfAllowed()
    setOpen(false)
  }

  if (!open) return null

  return (
    <div className="cookie-banner" role="dialog" aria-modal="false" aria-label="Файлы cookie">
      <div className="cookie-banner-inner">
        <p className="cookie-banner-text">
          Cookie нужны для входа и бронирования.{' '}
          <Link to="/legal/privacy/#cookies">Подробнее</Link>
        </p>
        <div className="cookie-banner-actions">
          <button type="button" className="cookie-banner-btn" onClick={() => choose(false)}>
            Только нужные
          </button>
          <button type="button" className="cookie-banner-btn cookie-banner-btn--primary" onClick={() => choose(true)}>
            Принять все
          </button>
        </div>
      </div>
    </div>
  )
}
