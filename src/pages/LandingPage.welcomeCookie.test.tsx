import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CookieConsentBanner } from '../components/CookieConsentBanner'
import { COOKIE_CONSENT_KEY } from '../utils/metrika'
import { LandingPage } from './LandingPage'

vi.mock('../hooks/useSiteGuide', () => ({
  useSiteGuide: () => ({
    showWelcome: true,
    dismissWelcome: () => {},
    startGuide: () => ({ path: '/' }),
  }),
}))
vi.mock('../contexts/PublicVenuesContext', () => ({
  usePublicVenues: () => ({ catalogItems: [] }),
}))
vi.mock('../lib/poolsApi', () => ({
  fetchPools: vi.fn(async () => []),
  watchPoolPrices: vi.fn(() => () => {}),
}))
vi.mock('../lib/pokerApi', () => ({
  fetchPokerClubs: vi.fn(async () => []),
}))

function renderHome() {
  return render(
    <HelmetProvider>
      <MemoryRouter>
        <LandingPage />
        <CookieConsentBanner />
      </MemoryRouter>
    </HelmetProvider>,
  )
}

describe('Приветствие и cookie-баннер', () => {
  afterEach(() => {
    cleanup()
    localStorage.removeItem(COOKIE_CONSENT_KEY)
  })

  it('сначала только cookie-баннер, приветствие ждёт ответа', async () => {
    renderHome()
    expect(screen.getByRole('dialog', { name: 'Файлы cookie' })).toBeInTheDocument()
    expect(screen.queryByText('Добро пожаловать!')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Только нужные' }))

    expect(screen.queryByRole('dialog', { name: 'Файлы cookie' })).toBeNull()
    expect(await screen.findByText('Добро пожаловать!')).toBeInTheDocument()
  })

  it('если cookie уже выбраны, приветствие показывается сразу', async () => {
    localStorage.setItem(
      COOKIE_CONSENT_KEY,
      JSON.stringify({ necessary: true, analytics: false, at: new Date().toISOString() }),
    )
    renderHome()
    expect(screen.queryByRole('dialog', { name: 'Файлы cookie' })).toBeNull()
    expect(await screen.findByText('Добро пожаловать!')).toBeInTheDocument()
  })
})
