import { describe, expect, it } from 'vitest'
import { buildPartnerShowcase, poolCardDescription, pokerCardDescription, poolCountCaption } from './partnerShowcase'

describe('partner showcase', () => {
  it('ровно 3 карточки, скоро-карточки не ссылки на /loft', () => {
    const cards = buildPartnerShowcase({
      code: 'abc',
      name: 'Арбат',
      city: 'Москва',
      price: '650 ₽',
    })
    expect(cards).toHaveLength(3)
    expect(cards[0]).toMatchObject({ comingSoon: false, to: '/pools/abc', title: 'Арбат' })
    expect(cards[1]).toMatchObject({
      comingSoon: false,
      title: 'Покер-клубы',
      to: '/catalog?type=poker',
      price: 'Запись',
      gradient: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
    })
    expect(cards[2]).toMatchObject({ comingSoon: true, title: 'Картинг', badge: 'Картинг' })
    expect(JSON.stringify(cards)).not.toContain('Переговорная')
    expect(cards[1].to).toBe('/catalog?type=poker')
    expect(cards[2].to).toBeUndefined()
    expect(JSON.stringify(cards)).not.toContain('/loft/')
    expect(poolCountCaption(95)).toBe('95 бассейнов · лофты и залы скоро')
  })

  it('у каждой карточки своё описание, без общей фразы «Запись и оплата на BookinGo»', () => {
    const cards = buildPartnerShowcase(
      { code: 'abc', name: 'Арбат', city: 'Москва', price: '650 ₽', durationMinutes: 45, medCert: true },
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
    expect(cards[0].description).toContain('Нужна мед. справка')
    expect(cards[2].description).toMatch(/заезд/)
  })

  it('описание бассейна зависит от данных площадки', () => {
    expect(poolCardDescription({ durationMinutes: 60, medCert: false })).toContain('60 мин')
    expect(poolCardDescription({ durationMinutes: 60, medCert: false })).toContain('не нужна')
    expect(poolCardDescription({ durationMinutes: 0, medCert: true })).not.toContain('мин с')
    expect(poolCardDescription(null)).toMatch(/бассейнов/)
  })

  it('описание покер-клуба берёт собственный текст клуба, иначе формирует из данных', () => {
    expect(pokerCardDescription({ name: 'X', city: 'Москва', description: '  Свой   текст\nклуба ' })).toBe('Свой текст клуба')
    const generated = pokerCardDescription({ name: 'X', city: 'Москва', description: '' })
    expect(generated).toContain('Москва')
    expect(generated).toContain('Friendly Poker')
    expect(pokerCardDescription(null)).toContain('Friendly Poker')
  })
})
