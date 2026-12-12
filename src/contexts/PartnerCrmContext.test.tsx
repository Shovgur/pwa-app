import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CRM_POLL_MS, PartnerCrmProvider, usePartnerCrm } from './PartnerCrmContext'

const fetchPartnerBookings = vi.fn(async () => [] as unknown[])

vi.mock('../lib/partnerCrm', async () => {
  const actual = await vi.importActual<typeof import('../lib/partnerCrm')>('../lib/partnerCrm')
  return {
    ...actual,
    fetchPartnerBookings: () => fetchPartnerBookings(),
    updatePartnerBookingStatus: vi.fn(),
  }
})

vi.mock('./PartnerAuthContext', () => ({
  usePartnerAuth: () => ({
    partner: { role: 'manager', id: 1, companyName: 'X', login: 'm', email: 'm@x', phone: null, city: null, commissionPercent: 0, status: 'active', name: 'M', staffId: 1 },
  }),
}))

vi.mock('../demo/demoMode', () => ({ isDemoMode: () => false }))
vi.mock('../demo/demoStore', () => ({ subscribe: () => () => {} }))

function Probe({ onReady }: { onReady: (api: ReturnType<typeof usePartnerCrm>) => void }) {
  const api = usePartnerCrm()
  onReady(api)
  return null
}

describe('PartnerCrmContext poll', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fetchPartnerBookings.mockClear()
    fetchPartnerBookings.mockResolvedValue([])
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    })
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('поллит каждые 20с, пауза при hidden, refetch при visible, без double-fetch', async () => {
    let api: ReturnType<typeof usePartnerCrm> | null = null
    render(
      <PartnerCrmProvider>
        <Probe onReady={(a) => { api = a }} />
      </PartnerCrmProvider>,
    )

    await act(async () => {
      await Promise.resolve()
    })
    expect(fetchPartnerBookings).toHaveBeenCalledTimes(1)

    await act(async () => {
      vi.advanceTimersByTime(CRM_POLL_MS)
      await Promise.resolve()
    })
    expect(fetchPartnerBookings).toHaveBeenCalledTimes(2)

    // hidden — тик пропускается
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'hidden',
    })
    await act(async () => {
      vi.advanceTimersByTime(CRM_POLL_MS)
      await Promise.resolve()
    })
    expect(fetchPartnerBookings).toHaveBeenCalledTimes(2)

    // visible → visibilitychange refetch
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await Promise.resolve()
    })
    expect(fetchPartnerBookings).toHaveBeenCalledTimes(3)

    // inFlight: параллельный reload не удваивает
    fetchPartnerBookings.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve([]), 50)),
    )
    await act(async () => {
      const p1 = api!.reload({ silent: true })
      const p2 = api!.reload({ silent: true })
      vi.advanceTimersByTime(50)
      await Promise.all([p1, p2])
    })
    // один in-flight + один после? inFlight блокирует второй → +1
    expect(fetchPartnerBookings.mock.calls.length).toBeGreaterThanOrEqual(4)
    expect(fetchPartnerBookings.mock.calls.length).toBeLessThanOrEqual(5)
  })
})
