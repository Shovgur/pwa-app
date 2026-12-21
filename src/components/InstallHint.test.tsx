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
})

describe('InstallHint', () => {
  beforeEach(() => {
    saveCookieConsent(false)
    writeSiteProgress(createSiteProgress('dismissed', 0))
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

  it('скрывается, когда сайт уже открыт как приложение', () => {
    fireInstallPrompt()
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, value: true })
    renderHint()
    expect(screen.queryByRole('dialog', { name: 'Установка BookinGo' })).toBeNull()
    Object.defineProperty(window.navigator, 'standalone', { configurable: true, value: undefined })
  })
})
