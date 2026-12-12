import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOFTS } from '../data/venues'
import { BookingProvider, useBookings } from './BookingContext'

const createClientBooking = vi.fn(async (payload: { time: string; durationMinutes: number }) => ({
  id: 99,
  courtId: 1,
  court: {} as never,
  date: 'сегодня',
  time: payload.time,
  duration: payload.durationMinutes,
  price: 10000,
  status: 'upcoming' as const,
  createdAt: new Date().toISOString(),
  venueType: 'loft' as const,
}))

vi.mock('../lib/clientBookings', async () => {
  const actual = await vi.importActual<typeof import('../lib/clientBookings')>('../lib/clientBookings')
  return {
    ...actual,
    createClientBooking: (payload: { time: string; durationMinutes: number }) => createClientBooking(payload),
    fetchClientBookings: vi.fn(async () => []),
    cancelClientBooking: vi.fn(),
  }
})

vi.mock('./AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true }),
}))

vi.mock('../demo/demoMode', () => ({ isDemoMode: () => false }))
vi.mock('../demo/demoStore', () => ({ subscribe: () => () => {} }))

function Probe({ onReady }: { onReady: (api: ReturnType<typeof useBookings>) => void }) {
  const api = useBookings()
  onReady(api)
  return null
}

describe('BookingContext.addLoftBooking', () => {
  beforeEach(() => {
    createClientBooking.mockClear()
  })

  afterEach(cleanup)

  it('для 20:00–22:00 шлёт payload.time=20:00 и durationMinutes=120', async () => {
    let api: ReturnType<typeof useBookings> | null = null
    render(
      <BookingProvider>
        <Probe onReady={(a) => { api = a }} />
      </BookingProvider>,
    )

    await act(async () => {
      await Promise.resolve()
    })

    const loft = LOFTS[0]
    await act(async () => {
      await api!.addLoftBooking(loft, '20:00–22:00', [], 10000)
    })

    expect(createClientBooking).toHaveBeenCalledTimes(1)
    const payload = createClientBooking.mock.calls[0][0]
    expect(payload.time).toBe('20:00')
    expect(payload.durationMinutes).toBe(120)
  })
})
