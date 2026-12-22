import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Booking } from '../../contexts/BookingContext'

const pokerBooking: Booking = {
  id: 42,
  courtId: 18,
  court: {
    id: 18,
    emoji: '♠',
    sport: 'Покер',
    name: 'Friendly Poker Club',
    location: 'Москва',
    address: 'Москва',
    rating: null,
    reviews: 0,
    price: 500,
    color: '#14532d',
    available: true,
    distance: '',
    amenities: [],
    description: '',
    photos: ['linear-gradient(135deg, #14532d, #22c55e)'],
    slots: [],
  },
  date: '22 дек',
  time: '14:10',
  duration: 60,
  price: 500,
  status: 'upcoming',
  createdAt: '2026-12-21T10:00:00.000Z',
  venueType: 'poker',
  code: 'BG-240076',
  paymentMethod: 'cash',
  recordStatus: 'manual',
}

vi.mock('../../contexts/BookingContext', () => ({
  useBookings: () => ({
    bookings: [pokerBooking],
    cancelBooking: vi.fn(),
    error: null,
    reload: vi.fn(async () => {}),
  }),
}))

vi.mock('../../hooks/useCabinetGuide', () => ({
  useCabinetGuide: () => ({ active: false, currentStep: 0 }),
}))

import { BookingsTab } from './BookingsTab'

describe('BookingsTab poker card', () => {
  afterEach(cleanup)

  it('keeps the poker booking row without the club confirmation sentence', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/bookings']}>
        <BookingsTab />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Мои брони' })).toBeInTheDocument()
    expect(screen.getByText('Friendly Poker Club')).toBeInTheDocument()
    expect(screen.getByText('Москва')).toBeInTheDocument()
    expect(screen.getByText('Код брони · BG-240076')).toBeInTheDocument()
    expect(screen.getByText('22 дек')).toBeInTheDocument()
    expect(screen.getByText('14:10 · 60 мин')).toBeInTheDocument()
    expect(screen.getByText('Предстоит')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Отменить бронь' })).toBeInTheDocument()
    expect(screen.queryByText('Запись в BookinGo. Клуб подтвердит вручную')).toBeNull()
    expect(screen.queryByText(/Клуб подтвердит/)).toBeNull()
  })
})
