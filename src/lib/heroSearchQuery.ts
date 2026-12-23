export interface HeroCategory {
  value: string
  label: string
  disabled?: boolean
  hint?: string
}

export const HERO_CATEGORIES: HeroCategory[] = [
  { value: 'all', label: 'Все' },
  { value: 'pool', label: 'Бассейны' },
  { value: 'poker', label: 'Покер' },
  { value: 'loft', label: 'Лофты', disabled: true, hint: 'скоро' },
  { value: 'meeting', label: 'Картинг', disabled: true, hint: 'скоро' },
  { value: 'hotel', label: 'Отели', disabled: true, hint: 'скоро' },
]

export function todayIso(now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function uniquePoolCities(cities: Array<string | null | undefined>) {
  return [...new Set(cities.map((city) => city?.trim() ?? '').filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'ru'))
}

/** Живые категории ведут в каталог. Disabled в query не попадают. */
export function heroCatalogPath(category: string, city: string, date: string) {
  if (category !== 'all' && category !== 'pool' && category !== 'poker') return null
  const params = new URLSearchParams()
  if (category === 'pool' || category === 'poker') params.set('type', category)
  if (city) params.set('city', city)
  if (city && category !== 'poker') params.set('poolCity', city)
  if (city && category === 'poker') params.set('pokerCity', city)
  if (date) params.set('date', date)
  return `/catalog/?${params.toString()}`
}
