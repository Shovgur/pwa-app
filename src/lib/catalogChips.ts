export type CatalogChipId = 'promo' | 'all' | 'pool' | 'poker' | 'sport' | 'loft'
export type CatalogType = 'all' | 'pool' | 'poker'

export interface CatalogChip {
  id: CatalogChipId
  emoji: string
  label: string
  disabled?: boolean
}

export function buildCatalogChips(counts: { all: number; pool: number; poker: number; promo: number }): CatalogChip[] {
  const countLabel = (name: string, count: number) => (count > 0 ? `${name} · ${count}` : name)
  return [
    { id: 'all', emoji: '✨', label: countLabel('Все', counts.all) },
    { id: 'pool', emoji: '🏊', label: countLabel('Бассейны', counts.pool) },
    { id: 'poker', emoji: '♠', label: countLabel('Покер', counts.poker) },
    { id: 'sport', emoji: '🏁', label: 'Картинги · скоро', disabled: true },
    { id: 'loft', emoji: '🏢', label: 'Лофты · скоро', disabled: true },
  ]
}

export function catalogSeoCopy(type: CatalogType) {
  if (type === 'poker') {
    return {
      heading: 'Покер',
      tab: 'Покер',
      description: 'Турниры Friendly Poker. Запись и оплата на BookinGo.',
      kicker: 'Клубы Friendly Poker. Запись на турнир — на BookinGo. Без денежных ставок.',
    }
  }
  if (type === 'pool') {
    return {
      heading: 'Бассейны',
      tab: 'Каталог бассейнов',
      description: 'Живое расписание бассейнов. Лофты и залы скоро появятся на BookinGo.',
      kicker: 'Бассейны с живым расписанием. Лофты и залы — скоро',
    }
  }
  return {
    heading: 'Все площадки',
    tab: 'Каталог площадок',
    description: 'Бассейны и покер-клубы. Лофты и залы скоро появятся на BookinGo.',
    kicker: 'Бассейны с живым расписанием. Лофты и залы — скоро',
  }
}

/** Картинг и лофт ещё не продаются — такой type не должен опустошать сетку. */
export function catalogTypeFromParam(type: string | null): CatalogType {
  if (type === 'pool' || type === 'poker') return type
  return 'all'
}

/** Поиск меняет только q. Категорию sport/loft он не включает. */
export function withCatalogQuery(current: URLSearchParams, query: string) {
  const next = new URLSearchParams(current)
  const q = query.trim()
  if (q) next.set('q', q)
  else next.delete('q')
  return next
}

/** Город из поиска на главной. Площадки без явного city ищем по подписи «Город · адрес». */
export function catalogItemMatchesCity(item: { city?: string; location: string }, city: string) {
  const wanted = city.trim().toLowerCase()
  if (!wanted) return true
  const own = item.city?.trim().toLowerCase()
  if (own) return own === wanted
  return item.location.toLowerCase().includes(wanted)
}

export interface CatalogEmptyContext {
  filter: CatalogType
  city: string
  poolCity: string
  pokerCity: string
  search: string
  promosOnly: boolean
}

/** Пустой каталог: чаще всего человек искал город, где у нас ещё нет площадок. */
export function catalogEmptyMessage(ctx: CatalogEmptyContext) {
  const query = ctx.search.trim()
  const cityFiltered =
    (ctx.filter === 'all' && Boolean(ctx.city))
    || (ctx.filter === 'pool' && ctx.poolCity !== 'all')
    || (ctx.filter === 'poker' && ctx.pokerCity !== 'all')
  if (cityFiltered && !query) {
    return 'В этом городе пока нет площадок. Выберите другой город или посмотрите весь каталог.'
  }
  if (query) {
    return `По запросу «${query}» ничего не найдено. Если вы искали город — в нём пока нет площадок. Попробуйте другой запрос или посмотрите весь каталог.`
  }
  if (ctx.promosOnly) return 'Площадок с акциями пока нет. Посмотрите весь каталог.'
  return 'Нет площадок в этой категории. Посмотрите весь каталог.'
}
