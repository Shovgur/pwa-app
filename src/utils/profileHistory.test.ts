import { describe, expect, it } from 'vitest'
import { splitProfileHistory } from './profileHistory'

describe('splitProfileHistory', () => {
  it('сначала все предстоящие, ниже не больше пяти прошлых', () => {
    const bookings = [
      { id: 1, status: 'completed' },
      { id: 2, status: 'upcoming' },
      { id: 3, status: 'cancelled' },
      { id: 4, status: 'upcoming' },
      { id: 5, status: 'completed' },
      { id: 6, status: 'completed' },
      { id: 7, status: 'completed' },
      { id: 8, status: 'completed' },
      { id: 9, status: 'cancelled' },
    ]
    const { upcoming, past } = splitProfileHistory(bookings)
    expect(upcoming.map((item) => item.id)).toEqual([2, 4])
    expect(past).toHaveLength(5)
    expect(past.every((item) => item.status !== 'upcoming')).toBe(true)
    expect(past.map((item) => item.id)).toEqual([1, 3, 5, 6, 7])
  })
})
