import type { Court } from '../contexts/BookingContext'
import type { PokerClub } from './pokerApi'
import { poolImage, poolPriceLabel } from './poolVisuals'
import type { PoolComplex } from './poolsApi'

export type CabinetKind = 'pool' | 'poker' | 'sport'

export interface CabinetItem {
  id: string
  kind: CabinetKind
  to: string
  title: string
  location: string
  priceText: string
  priceUnit: string
  gradient: string
  image?: string
  imageFit: 'cover' | 'contain'
  badge: string
  ref: string
  city: string
  lat: number | null
  lng: number | null
  court?: Court
}

export function parseSheetParam(value: string | null): { kind: 'pool' | 'poker'; id: string } | null {
  const match = /^(pool|poker):([^?#]+)$/.exec(String(value || '').trim())
  if (!match) return null
  const id = decodeURIComponent(match[2]).trim()
  if (!id) return null
  return { kind: match[1] as 'pool' | 'poker', id }
}

export interface CabinetChip {
  id: 'all' | 'pool' | 'poker'
  label: string
}

export function isTestPool(name: string) {
  const key = name.trim().toLowerCase().replace(/ё/g, 'е').replace(/^бассейн\s+/, '')
  return key === 'тест'
}

function coord(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return null
  return value
}

const POKER_GRADIENT = 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)'
const POOL_GRADIENT = 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)'

function countLabel(name: string, count: number) {
  return count > 0 ? `${name} · ${count}` : name
}

export function isDuplicateCatalogCourt(court: Court) {
  return court.venueType === 'poker'
    || court.venueType === 'pool'
    || court.sport === 'Покер'
    || court.sport === 'Бассейн'
}

export function buildCabinetItems(input: {
  pools: PoolComplex[]
  clubs: PokerClub[]
  partnerCourts?: Court[]
}): CabinetItem[] {
  void input.partnerCourts
  const poker: CabinetItem[] = input.clubs.map((club) => ({
    id: `poker:${club.id}`,
    kind: 'poker',
    to: `/poker/${club.id}/`,
    title: club.name,
    location: club.city ? `${club.address} · ${club.city}` : club.address,
    priceText: 'Запись',
    priceUnit: '',
    gradient: POKER_GRADIENT,
    image: club.logoUrl || undefined,
    imageFit: 'contain',
    badge: 'Покер',
    ref: club.id,
    city: club.city || 'Другое',
    lat: coord(club.lat),
    lng: coord(club.lon),
  }))

  const pools: CabinetItem[] = input.pools.filter((pool) => !isTestPool(pool.name)).map((pool) => {
    const price = poolPriceLabel(pool)
    return {
      id: `pool:${pool.code}`,
      kind: 'pool',
      to: `/pools/${pool.code}/`,
      title: pool.name,
      location: pool.city ? `${pool.address} · ${pool.city}` : pool.address,
      priceText: (price || 'Смотрим цену…').replace(/\u00a0/g, ' '),
      priceUnit: price ? '/визит' : '',
      gradient: POOL_GRADIENT,
      image: poolImage(pool) || undefined,
      imageFit: 'cover',
      badge: 'Бассейн',
      ref: pool.code,
      city: pool.city || 'Другое',
      lat: coord(pool.lat),
      lng: coord(pool.lon),
    }
  })

  return [...poker, ...pools]
}

export function cabinetChips(items: CabinetItem[]): CabinetChip[] {
  const live = items.filter((item) => item.kind === 'pool' || item.kind === 'poker')
  const pools = items.filter((item) => item.kind === 'pool').length
  const poker = items.filter((item) => item.kind === 'poker').length
  return [
    { id: 'all', label: countLabel('Все', live.length) },
    { id: 'pool', label: countLabel('Бассейны', pools) },
    { id: 'poker', label: countLabel('Покер', poker) },
  ]
}

export function filterCabinetItems(items: CabinetItem[], chip: CabinetChip['id'], query: string) {
  const q = query.trim().toLowerCase()
  return items.filter((item) => {
    if (chip === 'pool' && item.kind !== 'pool') return false
    if (chip === 'poker' && item.kind !== 'poker') return false
    if (chip === 'all' && item.kind === 'sport') return false
    if (!q) return true
    return item.title.toLowerCase().includes(q) || item.location.toLowerCase().includes(q) || item.badge.toLowerCase().includes(q)
  })
}

export function popularCabinetItems(items: CabinetItem[], limit = 6) {
  return items.filter((item) => item.kind === 'pool' || item.kind === 'poker').slice(0, limit)
}
