import { describe, expect, it } from 'vitest'
import {
  formatBuyIn,
  formatPokerMoney,
  formatPokerSeats,
  formatPokerStack,
  formatPokerWhen,
  defaultPokerDay,
  groupPokerTournaments,
  mapSearchQuery,
  pokerNeedsPay,
  type PokerTournament,
} from './pokerApi'

const sample: PokerTournament = {
  id: 'tour-1',
  name: 'Classic Knockout',
  startTime: '2026-12-07T19:10:00+03:00',
  registrationEnd: '2026-12-07T22:10:00+03:00',
  entryFee: 1000,
  reentryFee: 1000,
  startingStack: 30000,
  description: 'Идеальный формат',
  maxParticipants: 45,
  occupied: 11,
  seatsLeft: 34,
  freeroll: false,
  bookable: true,
  reason: '',
  registeredOnSite: 11,
}

describe('poker formatters', () => {
  it('keeps Moscow clock from the ISO string and groups by date', () => {
    const when = formatPokerWhen(sample.startTime)
    expect(when.time).toBe('19:10')
    expect(when.monthDay).toMatch(/7 декабря/)
    expect(formatPokerMoney(1000)).toBe('1 000 ₽')
    expect(formatPokerStack(30000)).toBe('30 000')
    expect(formatBuyIn(0)).toBe('Фриролл')
    const groups = groupPokerTournaments([
      sample,
      { ...sample, id: 'tour-2', startTime: '2026-12-08T19:10:00+03:00' },
      { ...sample, id: 'tour-3', startTime: '2026-12-07T21:00:00+03:00' },
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0].items.map((item) => item.id)).toEqual(['tour-1', 'tour-3'])
    expect(defaultPokerDay(groups)).toBe('2026-12-07')
    expect(defaultPokerDay([
      { key: '2026-12-07', heading: '7 декабря', items: [{ ...sample, bookable: false }] },
      { key: '2026-12-08', heading: '8 декабря', items: [{ ...sample, id: 'tour-2', bookable: true }] },
    ])).toBe('2026-12-08')
  })

  it('shows one seats line from their registered count', () => {
    expect(formatPokerSeats(sample)).toBe('Записано 11 из 45 · свободно 34')
    const full: PokerTournament = {
      ...sample,
      occupied: 100,
      seatsLeft: 0,
      registeredOnSite: 100,
      maxParticipants: 2,
      bookable: false,
      reason: 'Мест нет',
    }
    expect(formatPokerSeats(full)).toBe('Мест нет')
  })

  it('builds a house query without the metro note', () => {
    expect(mapSearchQuery('ул. Серпуховский Вал, 3 (м. Тульская)', 'Москва')).toBe(
      'ул. Серпуховский Вал, 3, Москва',
    )
  })

  it('skips YooKassa when the club marks payRequired false', () => {
    expect(pokerNeedsPay(sample)).toBe(true)
    expect(pokerNeedsPay({ ...sample, freeroll: true })).toBe(false)
    expect(pokerNeedsPay({ ...sample, payRequired: false })).toBe(false)
  })
})
