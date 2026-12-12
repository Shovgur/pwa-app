import { describe, expect, it } from 'vitest'
import { buildPartnerShowcase, poolCountCaption } from './partnerShowcase'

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
})
