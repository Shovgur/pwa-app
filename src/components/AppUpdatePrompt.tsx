import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  applyAppUpdate,
  isPaymentReloadBlocked,
  startAppUpdateMonitor,
  syncPaymentRedirectFlag,
} from '../lib/appUpdate'

/** Tells an open tab that a new BookinGo build is ready. Refresh stays manual. */
export function AppUpdatePrompt() {
  const location = useLocation()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (import.meta.env.DEV && import.meta.env.MODE !== 'test') return
    return startAppUpdateMonitor(() => setReady(true))
  }, [])

  useEffect(() => {
    syncPaymentRedirectFlag(location.pathname)
  }, [location.pathname])

  if (!ready || isPaymentReloadBlocked(location.pathname)) return null

  return (
    <div className="app-update-banner" role="status" aria-live="polite">
      <div className="app-update-banner-inner">
        <p className="app-update-banner-text">Доступна новая версия</p>
        <button
          type="button"
          className="app-update-banner-btn"
          onClick={() => {
            applyAppUpdate(undefined, location.pathname)
          }}
        >
          Обновить
        </button>
      </div>
    </div>
  )
}
