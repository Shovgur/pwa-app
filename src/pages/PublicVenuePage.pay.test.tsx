import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PartnerVenue } from '../lib/partnerVenues'

function makeVenue(patch: Partial<PartnerVenue>): PartnerVenue {
  return {
    id: '20',
    name: 'Тестовая площадка',
    venueKind: 'sport',
    city: 'Самара',
    address: 'ул. Тестовая, 1',
    description: 'Описание',
    photos: [],
    basePricePerHour: 1000,
    pricePerHour: 1000,
    timePriceRules: [],
    durationRules: [],
    extraServices: [],
    amenities: [],
    isActive: true,
    bookingsCount: 0,
    createdAt: '2026-01-01T00:00:00Z',
    ...patch,
  }
}

const state = vi.hoisted(() => ({ venue: null as PartnerVenue | null }))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}))
vi.mock('../contexts/BookingContext', () => ({
  useBookings: () => ({ addBooking: vi.fn() }),
}))
vi.mock('../contexts/PublicVenuesContext', () => ({
  usePublicVenues: () => ({ getVenue: () => state.venue ?? undefined }),
  loadPublicVenueById: async () => state.venue,
}))
vi.mock('../hooks/useVenueSlots', () => ({
  useVenueSlots: () => ({
    slotTimes: ['10:00', '11:00'],
    loading: false,
    error: null,
    reload: vi.fn(),
  }),
}))
vi.mock('../components/SeoHead', () => ({ SeoHead: () => null }))
vi.mock('../lib/venueViews', () => ({ trackVenueView: vi.fn() }))
vi.mock('../components/ui/VenueMap', () => ({ VenueMap: () => null }))
vi.mock('../components/reviews/VenueReviewList', () => ({ VenueReviewList: () => null }))

import { PublicVenuePage } from './PublicVenuePage'

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/venue/20']}>
      <Routes>
        <Route path="/venue/:id" element={<PublicVenuePage />} />
        <Route path="/catalog" element={<div>catalog-page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('PublicVenuePage оплата и legacy-покер', () => {
  afterEach(cleanup)

  it('без выбранного времени кнопка оплаты выключена и объясняет почему', () => {
    state.venue = makeVenue({})
    renderPage()
    for (const btn of screen.getAllByRole('button', { name: 'Оплатить по СБП' })) {
      expect(btn).toBeDisabled()
    }
    expect(screen.getAllByText(/Выберите время — после этого появится сумма/).length).toBeGreaterThan(0)
  })

  it('после выбора слота при цене > 0 кнопка активна', async () => {
    state.venue = makeVenue({})
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: '10:00' }))
    for (const btn of screen.getAllByRole('button', { name: 'Оплатить по СБП' })) {
      expect(btn).toBeEnabled()
    }
    expect(screen.queryByText(/оплата недоступна/)).toBeNull()
  })

  it('при цене 0 ₽ кнопка выключена даже после выбора слота', async () => {
    state.venue = makeVenue({ basePricePerHour: 0, pricePerHour: 0 })
    renderPage()
    await userEvent.click(screen.getByRole('button', { name: '10:00' }))
    for (const btn of screen.getAllByRole('button', { name: 'Оплатить по СБП' })) {
      expect(btn).toBeDisabled()
    }
    expect(screen.getAllByText(/оплата недоступна/).length).toBeGreaterThan(0)
  })

  it('legacy-покерная площадка уводит в каталог покера, а не показывает 0 ₽', () => {
    state.venue = makeVenue({ venueKind: 'poker', basePricePerHour: 0, pricePerHour: 0 })
    renderPage()
    expect(screen.getByText('catalog-page')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Оплатить по СБП' })).toBeNull()
  })
})
