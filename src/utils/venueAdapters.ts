import type { CSSProperties } from 'react'
import type { VenueCardProps } from '../components/ui/VenueCard'
import type { Court } from '../contexts/BookingContext'
import type { PartnerVenue, VenueKind } from '../lib/partnerVenues'
import { VENUE_KIND_LABEL } from '../lib/partnerVenues'
import { getSportById, sportLabel } from '../data/sportTypes'
import { venueMinPricePerHour, venuePriceSummary } from './venuePrice'

const KIND_GRADIENT: Record<VenueKind, string> = {
  sport:   'linear-gradient(135deg, #064e3b 0%, #15803d 100%)',
  pool:    'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
  loft:    'linear-gradient(135deg, #7c2d12 0%, #f97316 100%)',
  meeting: 'linear-gradient(135deg, #581c87 0%, #a855f7 100%)',
  poker: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
}

const KIND_EMOJI: Record<VenueKind, string> = {
  sport: '🏅',
  pool: '🏊',
  loft: '🏢',
  meeting: '💼',
  poker: '♠',
}

const KIND_COLOR: Record<VenueKind, string> = {
  sport: '#22c55e',
  pool: '#0ea5e9',
  loft: '#f97316',
  meeting: '#a855f7',
  poker: '#2E5FFF',
}

const KIND_SPORT_LABEL: Record<VenueKind, string> = {
  sport: 'Спорт',
  pool: 'Бассейн',
  loft: 'Лофт',
  meeting: 'Переговорная',
  poker: 'Покер',
}

export function resolveVenueImageUrl(url?: string): string | undefined {
  if (!url) return undefined
  if (url.startsWith('http') || url.startsWith('data:')) return url
  return url.startsWith('/') ? url : `/${url}`
}

export function venueCoverImage(venue: PartnerVenue): string | undefined {
  const cover = venue.photos.find(p => p.isCover) ?? venue.photos[0]
  return resolveVenueImageUrl(cover?.url)
}

export function partnerVenueCatalogType(kind: VenueKind): 'sport' | 'loft' | 'pool' | 'meeting' | 'poker' {
  return kind
}

export function partnerVenueBadge(venue: PartnerVenue): string {
  if (venue.venueKind === 'sport' && venue.sportType) {
    return sportLabel(venue.sportType)
  }
  return VENUE_KIND_LABEL[venue.venueKind]
}

export function partnerVenueToVenueCard(venue: PartnerVenue, delay = 0): VenueCardProps & {
  type: ReturnType<typeof partnerVenueCatalogType>
  sportTypeId?: string | null
  hasPromo?: boolean
} {
  const minPrice = venueMinPricePerHour(venue)
  const image = venueCoverImage(venue)
  const desc = venue.description.trim()
  const activePromo = (venue.promotions ?? []).find(p => p.isFeatured) ?? (venue.promotions ?? [])[0]
  return {
    to: `/venue/${venue.id}`,
    badge: partnerVenueBadge(venue),
    title: venue.name,
    location: `${venue.city} · ${venue.address}`,
    description: desc.length > 90 ? `${desc.slice(0, 90)}…` : desc,
    price: minPrice > 0 ? `${minPrice.toLocaleString('ru-RU')} ₽/час` : venuePriceSummary(venue),
    rating: (venue.ratingCount ?? 0) > 0 && venue.ratingAvg != null ? venue.ratingAvg : null,
    reviews: venue.ratingCount ?? 0,
    gradient: KIND_GRADIENT[venue.venueKind],
    image,
    delay,
    type: partnerVenueCatalogType(venue.venueKind),
    sportTypeId: venue.venueKind === 'sport' ? venue.sportType ?? null : null,
    promoBadge: activePromo?.discountLabel ?? null,
    hasPromo: (venue.promotions?.length ?? 0) > 0,
  }
}

export function partnerVenueCourtId(dbId: string): number {
  const n = parseInt(dbId, 10)
  if (Number.isFinite(n) && String(n) === dbId) return 60_000 + n
  let h = 0
  for (let i = 0; i < dbId.length; i++) h = (h * 31 + dbId.charCodeAt(i)) >>> 0
  return 70_000 + (h % 20_000)
}

export function courtPhotoStyle(court: Court, index = 0): CSSProperties {
  const photo = index === 0 && court.coverImage ? court.coverImage : court.photos[index]
  if (!photo) return {}
  if (photo.startsWith('http') || photo.startsWith('/') || photo.startsWith('data:')) {
    return { backgroundImage: `url(${photo})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  }
  return { background: photo }
}

export function courtCardBannerStyle(court: Court): CSSProperties {
  return courtPhotoStyle(court, 0)
}

export function courtMediaUrl(court: Court, index = 0): string | undefined {
  const photo = index === 0 && court.coverImage ? court.coverImage : court.photos[index]
  if (!photo) return undefined
  if (photo.startsWith('http') || photo.startsWith('/') || photo.startsWith('data:')) return photo
  return undefined
}

export function partnerVenueToCourt(venue: PartnerVenue): Court {
  const image = venueCoverImage(venue)
  const photos = image
    ? [image, KIND_GRADIENT[venue.venueKind]]
    : [KIND_GRADIENT[venue.venueKind]]

  const sportDef = venue.venueKind === 'sport' && venue.sportType
    ? getSportById(venue.sportType)
    : undefined

  return {
    id: partnerVenueCourtId(venue.id),
    emoji: sportDef?.emoji ?? KIND_EMOJI[venue.venueKind],
    sport: sportDef?.label ?? KIND_SPORT_LABEL[venue.venueKind],
    name: venue.name,
    location: venue.city,
    address: venue.address,
    rating: (venue.ratingCount ?? 0) > 0 && venue.ratingAvg != null ? venue.ratingAvg : null,
    reviews: venue.ratingCount ?? 0,
    price: venueMinPricePerHour(venue) || venue.basePricePerHour,
    color: sportDef?.color ?? KIND_COLOR[venue.venueKind],
    available: true,
    distance: venue.city,
    amenities: venue.amenities,
    description: venue.description || `${venue.name} — площадка партнёра BookinGo.`,
    photos,
    slots: [],
    lat: venue.lat ?? undefined,
    lng: venue.lng ?? undefined,
    venueType: venue.venueKind === 'meeting' ? undefined : venue.venueKind,
    partnerVenueId: venue.id,
    coverImage: image,
    sportTypeId: venue.sportType ?? undefined,
  }
}
