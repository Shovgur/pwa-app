import { API_BASE } from '../config/api'
import { getPartnerToken } from '../contexts/PartnerAuthContext'
import type { VenueKind } from './partnerCrm'
import { VENUE_KIND_LABEL } from './partnerCrm'

export type { VenueKind }
export { VENUE_KIND_LABEL }

export const VENUE_KIND_OPTIONS: { value: VenueKind; label: string }[] = (
  Object.entries(VENUE_KIND_LABEL) as [VenueKind, string][]
).map(([value, label]) => ({ value, label }))

export type ExtraBilling = 'per_booking' | 'per_hour' | 'per_person'

export interface VenuePhoto {
  id: string
  url: string
  isCover: boolean
}

export interface VenueTimePriceRule {
  id: string
  label: string
  timeFrom: string
  timeTo: string
  pricePerHour: number
}

export interface VenueDurationRule {
  id: string
  hours: number
  price: number
  label: string
}

export interface VenueExtraService {
  id: string
  name: string
  description: string
  price: number
  billing: ExtraBilling
}

export interface PartnerVenue {
  id: string
  name: string
  venueKind: VenueKind
  city: string
  address: string
  description: string
  photos: VenuePhoto[]
  basePricePerHour: number
  /** Минимальная цена — для обратной совместимости и карточек */
  pricePerHour: number
  timePriceRules: VenueTimePriceRule[]
  durationRules: VenueDurationRule[]
  extraServices: VenueExtraService[]
  amenities: string[]
  isActive: boolean
  bookingsCount: number
  createdAt: string
  lat?: number | null
  lng?: number | null
  sportType?: string | null
  /** Сотрудник, который ведёт эту точку */
  managedByStaffId?: string | null
  managedByName?: string | null
  /** Можно ли текущему пользователю редактировать */
  canEdit?: boolean
  /** Активные акции (для публичного каталога / кабинета) */
  promotions?: VenuePromotionSummary[]
  /** Агрегат публичных отзывов (Stage 1+); null пока нет published */
  ratingAvg?: number | null
  ratingCount?: number
}

export interface VenuePromotionSummary {
  id: string
  title: string
  promoType: string
  discountLabel: string
  isFeatured: boolean
}

export interface CreateVenuePayload {
  name: string
  venueKind: VenueKind
  sportType?: string | null
  city: string
  address: string
  description: string
  photos: VenuePhoto[]
  basePricePerHour: number
  timePriceRules: VenueTimePriceRule[]
  durationRules: VenueDurationRule[]
  extraServices: VenueExtraService[]
  amenities: string[]
  lat?: number | null
  lng?: number | null
}

async function partnerRequest<T>(
  path: string,
  options: RequestInit = {},
  emptyOn404 = false,
): Promise<T> {
  const token = getPartnerToken()
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string> | undefined),
    },
  })

  if (emptyOn404 && res.status === 404) {
    if (path.includes('/venues')) return { venues: [] } as T
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>

  if (!res.ok) {
    const raw = (data.message ?? data.error) as string | undefined
    if (res.status === 404) {
      throw new Error(
        raw ?? `Эндпоинт ${path} не найден на сервере. Обновите и перезапустите бэкенд.`,
      )
    }
    throw new Error(raw ?? `Ошибка ${res.status}`)
  }

  return data as T
}

export function fetchPartnerVenues(): Promise<PartnerVenue[]> {
  return partnerRequest<{ venues: PartnerVenue[] }>('/partner/venues')
    .then(r => r.venues)
}

export function createPartnerVenue(payload: CreateVenuePayload): Promise<PartnerVenue> {
  return partnerRequest<{ venue: PartnerVenue }>('/partner/venues', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).then(r => r.venue)
}

export function setPartnerVenueActive(id: string, isActive: boolean): Promise<PartnerVenue> {
  return partnerRequest<{ venue: PartnerVenue }>(`/partner/venues/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  }).then(r => r.venue)
}

export function updatePartnerVenue(id: string, payload: CreateVenuePayload): Promise<PartnerVenue> {
  return partnerRequest<{ venue: PartnerVenue }>(`/partner/venues/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  }).then(r => r.venue)
}

export function deletePartnerVenue(id: string): Promise<void> {
  return partnerRequest<unknown>(`/partner/venues/${id}`, { method: 'DELETE' }).then(() => undefined)
}

/** Владелец назначает / снимает менеджера с площадки. */
export function assignPartnerVenueManager(
  venueId: string,
  managedByStaffId: string | null,
): Promise<PartnerVenue> {
  return partnerRequest<{ venue: PartnerVenue }>(`/partner/venues/${venueId}/manager`, {
    method: 'PATCH',
    body: JSON.stringify({ managedByStaffId }),
  }).then(r => r.venue)
}
