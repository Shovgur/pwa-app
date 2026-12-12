import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
} from '../utils/bookingDraft'
import { upcomingBookingDays } from '../utils/bookingDates'

/**
 * Контракт restore (как в PublicVenuePage):
 * 1) load draft
 * 2) найти день по dateIso
 * 3) если слот в slotTimes — select + banner ready, иначе slot_taken
 * 4) clear draft; не вызывать оплату
 */
function restoreSlot(opts: {
  venueId: string
  slotTimes: string[]
  slotsLoading: boolean
}) {
  if (opts.slotsLoading) return { banner: null as null | 'ready' | 'slot_taken', slot: null as string | null, pending: true }
  const draft = loadBookingDraft(opts.venueId)
  if (!draft) return { banner: null, slot: null, pending: false }
  const days = upcomingBookingDays()
  const dayIdx = days.findIndex((d) => d.iso === draft.dateIso)
  if (dayIdx < 0) {
    clearBookingDraft()
    return { banner: 'slot_taken' as const, slot: null, dayIdx: -1, pending: false }
  }
  if (opts.slotTimes.includes(draft.slot)) {
    clearBookingDraft()
    return { banner: 'ready' as const, slot: draft.slot, dayIdx, pending: false }
  }
  clearBookingDraft()
  return { banner: 'slot_taken' as const, slot: null, dayIdx, pending: false }
}

describe('PublicVenuePage restore contract', () => {
  afterEach(() => {
    clearBookingDraft()
    vi.useRealTimers()
  })

  it('восстанавливает слот когда он свободен', () => {
    const days = upcomingBookingDays()
    saveBookingDraft({
      venueId: 'v1',
      dateIso: days[0].iso,
      slot: '14:00',
      durationMinutes: 60,
    })
    const result = restoreSlot({ venueId: 'v1', slotTimes: ['12:00', '14:00'], slotsLoading: false })
    expect(result.banner).toBe('ready')
    expect(result.slot).toBe('14:00')
    expect(loadBookingDraft('v1')).toBeNull()
  })

  it('баннер slot_taken если слота нет', () => {
    const days = upcomingBookingDays()
    saveBookingDraft({
      venueId: 'v1',
      dateIso: days[0].iso,
      slot: '14:00',
      durationMinutes: 60,
    })
    const result = restoreSlot({ venueId: 'v1', slotTimes: ['12:00'], slotsLoading: false })
    expect(result.banner).toBe('slot_taken')
    expect(result.slot).toBeNull()
  })

  it('не применяет слот пока slotsLoading', () => {
    const days = upcomingBookingDays()
    saveBookingDraft({
      venueId: 'v1',
      dateIso: days[0].iso,
      slot: '14:00',
      durationMinutes: 60,
    })
    const result = restoreSlot({ venueId: 'v1', slotTimes: [], slotsLoading: true })
    expect(result.pending).toBe(true)
    expect(loadBookingDraft('v1')?.slot).toBe('14:00')
  })

  it('баннер slot_taken если дата ушла из окна дней', () => {
    saveBookingDraft({
      venueId: 'v1',
      dateIso: '2020-01-01',
      slot: '14:00',
      durationMinutes: 60,
    })
    const result = restoreSlot({ venueId: 'v1', slotTimes: ['14:00'], slotsLoading: false })
    expect(result.banner).toBe('slot_taken')
  })
})
