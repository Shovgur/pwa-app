import { describe, expect, it } from 'vitest'
import type { Court } from '../contexts/BookingContext'
import {
  buildCabinetItems,
  cabinetChips,
  filterCabinetItems,
  popularCabinetItems,
} from './cabinetCatalog'
import type { PokerClub } from './pokerApi'
import type { PoolComplex } from './poolsApi'

const pool: PoolComplex = {
  code: 'arbat',
  name: 'Бассейн Арбат',
  city: 'Москва',
  address: 'Арбат, 1',
  durationMinutes: 45,
  priceFrom: 1500,
  image: 'https://example.test/pool.jpg',
  lat: null,
  lon: null,
  bookable: true,
  medCert: false,
}

const club: PokerClub = {
  id: 'club-1',
  name: 'Friendly Green Edition',
  city: 'Москва',
  address: 'ул. Серпуховский Вал, 3',
  phone: null,
  logoUrl: 'https://example.test/logo.png',
  description: '',
}

function court(partial: Partial<Court>): Court {
  return {
    id: 1,
    emoji: '♠',
    sport: 'Покер',
    name: 'Friendly Green Edition',
    location: 'Москва',
    address: 'ул. Серпуховский Вал, 3',
    rating: null,
    reviews: 0,
    price: 0,
    color: '#2E5FFF',
    available: true,
    distance: 'Москва',
    amenities: [],
    description: '',
    photos: [],
    slots: ['09:00', '20:00'],
    venueType: 'poker',
    ...partial,
  }
}

describe('cabinet catalog', () => {
  it('берёт бассейны и клубы живыми ссылками и не дублирует poker из venues', () => {
    const items = buildCabinetItems({
      pools: [pool],
      clubs: [club],
      partnerCourts: [
        court({}),
        court({
          id: 2,
          venueType: 'sport',
          sport: 'Теннис',
          name: 'Корт',
          price: 2000,
          partnerVenueId: '9',
        }),
      ],
    })
    expect(items.map((item) => item.id)).toEqual(['poker:club-1', 'pool:arbat'])
    expect(items[0]).toMatchObject({
      to: '/poker/club-1/',
      priceText: 'Запись',
      priceUnit: '',
      imageFit: 'contain',
      gradient: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
    })
    expect(items[1]).toMatchObject({
      to: '/pools/arbat/',
      priceText: '1 500 ₽',
      priceUnit: '/визит',
      imageFit: 'cover',
    })
    expect(items.map((item) => `${item.priceText}${item.priceUnit}`).join(' ')).not.toMatch(/0 ₽\/час/)
    expect(items.map((item) => item.priceUnit).join(' ')).not.toContain('/час')
  })

  it('чипы считают только живые бассейны и клубы', () => {
    const items = buildCabinetItems({
      pools: [pool, { ...pool, code: 'south', name: 'Юг' }],
      clubs: [club, { ...club, id: 'club-2', name: 'Самара' }],
      partnerCourts: [],
    })
    expect(cabinetChips(items).map((chip) => chip.label)).toEqual([
      'Все · 4',
      'Бассейны · 2',
      'Покер · 2',
    ])
    expect(filterCabinetItems(items, 'poker', '').map((item) => item.id)).toEqual(['poker:club-1', 'poker:club-2'])
    expect(popularCabinetItems(items, 6).every((item) => item.kind !== 'sport')).toBe(true)
  })
})
