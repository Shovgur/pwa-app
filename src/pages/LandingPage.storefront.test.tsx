import { render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { LandingPage } from './LandingPage'

vi.mock('../demo/demoMode', () => ({ isDemoMode: () => false }))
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
  it('без плашки Новое, одна живая категория и скоро-карточки без /loft', async () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </HelmetProvider>,
    )

    expect(screen.queryByText(/Новое на BookinGo/)).toBeNull()
    expect(await screen.findByRole('link', { name: /Арбат/ })).toHaveAttribute('href', '/pools/abc123abc123abcd')
    expect(screen.getByRole('link', { name: /Бассейны/ })).toHaveAttribute('href', '/catalog?type=pool')
    expect(screen.getByRole('link', { name: /Турниры Friendly Poker/ })).toHaveAttribute('href', '/catalog?type=poker')
    expect(screen.getByRole('link', { name: /Friendly Green Edition/ })).toHaveAttribute('href', '/poker/club-1')
    expect(screen.getAllByText('Скоро').length).toBeGreaterThanOrEqual(3)
    expect(document.querySelector('a[href*="/loft"]')).toBeNull()
    expect(document.querySelector('a[href*="type=loft"]')).toBeNull()
    expect(await screen.findByText('1 бассейн · лофты и залы скоро')).toBeInTheDocument()
    expect(screen.getByText('Партнёр')).toBeInTheDocument()
    expect(screen.getByText('90+')).toBeInTheDocument()
    expect(screen.getByText('Площадок')).toBeInTheDocument()
    expect(screen.queryByText('Бассейнов')).toBeNull()
    expect(screen.queryByText('Города загружаются')).toBeNull()
  })
})