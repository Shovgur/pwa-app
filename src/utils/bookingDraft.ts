import { rememberReturnPath } from './authReturn'

export const BOOKING_DRAFT_KEY = 'bookingo:booking_draft'
export const BOOKING_DRAFT_TTL_MS = 30 * 60 * 1000

export interface BookingDraft {
  v: 1
  venueId: string
  dateIso: string
  slot: string
  durationMinutes: number
  savedAt: number
  adults?: number
  kids?: number
  tournamentId?: string
}

function guestCount(value: unknown, min: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const count = Math.trunc(value)
  if (count < min || count > 10) return undefined
  return count
}

function isDraft(value: unknown): value is BookingDraft {
  if (!value || typeof value !== 'object') return false
  const d = value as Record<string, unknown>
  return (
    d.v === 1 &&
    typeof d.venueId === 'string' &&
    typeof d.dateIso === 'string' &&
    typeof d.slot === 'string' &&
    typeof d.durationMinutes === 'number' &&
    typeof d.savedAt === 'number'
  )
}

export function saveBookingDraft(draft: Omit<BookingDraft, 'v' | 'savedAt'> & { savedAt?: number }): void {
  const venueId = String(draft.venueId ?? '').trim()
  const dateIso = String(draft.dateIso ?? '').trim()
  const slot = String(draft.slot ?? '').trim()
  if (!venueId || !dateIso || !slot) return
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return

  const adults = guestCount(draft.adults, 1)
  const kids = guestCount(draft.kids, 0)
  const tournamentId = typeof draft.tournamentId === 'string' ? draft.tournamentId.trim() : ''
  const payload: BookingDraft = {
    v: 1,
    venueId,
    dateIso,
    slot,
    durationMinutes: Number.isFinite(draft.durationMinutes) && draft.durationMinutes > 0
      ? draft.durationMinutes
      : 60,
    savedAt: draft.savedAt ?? Date.now(),
    ...(adults != null ? { adults } : {}),
    ...(kids != null ? { kids } : {}),
    ...(tournamentId ? { tournamentId } : {}),
  }

  try {
    sessionStorage.setItem(BOOKING_DRAFT_KEY, JSON.stringify(payload))
  } catch {
    /* ignore */
  }
}

export function loadBookingDraft(venueId: string): BookingDraft | null {
  const id = String(venueId ?? '').trim()
  if (!id) return null
  try {
    const raw = sessionStorage.getItem(BOOKING_DRAFT_KEY)
    if (!raw) return null
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      sessionStorage.removeItem(BOOKING_DRAFT_KEY)
      return null
    }
    if (!isDraft(parsed)) {
      sessionStorage.removeItem(BOOKING_DRAFT_KEY)
      return null
    }
    if (parsed.venueId !== id) return null
    if (Date.now() - parsed.savedAt > BOOKING_DRAFT_TTL_MS) {
      sessionStorage.removeItem(BOOKING_DRAFT_KEY)
      return null
    }
    const adults = guestCount(parsed.adults, 1)
    const kids = guestCount(parsed.kids, 0)
    const tournamentId = typeof parsed.tournamentId === 'string' ? parsed.tournamentId : undefined
    return {
      v: 1,
      venueId: parsed.venueId,
      dateIso: parsed.dateIso,
      slot: parsed.slot,
      durationMinutes: parsed.durationMinutes,
      savedAt: parsed.savedAt,
      ...(adults != null ? { adults } : {}),
      ...(kids != null ? { kids } : {}),
      ...(tournamentId ? { tournamentId } : {}),
    }
  } catch {
    return null
  }
}

export function clearBookingDraft(): void {
  try {
    sessionStorage.removeItem(BOOKING_DRAFT_KEY)
  } catch {
    /* ignore */
  }
}

/** Черновик и путь возврата перед регистрацией или входом. */
export function stashBookingBeforeAuth(opts: {
  venueId: string
  dateIso: string
  slot: string
  durationMinutes: number
  returnPath: string
  adults?: number
  kids?: number
  tournamentId?: string
}): void {
  saveBookingDraft({
    venueId: opts.venueId,
    dateIso: opts.dateIso,
    slot: opts.slot,
    durationMinutes: opts.durationMinutes,
    adults: opts.adults,
    kids: opts.kids,
    tournamentId: opts.tournamentId,
  })
  rememberReturnPath(opts.returnPath)
}
