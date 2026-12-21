import { afterEach, describe, expect, it } from 'vitest'
import {
  INSTALL_HINT_DISMISS_KEY,
  dismissInstallHint,
  isIosSafari,
  readInstallHintDismissed,
  resetInstallPromptState,
  resolveInstallHintKind,
  startInstallPromptCapture,
} from './pwaInstall'

afterEach(() => {
  localStorage.removeItem(INSTALL_HINT_DISMISS_KEY)
  resetInstallPromptState()
})

describe('isIosSafari', () => {
  it('принимает Safari на iPhone', () => {
    expect(isIosSafari(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'iPhone',
      5,
    )).toBe(true)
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
    expect(isIosSafari(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Win32',
      0,
    )).toBe(false)
  })
})

describe('resolveInstallHintKind', () => {
  it('скрывает подсказку после закрытия', () => {
    dismissInstallHint()
    expect(readInstallHintDismissed()).toBe(true)
    expect(resolveInstallHintKind()).toBeNull()
  })
})

describe('startInstallPromptCapture', () => {
  it('держит событие установки, пока его не вызовут', () => {
    startInstallPromptCapture()
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
    }
    event.prompt = async () => {}
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(resolveInstallHintKind()).toBe('prompt')
  })

  it('на iOS Safari показывает инструкцию, даже если пришло beforeinstallprompt', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => ua })
    Object.defineProperty(window.navigator, 'platform', { configurable: true, get: () => 'iPhone' })
    startInstallPromptCapture()
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
    }
    event.prompt = async () => {}
    event.userChoice = Promise.resolve({ outcome: 'dismissed' })
    window.dispatchEvent(event)
    expect(resolveInstallHintKind()).toBe('ios')
  })
})
