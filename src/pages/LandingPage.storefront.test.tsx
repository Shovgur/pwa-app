import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchPokerClubs } from '../lib/pokerApi'
import { LandingPage } from './LandingPage'

vi.mock('../hooks/useSiteGuide', () => ({
  useSiteGuide: () => ({
    showWelcome: false,
    dismissWelcome: () => {},
    startGuide: () => ({ path: '/' }),
  }),
}))
vi.mock('../contexts/PublicVenuesContext', () => ({
  usePublicVenues: () => ({ catalogItems: [] }),
}))
vi.mock('../lib/poolsApi', () => ({
  fetchPools: vi.fn(async () => [{
    code: 'abc123abc123abcd',
    name: 'Арбат',
    address: 'Композиторская, 17',
    city: 'Москва',
    durationMinutes: 45,
    medCert: false,
    image: null,
    lat: null,
    lon: null,
    bookable: true,
    priceFrom: 650,
  }]),
  watchPoolPrices: vi.fn(() => () => {}),
}))
vi.mock('../lib/pokerApi', () => ({
  fetchPokerClubs: vi.fn(async () => [{
    id: 'club-1',
    name: 'Friendly Green Edition',
    city: 'Москва',
    address: 'ул. Серпуховский Вал, 3',
    phone: null,
    logoUrl: null,
    description: '',
  }]),
}))

describe('Landing storefront', () => {
  afterEach(cleanup)

  it('без плашки Новое, одна живая категория и скоро-карточки без /loft', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </HelmetProvider>,
    )

    expect(screen.queryByText(/Новое на BookinGo/)).toBeNull()
    expect(await screen.findByRole('link', { name: /Арбат/ })).toHaveAttribute('href', '/pools/abc123abc123abcd/')
    expect(screen.getByRole('link', { name: /Бассейны/ })).toHaveAttribute('href', '/catalog/?type=pool')
    expect(screen.getByRole('link', { name: /Турниры Friendly Poker/ })).toHaveAttribute('href', '/catalog/?type=poker')
    expect(screen.getByRole('link', { name: /Friendly Green Edition/ })).toHaveAttribute('href', '/poker/club-1/')
    expect(screen.getAllByText('Скоро').length).toBeGreaterThanOrEqual(3)
    expect(document.querySelector('a[href*="/loft"]')).toBeNull()
    expect(document.querySelector('a[href*="type=loft"]')).toBeNull()
    expect(await screen.findByText('1 бассейн и 1 покер-клуб · лофты и залы скоро')).toBeInTheDocument()
    const stats = document.querySelector('.hero-stats')
    expect(stats).toHaveTextContent('2Партнёра')
    expect(stats).toHaveTextContent('1Бассейн')
    await waitFor(() => expect(stats).toHaveTextContent('1Покер-клуб'))
    expect(stats).not.toHaveTextContent('90+')
    expect(screen.queryByText('Площадок')).toBeNull()
    expect(screen.queryByText(/месенджер/)).toBeNull()
    expect(screen.getAllByText(/мессенджерах/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Города загружаются')).toBeNull()
  })

  it('число покер-клубов из API со склонением, справа от бассейнов', async () => {
    const club = (id: string) => ({
      id, name: `Клуб ${id}`, city: 'Москва', address: 'адрес', phone: null, logoUrl: null, description: '',
    })
    vi.mocked(fetchPokerClubs).mockResolvedValueOnce([club('a'), club('b'), club('c'), club('d')] as never)
    render(
      <HelmetProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </HelmetProvider>,
    )
    await waitFor(() => expect(document.querySelector('.hero-stats')).toHaveTextContent('4Покер-клуба'))
    const labels = [...document.querySelectorAll('.hero-stat-label')].map((el) => el.textContent)
    expect(labels).toEqual(['Партнёра', 'Бассейн', 'Покер-клуба'])
  })

  it('если покер-API упал, статистика покера скрыта, бассейны на месте', async () => {
    vi.mocked(fetchPokerClubs).mockRejectedValueOnce(new Error('boom'))
    render(
      <HelmetProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </HelmetProvider>,
    )
    await waitFor(() => expect(document.querySelector('.hero-stats')).toHaveTextContent('1Бассейн'))
    expect(document.querySelector('.hero-stats')).not.toHaveTextContent(/Покер-клуб/)
    expect(await screen.findByText('1 бассейн · лофты и залы скоро')).toBeInTheDocument()
  })
})
