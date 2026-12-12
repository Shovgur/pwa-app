import { useSyncExternalStore } from 'react'
import { COOKIE_CONSENT_CHANGE_EVENT, readCookieConsent } from '../utils/metrika'

function subscribe(onChange: () => void) {
  window.addEventListener(COOKIE_CONSENT_CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(COOKIE_CONSENT_CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

/** true, пока посетитель не ответил на баннер cookie: другие всплывающие окна ждут. */
export function useCookieConsentPending(): boolean {
  return useSyncExternalStore(subscribe, () => readCookieConsent() === null, () => false)
}
