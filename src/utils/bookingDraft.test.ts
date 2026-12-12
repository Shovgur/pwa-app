import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BOOKING_DRAFT_KEY,
  BOOKING_DRAFT_TTL_MS,
  clearBookingDraft,
  loadBookingDraft,
  saveBookingDraft,
  stashBookingBeforeAuth,
} from './bookingDraft'

describe('bookingDraft', () => {
  afterEach(() => {
    clearBookingDraft()
    sessionStorage.clear()
    vi.useRealTimers()
  })

  it('сохраняет и загружает черновик для venueId', () => {
    saveBookingDraft({
      venueId: '42',
      dateIso: '2026-11-10',
      slot: '14:00',
      durationMinutes: 60,
    })
    expect(loadBookingDraft('42')?.slot).toBe('14:00')
    expect(loadBookingDraft('99')).toBeNull()
  })

  it('битый JSON → null и чистит ключ', () => {
    sessionStorage.setItem(BOOKING_DRAFT_KEY, '{not-json')
    expect(loadBookingDraft('42')).toBeNull()
    expect(sessionStorage.getItem(BOOKING_DRAFT_KEY)).toBeNull()
  })

  it('истекает после TTL 30 мин', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-06T12:00:00Z'))
    saveBookingDraft({
      venueId: '1',
      dateIso: '2026-11-06',
      slot: '10:00',
      durationMinutes: 60,
    })
    vi.setSystemTime(new Date(Date.now() + BOOKING_DRAFT_TTL_MS + 1000))
    expect(loadBookingDraft('1')).toBeNull()
  })

  it('stashBookingBeforeAuth пишет draft и auth_return', () => {
    stashBookingBeforeAuth({
      venueId: '5',
      dateIso: '2026-11-07',
      slot: '18:00',
      durationMinutes: 60,
      returnPath: '/venue/5',
    })
    expect(loadBookingDraft('5')?.dateIso).toBe('2026-11-07')
    expect(sessionStorage.getItem('bookingo:auth_return')).toBe('/venue/5')
  })

  it('взрослые и дети необязательны и не ломают старый черновик', () => {
    saveBookingDraft({
      venueId: 'pool',
      dateIso: '2026-12-04',
      slot: '2026-12-04T11:00:00',
      durationMinutes: 45,
      adults: 2,
      kids: 1,
    })
    expect(loadBookingDraft('pool')).toMatchObject({ adults: 2, kids: 1, slot: '2026-12-04T11:00:00' })
    sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify({
      v: 1,
      venueId: 'old',
      dateIso: '2026-12-04',
      slot: '10:00',
      durationMinutes: 60,
      savedAt: Date.now(),
    }))
    expect(loadBookingDraft('old')?.slot).toBe('10:00')
    expect(loadBookingDraft('old')?.adults).toBeUndefined()
  })
})
