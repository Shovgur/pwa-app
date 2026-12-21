import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { InstallHint } from './InstallHint'
import {
  INSTALL_HINT_DISMISS_KEY,
  resetInstallPromptState,
  startInstallPromptCapture,
} from '../lib/pwaInstall'
import { saveCookieConsent, COOKIE_CONSENT_KEY } from '../utils/metrika'
import { AuthProvider } from '../contexts/AuthContext'
import { createSiteProgress, writeSiteProgress, SITE_GUIDE_KEY } from '../utils/siteGuideStorage'

const ANDROID_CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.144 Mobile Safari/537.36'
const DESKTOP_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
const originalUa = navigator.userAgent
const originalWidth = window.innerWidth

function setPhoneAndroid() {
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => ANDROID_CHROME })
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })
}

function fireInstallPrompt() {
  startInstallPromptCapture()
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
  }
  event.prompt = async () => {}
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  window.dispatchEvent(event)
}

function renderHint(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <InstallHint />
      </AuthProvider>
    </MemoryRouter>,
  )
}

afterEach(() => {
  cleanup()
  localStorage.removeItem(INSTALL_HINT_DISMISS_KEY)
  localStorage.removeItem(COOKIE_CONSENT_KEY)
  localStorage.removeItem(SITE_GUIDE_KEY)
  resetInstallPromptState()
  document.body.classList.remove('has-install-hint')
  Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => originalUa })
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalWidth })
})

describe('InstallHint', () => {
  beforeEach(() => {
    saveCookieConsent(false)
    writeSiteProgress(createSiteProgress('dismissed', 0))
    setPhoneAndroid()
  })

  it('показывает кнопку установки после beforeinstallprompt', () => {
    fireInstallPrompt()
    renderHint()
    expect(screen.getByRole('dialog', { name: 'Установка BookinGo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Установить' })).toBeInTheDocument()
  })

  it('закрывается и больше не появляется', () => {
    fireInstallPrompt()
    renderHint()
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть подсказку' }))
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
    cleanup()
    renderHint()
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
  })

  it('не показывается на карточке бассейна, чтобы не мешать брони', () => {
    fireInstallPrompt()
    renderHint('/pools/arbat')
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
  })

  it('ждёт ответа по cookie и не спорит с приветствием', () => {
    localStorage.removeItem(COOKIE_CONSENT_KEY)
    localStorage.removeItem(SITE_GUIDE_KEY)
    fireInstallPrompt()
    renderHint()
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
  })

  it('не показывается на десктопе, даже если Chrome прислал beforeinstallprompt', () => {
    Object.defineProperty(window.navigator, 'userAgent', { configurable: true, get: () => DESKTOP_CHROME })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1280 })
    fireInstallPrompt()
    renderHint()
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
  })

  it('скрывается, когда сайт уже открыт как приложение', () => {
    fireInstallPrompt()
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, value: true })
    renderHint()
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, value: undefined })
  })
})
