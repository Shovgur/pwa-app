import { useCallback, useEffect, useState } from 'react'
import { isDemoMode } from '../demo/demoMode'
import {
  DEMO_SLOTS,
  fetchCourtAvailability,
  type VenueSlot,
} from '../lib/venueAvailability'

interface UseVenueSlotsOptions {
  venueId?: string | null
  venueRef?: string
  date: string
  durationMinutes: number
  enabled?: boolean
}

interface UseVenueSlotsResult {
  slots: VenueSlot[]
  slotTimes: string[]
  loading: boolean
  error: string | null
  reload: () => void
}

export function useVenueSlots({
  venueId,
  venueRef,
  date,
  durationMinutes,
  enabled = true,
}: UseVenueSlotsOptions): UseVenueSlotsResult {
  const [slots, setSlots] = useState<VenueSlot[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const hasSource = Boolean(venueId || venueRef)

  useEffect(() => {
    /* Состояние слотов синхронизируется с внешним запросом: сброс при выключении и индикатор загрузки при старте. */
    /* eslint-disable react-hooks/set-state-in-effect */
    if (!enabled || !hasSource || !date) {
      setSlots([])
      setLoading(false)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    /* eslint-enable react-hooks/set-state-in-effect */

    void fetchCourtAvailability({ venueId, venueRef, date, durationMinutes })
      .then((data) => {
        if (!cancelled) setSlots(data.slots)
      })
      .catch((e) => {
        if (!cancelled) {
          setSlots([])
          setError(e instanceof Error ? e.message : 'Ошибка загрузки слотов')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => { cancelled = true }
  }, [venueId, venueRef, date, durationMinutes, enabled, hasSource, reloadKey])

  const slotTimes = hasSource
    ? slots.map((s) => s.time)
    : (isDemoMode() ? DEMO_SLOTS : [])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  return {
    slots,
    slotTimes,
    loading: Boolean(hasSource && loading),
    error,
    reload,
  }
}
