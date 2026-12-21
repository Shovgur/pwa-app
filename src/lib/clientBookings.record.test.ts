import { describe, expect, it } from 'vitest'
import { apiBookingToBooking, type ApiClientBooking } from './clientBookings'

const base: ApiClientBooking = {
  id: 1,
  venueRef: 'poker:tour-1',
  partnerVenueId: 18,
  venueName: 'Friendly Poker Club',
  venueKind: 'poker',
  venueSport: 'Classic Knockout',
  venueAddress: 'Москва',
  venueEmoji: '♠',
  venueColor: '#14532d',
  date: '2026-12-21',
  time: '14:10',
  durationMinutes: 60,
  price: 500,
  status: 'upcoming',
  paymentMethod: 'cash',
  code: 'BG-1',
  createdAt: '2026-12-21T10:00:00.000Z',
}

describe('client booking records', () => {
  it('keeps poker bookings visible with a manual club status', () => {
    const booking = apiBookingToBooking({
      ...base,
      poker: { recordStatus: 'manual' },
    })
    expect(booking.venueType).toBe('poker')
    expect(booking.recordStatus).toBe('manual')
    expect(booking.court.name).toBe('Friendly Poker Club')
  })

  it('reads a refunded pool payment from the booking row', () => {
    const booking = apiBookingToBooking({
      ...base,
      venueRef: 'basseiny:abc',
      venueKind: 'pool',
      venueName: 'Арбат',
      paymentMethod: 'online',
      paymentStatus: 'refunded',
      status: 'cancelled',
      pool: { recordStatus: 'cancelled' },
    })
    expect(booking.paymentStatus).toBe('refunded')
    expect(booking.recordStatus).toBe('cancelled')
  })

  it('keeps the payment-timeout reason for an expired hold', () => {
    const booking = apiBookingToBooking({
      ...base,
      paymentMethod: 'online',
      paymentStatus: 'pending',
      status: 'cancelled',
      cancelReasonCode: 'payment_timeout',
    })
    expect(booking.cancelReasonCode).toBe('payment_timeout')
  })
})
