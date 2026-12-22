import { describe, expect, it } from 'vitest'
import { heroCatalogPath, todayIso, uniquePoolCities } from './heroSearchQuery'

describe('hero search query', () => {
  it('дата по умолчанию — сегодня, не 10 июня 2026', () => {
    const now = new Date(2026, 11, 2)
    expect(todayIso(now)).toBe('2026-12-02')
    expect(todayIso(now)).not.toBe('2026-06-10')
  })

  it('disabled категория не попадает в query, рабочие ведут на бассейны', () => {
    expect(heroCatalogPath('loft', 'Москва', '2026-12-02')).toBeNull()
    expect(heroCatalogPath('hotel', 'Москва', '2026-12-02')).toBeNull()
    const path = heroCatalogPath('all', 'Омск', '2026-12-02')
    expect(path).toContain('/catalog/?')
    expect(path).not.toContain('type=pool')
    expect(path).toContain('city=')
    expect(heroCatalogPath('poker', 'Москва', '2026-12-02')).toContain('type=poker')
    expect(heroCatalogPath('poker', 'Самара', '2026-12-02')).toContain('pokerCity=')
    expect(heroCatalogPath('poker', 'Самара', '2026-12-02')).not.toContain('poolCity=')
    expect(path).not.toContain('type=loft')
    expect(path).not.toContain('type=sport')
  })

  it('города берутся из списка, без захардкоженного набора', () => {
    expect(uniquePoolCities([' Москва ', 'Омск', 'Москва', ''])).toEqual(['Москва', 'Омск'])
  })
})
