import { ruPlural } from '../utils/ruPlural'

export interface ShowcaseCard {
  comingSoon: boolean
  to?: string
  badge: string
  title: string
  location: string
  price: string
  pricePrefix?: string
  description: string
  gradient: string
  image?: string
  imageFit?: 'cover' | 'contain'
}

/** Партнёры на старте: бассейны (витрина) и Friendly Poker. */
export const LAUNCH_PARTNERS_COUNT = 2

export function poolCountWord(count: number) {
  return ruPlural(count, 'бассейн', 'бассейна', 'бассейнов')
}

export function pokerClubCountWord(count: number) {
  return ruPlural(count, 'покер-клуб', 'покер-клуба', 'покер-клубов')
}

export function poolCountCaption(count: number, pokerClubs = 0) {
  const clubs = pokerClubs > 0 ? ` и ${pokerClubs} ${pokerClubCountWord(pokerClubs)}` : ''
  return `${count} ${poolCountWord(count)}${clubs} · лофты и залы скоро`
}

const POOL_FALLBACK_DESCRIPTION = 'Каталог бассейнов с живым расписанием сеансов: выберите время и оплатите онлайн.'
const POKER_FALLBACK_DESCRIPTION = 'Спортивный покер без денежных ставок, профессиональные дилеры и турниры каждый день. Запись и взнос — онлайн.'
const KARTING_TEASER = 'Онлайн-запись на заезды без звонков и переписок. Следите за обновлениями — запуск уже скоро.'

function cleanText(value: string | null | undefined) {
  return (value ?? '').replace(/\s+/g, ' ').trim()
}

export function poolCardDescription(pool: {
  durationMinutes?: number | null
} | null) {
  if (!pool) return POOL_FALLBACK_DESCRIPTION
  const minutes = Number(pool.durationMinutes)
  return Number.isFinite(minutes) && minutes > 0
    ? `Сеансы по ${Math.round(minutes)} мин с живым расписанием: выберите время и оплатите онлайн.`
    : 'Живое расписание сеансов: выберите время и оплатите онлайн.'
}

/** Бэк кладёт в description график работы клуба («С 14:00 до 02:00, ежедневно») — это не описание. */
export function looksLikeOpeningHours(text: string) {
  const t = cleanText(text)
  if (!t) return false
  if (/^(ежедневно|круглосуточно)/i.test(t)) return true
  return t.length <= 80 && /\d{1,2}[:.]\d{2}/.test(t)
}

export function pokerCardDescription(club: {
  description?: string | null
} | null) {
  const own = cleanText(club?.description)
  if (own && !looksLikeOpeningHours(own)) return own
  return POKER_FALLBACK_DESCRIPTION
}

export function buildPartnerShowcase(pool: {
  code: string
  name: string
  city: string
  price: string
  image?: string
  durationMinutes?: number | null
} | null, poker: {
  id: string
  name: string
  city: string
  image?: string
  description?: string | null
} | null = null): ShowcaseCard[] {
  return [
    {
      comingSoon: false,
      to: pool ? `/pools/${pool.code}/` : '/catalog/?type=pool',
      badge: '🏊 Бассейн',
      title: pool?.name || 'Бассейны',
      location: pool?.city || 'Живое расписание',
      price: pool?.price || '',
      description: poolCardDescription(pool),
      gradient: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
      image: pool?.image,
    },
    {
      comingSoon: false,
      to: poker ? `/poker/${poker.id}/` : '/catalog/?type=poker',
      badge: '♠ Покер',
      title: poker?.name || 'Покер-клубы',
      location: poker?.city || 'Турниры Friendly Poker',
      price: 'Запись',
      pricePrefix: '',
      description: pokerCardDescription(poker),
      gradient: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
      image: poker?.image,
      imageFit: 'contain',
    },
    {
      comingSoon: true,
      badge: 'Картинг',
      title: 'Картинг',
      location: 'Скоро на BookinGo',
      price: '',
      description: KARTING_TEASER,
      gradient: 'linear-gradient(145deg, #1e1b4b 0%, #312e81 100%)',
    },
  ]
}
