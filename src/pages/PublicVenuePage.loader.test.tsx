import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}))
vi.mock('../contexts/BookingContext', () => ({
  useBookings: () => ({ addBooking: vi.fn() }),
}))
vi.mock('../contexts/PublicVenuesContext', () => ({
  usePublicVenues: () => ({ getVenue: () => undefined }),
  loadPublicVenueById: () => new Promise(() => {}),
}))
vi.mock('../hooks/useVenueSlots', () => ({
  useVenueSlots: () => ({
    slotTimes: [],
    loading: true,
    error: null,
    reload: vi.fn(),
  }),
}))
vi.mock('../components/SeoHead', () => ({ SeoHead: () => null }))
vi.mock('../lib/venueViews', () => ({ trackVenueView: vi.fn() }))

import { PublicVenuePage } from './PublicVenuePage'

describe('PublicVenuePage loader', () => {
  afterEach(cleanup)

  it('пока площадки нет показывает скелет расписания, не серую строку', () => {
    render(
      <MemoryRouter initialEntries={['/venue/v1']}>
        <Routes>
          <Route path="/venue/:id" element={<PublicVenuePage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('status', { name: /Смотрим свободное время/ })).toBeInTheDocument()
    expect(screen.queryByText('Загружаем площадку…')).toBeNull()
    expect(screen.queryByText('Загружаем расписание…')).toBeNull()
  })
})
