import { describe, expect, it } from 'vitest'
import { buildPartnerShowcase, looksLikeOpeningHours, poolCardDescription, pokerCardDescription, poolCountCaption } from './partnerShowcase'

describe('partner showcase', () => {
  it('ровно 3 карточки, скоро-карточки не ссылки на /loft', () => {
    const cards = buildPartnerShowcase({
      code: 'abc',
      name: 'Арбат',
      city: 'Москва',
      price: '650 ₽',
    })
    expect(cards).toHaveLength(3)
    expect(cards[0]).toMatchObject({ comingSoon: false, to: '/pools/abc/', title: 'Арбат' })
    expect(cards[1]).toMatchObject({
      comingSoon: false,
      title: 'Покер-клубы',
      to: '/catalog/?type=poker',
      price: 'Запись',
      gradient: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
    })
    expect(cards[2]).toMatchObject({ comingSoon: true, title: 'Картинг', badge: 'Картинг' })
    expect(JSON.stringify(cards)).not.toContain('Переговорная')
    expect(cards[1].to).toBe('/catalog/?type=poker')
    expect(cards[2].to).toBeUndefined()
    expect(JSON.stringify(cards)).not.toContain('/loft/')
    expect(poolCountCaption(95)).toBe('95 бассейнов · лофты и залы скоро')
    expect(poolCountCaption(94, 4)).toBe('94 бассейна и 4 покер-клуба · лофты и залы скоро')
    expect(poolCountCaption(1, 1)).toBe('1 бассейн и 1 покер-клуб · лофты и залы скоро')
    expect(poolCountCaption(21, 5)).toBe('21 бассейн и 5 покер-клубов · лофты и залы скоро')
  })

  it('у каждой карточки своё описание, без общей фразы «Запись и оплата на BookinGo»', () => {
    const cards = buildPartnerShowcase(
      { code: 'abc', name: 'Арбат', city: 'Москва', price: '650 ₽', durationMinutes: 45 },
      { id: 'c1', name: 'Friendly Green Edition', city: 'Москва' },
    )
    const texts = cards.map((c) => c.description)
    expect(new Set(texts).size).toBe(3)
    texts.forEach((t) => {
      expect(t.length).toBeGreaterThan(40)
      expect(t.length).toBeLessThanOrEqual(160)
      expect(t).not.toBe('Запись и оплата на BookinGo.')
      expect(t).not.toBe('Живое расписание сеансов. Оплата на BookinGo.')
    })
    expect(cards[0].description).toContain('45 мин')
    expect(cards[0].description).not.toMatch(/справк/i)
    expect(cards[2].description).toMatch(/заезд/)
  })

  it('описание бассейна зависит от данных площадки', () => {
    expect(poolCardDescription({ durationMinutes: 60 })).toBe('Сеансы по 60 мин с живым расписанием: выберите время и оплатите онлайн.')
    expect(poolCardDescription({ durationMinutes: 0 })).not.toContain('мин с')
    expect(poolCardDescription({ durationMinutes: 0 })).not.toMatch(/справк/i)
    expect(poolCardDescription(null)).toMatch(/бассейнов/)
  })

  it('описание покер-клуба берёт собственный текст клуба, но не график работы', () => {
    const base = { name: 'X', city: 'Москва' }
    expect(pokerCardDescription({ ...base, description: '  Свой   текст\nклуба, камерный зал ' })).toBe('Свой текст клуба, камерный зал')
    const fallback = pokerCardDescription(null)
    expect(fallback).toContain('Спортивный покер')
    expect(fallback).toContain('каждый день')
    expect(fallback.length).toBeGreaterThanOrEqual(100)
    expect(fallback.length).toBeLessThanOrEqual(140)
    for (const hours of ['С 14:00 до 02:00, ежедневно', 'Пн-Вс 10:00–22:00', 'Ежедневно', 'Круглосуточно', '', '   ']) {
      expect(pokerCardDescription({ ...base, description: hours })).toBe(fallback)
    }
  })

  it('looksLikeOpeningHours не режет настоящее описание со временем внутри длинного текста', () => {
    expect(looksLikeOpeningHours('С 14:00 до 02:00, ежедневно')).toBe(true)
    expect(looksLikeOpeningHours('Камерный клуб на семь столов, турниры стартуют в 19:10, работают профессиональные дилеры и есть бар для гостей.')).toBe(false)
  })
})
