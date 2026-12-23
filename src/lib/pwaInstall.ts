/** Подсказка установки PWA только на телефоне: Android — beforeinstallprompt, iOS Safari — вручную. */

export const INSTALL_HINT_DISMISS_KEY = 'bookingo:install_hint_dismissed'
export const INSTALL_HINT_CHANGE_EVENT = 'bookingo:install-hint-change'
/** Совпадает с мобильной шапкой сайта: шире этого экран считается десктопным. */
export const INSTALL_HINT_PHONE_MAX_WIDTH = 900

export type InstallHintKind = 'prompt' | 'ios' | null

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installedThisSession = false
let listening = false

function emitInstallHintChange() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(INSTALL_HINT_CHANGE_EVENT))
}

function isStandaloneDisplay(): boolean {
  if (typeof window === 'undefined') return false
  const nav = window.navigator as Navigator & { standalone?: boolean }
  if (nav.standalone === true) return true
  if (typeof window.matchMedia !== 'function') return false
  try {
    return (
      window.matchMedia('(display-mode: standalone)').matches
      || window.matchMedia('(display-mode: fullscreen)').matches
      || window.matchMedia('(display-mode: minimal-ui)').matches
    )
  } catch {
    return false
  }
}

export function isAppInstalled(): boolean {
  return installedThisSession || isStandaloneDisplay()
}

export function isIosDevice(
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  platform = typeof navigator === 'undefined' ? '' : navigator.platform,
  maxTouchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
): boolean {
  if (/iPhone|iPad|iPod/i.test(ua)) return true
  return platform === 'MacIntel' && maxTouchPoints > 1
}

/** Safari на iPhone/iPad. Chrome, Firefox и in-app браузеры на iOS сюда не входят. */
export function isIosSafari(
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  platform = typeof navigator === 'undefined' ? '' : navigator.platform,
  maxTouchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
): boolean {
  if (!isIosDevice(ua, platform, maxTouchPoints)) return false
  return !/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|DuckDuckGo|Instagram|FBAN|FBAV|Line\/|VKClient|Twitter|MicroMessenger|Telegram/i.test(ua)
}

/** Телефон, не планшет и не десктопный браузер. */
export function isPhoneBrowser(
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
): boolean {
  if (/iPhone|iPod/i.test(ua)) return true
  return /Android/i.test(ua) && /Mobile/i.test(ua)
}

export function isPhoneWidth(
  width = typeof window === 'undefined' ? 0 : window.innerWidth,
): boolean {
  return width > 0 && width <= INSTALL_HINT_PHONE_MAX_WIDTH
}

/** Подсказка только на узком экране телефона. Десктоп и широкий экран её не видят. */
export function isPhoneInstallSurface(
  ua = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  width = typeof window === 'undefined' ? 0 : window.innerWidth,
): boolean {
  return isPhoneBrowser(ua) && isPhoneWidth(width)
}

export function readInstallHintDismissed(): boolean {
  try {
    return localStorage.getItem(INSTALL_HINT_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissInstallHint(): void {
  try {
    localStorage.setItem(INSTALL_HINT_DISMISS_KEY, '1')
  } catch { /* private mode */ }
  emitInstallHintChange()
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt
}

export function resolveInstallHintKind(): InstallHintKind {
  if (isAppInstalled() || readInstallHintDismissed()) return null
  if (!isPhoneInstallSurface()) return null
  if (isIosSafari() && /iPhone|iPod/i.test(navigator.userAgent)) return 'ios'
  if (deferredPrompt) return 'prompt'
  return null
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt
  if (!event) return 'unavailable'
  deferredPrompt = null
  emitInstallHintChange()
  try {
    await event.prompt()
    const choice = await event.userChoice
    if (choice.outcome === 'accepted') {
      installedThisSession = true
      emitInstallHintChange()
    }
    return choice.outcome
  } catch {
    return 'unavailable'
  }
}

/** Ловит beforeinstallprompt до первого рендера, чтобы Chrome не показал свой баннер. */
export function startInstallPromptCapture(): void {
  if (listening || typeof window === 'undefined') return
  listening = true

  window.addEventListener('beforeinstallprompt', (event) => {
    // На десктопе свой баннер не показываем и не перехватываем установку Chrome.
    if (!isPhoneInstallSurface()) return
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    emitInstallHintChange()
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installedThisSession = true
    emitInstallHintChange()
  })
}

/** Только для тестов. */
export function resetInstallPromptState(): void {
  deferredPrompt = null
  installedThisSession = false
}
