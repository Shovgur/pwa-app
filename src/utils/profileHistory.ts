export interface ProfileHistoryItem {
  status: string
}

/** Предстоящие целиком, затем не больше пяти прошлых (завершённые и отменённые). */
export function splitProfileHistory<T extends ProfileHistoryItem>(bookings: T[]): {
  upcoming: T[]
  past: T[]
} {
  const upcoming = bookings.filter((booking) => booking.status === 'upcoming')
  const past = bookings.filter((booking) => booking.status !== 'upcoming').slice(0, 5)
  return { upcoming, past }
}
