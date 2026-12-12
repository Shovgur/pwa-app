import { describe, expect, it } from 'vitest'
import { parseLoftTimeSlot } from './parseLoftTimeSlot'

describe('parseLoftTimeSlot', () => {
  it('parses 20:00–22:00 (en dash)', () => {
    expect(parseLoftTimeSlot('20:00–22:00')).toEqual({
      time: '20:00',
      durationMinutes: 120,
    })
  })

  it('parses overnight 22:00–00:00', () => {
    expect(parseLoftTimeSlot('22:00–00:00')).toEqual({
      time: '22:00',
      durationMinutes: 120,
    })
  })

  it('parses 12:00–16:00', () => {
    expect(parseLoftTimeSlot('12:00–16:00')).toEqual({
      time: '12:00',
      durationMinutes: 240,
    })
  })

  it('parses hyphen and em dash', () => {
    expect(parseLoftTimeSlot('20:00-22:00')?.durationMinutes).toBe(120)
    expect(parseLoftTimeSlot('20:00—22:00')?.time).toBe('20:00')
  })

  it('returns null for garbage', () => {
    expect(parseLoftTimeSlot('')).toBeNull()
    expect(parseLoftTimeSlot('evening')).toBeNull()
  })
})
