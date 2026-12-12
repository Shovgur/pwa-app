import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PublicVenuesProvider,
  VENUES_POLL_MS,
  usePublicVenues,
} from './PublicVenuesContext'

const fetchPublicVenues = vi.fn()

vi.mock('../lib/publicVenues', () => ({
  fetchPublicVenues: (...args: unknown[]) => fetchPublicVenues(...args),
  fetchPublicVenue: vi.fn(),
}))

vi.mock('../demo/demoMode', () => ({ isDemoMode: () => false }))
vi.mock('../demo/demoStore', () => ({ subscribe: () => () => {} }))

function Probe({
  onReady,
}: {
  onReady: (api: ReturnType<typeof usePublicVenues>) => void
}) {
  const api = usePublicVenues()
  onReady(api)
  return (
    <div>
      <span data-testid="count">{api.venues.length}</span>
      <span data-testid="loading">{String(api.isLoading)}</span>
    </div>
  )
}

describe('PublicVenuesContext', () => {
  beforeEach(() => {
    fetchPublicVenues.mockReset()
    fetchPublicVenues.mockResolvedValue([
      { id: '1', name: 'A', venueKind: 'sport', city: 'M', address: 'x', description: '', photos: [], basePricePerHour: 1000, timePriceRules: [], durationRules: [], extraServices: [], amenities: [], isActive: true, promotions: [], bookingsCount: 0, lat: null, lng: null, sportType: null },
    ])
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('поллит каталог каждые 15с пока вкладка visible', async () => {
    vi.useFakeTimers()
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    })
    render(
      <PublicVenuesProvider>
        <Probe onReady={() => {}} />
      </PublicVenuesProvider>,
    )
    await act(async () => {
      await Promise.resolve()
    })
    const afterMount = fetchPublicVenues.mock.calls.length
    await act(async () => {
      vi.advanceTimersByTime(VENUES_POLL_MS)
      await Promise.resolve()
    })
    expect(fetchPublicVenues.mock.calls.length).toBeGreaterThan(afterMount)

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    })
    const beforeHidden = fetchPublicVenues.mock.calls.length
    await act(async () => {
      vi.advanceTimersByTime(VENUES_POLL_MS)
      await Promise.resolve()
    })
    expect(fetchPublicVenues.mock.calls.length).toBe(beforeHidden)
  })

  it('тихая ошибка не обнуляет список', async () => {
    let api: ReturnType<typeof usePublicVenues> | null = null
    render(
      <PublicVenuesProvider>
        <Probe onReady={(a) => { api = a }} />
      </PublicVenuesProvider>,
    )

    await waitFor(() => expect(api?.venues.length).toBe(1))

    fetchPublicVenues.mockRejectedValueOnce(new Error('network'))
    await act(async () => {
      await api!.refresh({ silent: true })
    })
    expect(api!.venues.length).toBe(1)
    expect(api!.error).toBeNull()
  })

  it('notifyVenuesChanged вызывает silent refresh', async () => {
    let api: ReturnType<typeof usePublicVenues> | null = null
    render(
      <PublicVenuesProvider>
        <Probe onReady={(a) => { api = a }} />
      </PublicVenuesProvider>,
    )
    await waitFor(() => expect(api?.venues.length).toBe(1))
    const calls = fetchPublicVenues.mock.calls.length

    const two = [
      { id: '1', name: 'A', venueKind: 'sport', city: 'M', address: 'x', description: '', photos: [], basePricePerHour: 1000, timePriceRules: [], durationRules: [], extraServices: [], amenities: [], isActive: true, promotions: [], bookingsCount: 0, lat: null, lng: null, sportType: null },
      { id: '2', name: 'B', venueKind: 'sport', city: 'M', address: 'x', description: '', photos: [], basePricePerHour: 1000, timePriceRules: [], durationRules: [], extraServices: [], amenities: [], isActive: true, promotions: [], bookingsCount: 0, lat: null, lng: null, sportType: null },
    ]
    fetchPublicVenues.mockResolvedValue(two)

    await act(async () => {
      api!.notifyVenuesChanged()
      await Promise.resolve()
    })
    await waitFor(() => expect(fetchPublicVenues.mock.calls.length).toBeGreaterThan(calls))
    await waitFor(() => expect(api!.venues.length).toBe(2))
  })
})
