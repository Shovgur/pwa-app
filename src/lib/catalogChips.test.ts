import { describe, expect, it } from 'vitest'
import {
  buildCatalogChips,
  catalogEmptyMessage,
  catalogItemMatchesCity,
  catalogSeoCopy,
  catalogTypeFromParam,
  withCatalogQuery,
} from './catalogChips'

describe('catalog chips', () => {
  it('акций нет, нули не пишутся, картинги и лофт скоро', () => {
    const chips = buildCatalogChips({ all: 99, pool: 95, poker: 4, promo: 0 })
    expect(chips.map((chip) => chip.id)).toEqual(['all', 'pool', 'poker', 'sport', 'loft'])
    expect(chips.find((chip) => chip.id === 'poker')?.label).toBe('Покер · 4')
    expect(chips.map((chip) => chip.label).join(' ')).not.toContain('Акции')
    expect(chips.map((chip) => chip.label).join(' ')).not.toContain('· 0')
    expect(chips.find((chip) => chip.id === 'sport')).toMatchObject({ disabled: true, label: 'Картинги · скоро' })
    expect(chips.find((chip) => chip.id === 'loft')?.disabled).toBe(true)
  })

  it('sport и loft из адреса не становятся фильтром', () => {
    expect(catalogTypeFromParam('sport')).toBe('all')
    expect(catalogTypeFromParam('loft')).toBe('all')
    expect(catalogTypeFromParam('pool')).toBe('pool')
    expect(catalogTypeFromParam('poker')).toBe('poker')
    expect(catalogSeoCopy('poker').tab).toBe('Покер')
    expect(catalogSeoCopy('poker').tab).not.toMatch(/бассейн/i)
    expect(catalogSeoCopy('pool').tab).toBe('Каталог бассейнов')
  })

  it('поиск не ставит type=sport', () => {
    const next = withCatalogQuery(new URLSearchParams('type=pool'), 'арб')
    expect(next.get('q')).toBe('арб')
    expect(next.get('type')).toBe('pool')
    expect(next.get('type')).not.toBe('sport')
    const fromAll = withCatalogQuery(new URLSearchParams(), 'моск')
    expect(fromAll.get('type')).toBeNull()
    expect(fromAll.has('sport')).toBe(false)
  })
})

describe('catalogItemMatchesCity', () => {
  it('сравнивает city без учёта регистра и пробелов', () => {
    expect(catalogItemMatchesCity({ city: 'Москва', location: 'ул. А · Москва' }, ' москва ')).toBe(true)
    expect(catalogItemMatchesCity({ city: 'Самара', location: 'ул. Б · Самара' }, 'Москва')).toBe(false)
  })

  it('без city ищет город в подписи площадки', () => {
    expect(catalogItemMatchesCity({ location: 'Москва · Арбат, 1' }, 'Москва')).toBe(true)
    expect(catalogItemMatchesCity({ location: 'Тула · Ленина, 1' }, 'Москва')).toBe(false)
  })

  it('пустой город ничего не отфильтровывает', () => {
    expect(catalogItemMatchesCity({ city: 'Самара', location: '' }, '  ')).toBe(true)
  })
})

describe('catalogEmptyMessage', () => {
  const base = { filter: 'all' as const, city: '', poolCity: 'all', pokerCity: 'all', search: '', promosOnly: false }

  it('выбранный город без площадок', () => {
    expect(catalogEmptyMessage({ ...base, city: 'Санкт-Петербург' })).toMatch(/^В этом городе пока нет площадок/)
    expect(catalogEmptyMessage({ ...base, filter: 'pool', poolCity: 'Тула' })).toMatch(/^В этом городе пока нет площадок/)
  })

  it('поиск без результатов подсказывает про город', () => {
    expect(catalogEmptyMessage({ ...base, search: 'Санкт-Петербург' })).toMatch(/в нём пока нет площадок/)
  })

  it('без фильтров — общее сообщение', () => {
    expect(catalogEmptyMessage(base)).toMatch(/^Нет площадок в этой категории/)
  })
})
