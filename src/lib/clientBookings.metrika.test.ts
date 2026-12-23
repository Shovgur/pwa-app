import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../config/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../config/auth')>()
  return {
    ...actual,
    getAuthToken: () => 'test-token',
  }
})

vi.mock('../utils/metrika', () => ({
  trackBookingCreated: vi.fn(),
  trackBookingPaymentSucceeded: vi.fn(),
}))

import { fetchClientBookings } from './clientBookings'
import { trackBookingPaymentSucceeded } from '../utils/metrika'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.mocked(trackBookingPaymentSucceeded).mockClear()
})

describe('fetchClientBookings metrika', () => {
  it('does not count a paid booking just because the cabinet list loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        bookings: [{
          id: 44,
          venueRef: 'basseiny:abc',
          partnerVenueId: null,
          venueName: 'Арбат',
          venueKind: 'pool',
          venueSport: 'Бассейн',
          venueAddress: 'Москва',
          venueEmoji: null,
          venueColor: null,
          date: '2026-12-24',
          time: '10:00',
          durationMinutes: 45,
          price: 650,
          status: 'upcoming',
          paymentMethod: 'online',
          paymentStatus: 'succeeded',
          code: 'BG-44',
          createdAt: '2026-12-23T10:00:00.000Z',
        }],
      }),
    })))

    const bookings = await fetchClientBookings()
    expect(bookings).toHaveLength(1)
    expect(bookings[0]?.paymentStatus).toBe('succeeded')
    expect(trackBookingPaymentSucceeded).not.toHaveBeenCalled()
  })
})
