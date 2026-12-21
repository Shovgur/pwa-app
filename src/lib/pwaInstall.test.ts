import { afterEach, describe, expect, it } from 'vitest'
import {
  INSTALL_HINT_DISMISS_KEY,
  dismissInstallHint,
  isIosSafari,
  isPhoneInstallSurface,
  readInstallHintDismissed,
  resetInstallPromptState,
  resolveInstallHintKind,
  startInstallPromptCapture,
} from './pwaInstall'

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36'
const DESKTOP_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

const originalUa = navigator.userAgent
const originalPlatform = navigator.platform
const originalWidth = window.innerWidth

function setEnv(ua: string, width: number, platform = 'Linux armv8l') {
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => ua })
  Object.defineProperty(window.navigator, 'platform', { configurable: true, get: () => platform })
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width })
}

function firePrompt() {
  startInstallPromptCapture()
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
  }
  event.prompt = async () => {}
  event.userChoice = Promise.resolve({ outcome: 'dismissed' })
  window.dispatchEvent(event)
  return event
}

afterEach(() => {
  localStorage.removeItem(INSTALL_HINT_DISMISS_KEY)
  resetInstallPromptState()
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => originalUa })
  Object.defineProperty(window.navigator, 'platform', { configurable: true, get: () => originalPlatform })
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalWidth })
})

describe('isIosSafari', () => {
  it('принимает Safari на iPhone', () => {
    expect(isIosSafari(IPHONE_SAFARI, 'iPhone', 5)).toBe(true)
  })

  it('отсекает Chrome на iPhone и Telegram', () => {
    expect(isIosSafari(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.6099.119 Mobile/15E148 Safari/604.1',
      'iPhone',
      5,
    )).toBe(false)
    expect(isIosSafari(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Telegram',
      'iPhone',
      5,
    )).toBe(false)
  })

  it('не считает десктопный Chrome за iOS', () => {
    expect(isIosSafari(DESKTOP_CHROME, 'Win32', 0)).toBe(false)
  })
})

describe('isPhoneInstallSurface', () => {
  it('телефон Android на узком экране', () => {
    expect(isPhoneInstallSurface(ANDROID_CHROME, 390)).toBe(true)
  })

  it('десктопный Chrome и широкий экран не телефон', () => {
    expect(isPhoneInstallSurface(DESKTOP_CHROME, 1280)).toBe(false)
    expect(isPhoneInstallSurface(DESKTOP_CHROME, 390)).toBe(false)
    expect(isPhoneInstallSurface(ANDROID_CHROME, 1280)).toBe(false)
  })
})

describe('resolveInstallHintKind', () => {
  it('скрывает подсказку после закрытия', () => {
    setEnv(ANDROID_CHROME, 390)
    dismissInstallHint()
    expect(readInstallHintDismissed()).toBe(true)
    expect(resolveInstallHintKind()).toBeNull()
  })
})

describe('startInstallPromptCapture', () => {
  it('на телефоне Android держит событие установки', () => {
    setEnv(ANDROID_CHROME, 390)
    const event = firePrompt()
    expect(event.defaultPrevented).toBe(true)
    expect(resolveInstallHintKind()).toBe('prompt')
  })

  it('на десктопном Chrome не показывает подсказку и не перехватывает beforeinstallprompt', () => {
    setEnv(DESKTOP_CHROME, 1280, 'Win32')
    const event = firePrompt()
    expect(event.defaultPrevented).toBe(false)
    expect(resolveInstallHintKind()).toBeNull()
  })

  it('на узком окне десктопного Chrome подсказки тоже нет', () => {
    setEnv(DESKTOP_CHROME, 390, 'Win32')
    firePrompt()
    expect(resolveInstallHintKind()).toBeNull()
  })

  it('на iPhone Safari показывает инструкцию, даже если пришло beforeinstallprompt', () => {
    setEnv(IPHONE_SAFARI, 390, 'iPhone')
    firePrompt()
    expect(resolveInstallHintKind()).toBe('ios')
  })
})
