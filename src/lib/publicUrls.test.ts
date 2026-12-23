import { describe, expect, it } from 'vitest'
import { isCatalogPath, publicCanonicalPath } from './publicUrls'

describe('publicCanonicalPath', () => {
  it('оставляет главную и добавляет слэш статическим страницам', () => {
    expect(publicCanonicalPath('/')).toBe('/')
    expect(publicCanonicalPath('/catalog')).toBe('/catalog/')
    expect(publicCanonicalPath('/pools')).toBe('/pools/')
    expect(publicCanonicalPath('/poker')).toBe('/poker/')
    expect(publicCanonicalPath('/partners')).toBe('/partners/')
    expect(publicCanonicalPath('/how-it-works')).toBe('/how-it-works/')
    expect(publicCanonicalPath('/requisites')).toBe('/requisites/')
    expect(publicCanonicalPath('/legal/privacy')).toBe('/legal/privacy/')
    expect(publicCanonicalPath('/legal/oferta')).toBe('/legal/oferta/')
    expect(publicCanonicalPath('/legal/reviews')).toBe('/legal/reviews/')
    expect(publicCanonicalPath('/legal/consent')).toBe('/legal/consent/')
  })

  it('сохраняет query и hash после слэша', () => {
    expect(publicCanonicalPath('/catalog?type=pool')).toBe('/catalog/?type=pool')
    expect(publicCanonicalPath('/catalog/?type=poker')).toBe('/catalog/?type=poker')
    expect(publicCanonicalPath('/legal/privacy#cookies')).toBe('/legal/privacy/#cookies')
  })

  it('карточки бассейна и клуба заканчиваются слэшем', () => {
    expect(publicCanonicalPath('/pools/2767ce1a4896448d1cd7c8b49bc89957')).toBe(
      '/pools/2767ce1a4896448d1cd7c8b49bc89957/',
    )
    expect(publicCanonicalPath('/poker/d18ea672-bb7e-44f8-8813-b777ab8183db')).toBe(
      '/poker/d18ea672-bb7e-44f8-8813-b777ab8183db/',
    )
    expect(publicCanonicalPath('/pools/abc/')).toBe('/pools/abc/')
  })

  it('не трогает вход, кабинет и служебные маршруты', () => {
    expect(publicCanonicalPath('/login')).toBe('/login')
    expect(publicCanonicalPath('/register')).toBe('/register')
    expect(publicCanonicalPath('/dashboard')).toBe('/dashboard')
    expect(publicCanonicalPath('/venue/1')).toBe('/venue/1')
    expect(publicCanonicalPath('/booking/payment-result')).toBe('/booking/payment-result')
  })

  it('каталог узнаётся и со слэшем', () => {
    expect(isCatalogPath('/catalog')).toBe(true)
    expect(isCatalogPath('/catalog/')).toBe(true)
    expect(isCatalogPath('/pools')).toBe(false)
  })
})
