/** Parse loft slot labels like "20:00–22:00" / "22:00-00:00" into API time + duration. */

const SLOT_RE = /^(\d{1,2}):(\d{2})\s*[–—-]\s*(\d{1,2}):(\d{2})$/

function toMinutes(h: number, m: number): number {
  return h * 60 + m
}

function padHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60) % 24
  const m = totalMinutes % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function parseLoftTimeSlot(slot: string): { time: string; durationMinutes: number } | null {
  const raw = String(slot || '').trim()
  if (!raw) return null

  // Already a single HH:MM start (no range)
  const single = raw.match(/^(\d{1,2}):(\d{2})$/)
  if (single) {
    const h = Number(single[1])
    const m = Number(single[2])
    if (h > 23 || m > 59) return null
    return { time: padHHMM(toMinutes(h, m)), durationMinutes: 60 }
  }

  const m = raw.match(SLOT_RE)
  if (!m) return null
  const sh = Number(m[1])
  const sm = Number(m[2])
  const eh = Number(m[3])
  const em = Number(m[4])
  if ([sh, eh].some((x) => x > 23) || [sm, em].some((x) => x > 59)) return null

  const start = toMinutes(sh, sm)
  let end = toMinutes(eh, em)
  if (end <= start) end += 24 * 60
  const durationMinutes = end - start
  if (durationMinutes <= 0 || durationMinutes > 24 * 60) return null

  return { time: padHHMM(start), durationMinutes }
}
