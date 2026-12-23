import { afterEach, describe, expect, it } from 'vitest'
import {
  COOKIE_CONSENT_KEY,
  hasAnalyticsConsent,
  loadMetrikaIfAllowed,
  saveCookieConsent,
  trackBookingCreated,
  trackBookingPaymentSucceeded,
  trackBookingSlotSelected,
} from './metrika'

const TAG = 'https://mc.yandex.ru/metrika/tag.js?id=110228611'

function tag() {
  return document.querySelector(`script[src="${TAG}"]`)
}

function installYmMock() {
  const calls: unknown[][] = []
  window.ym = ((...args: unknown[]) => {
    calls.push(args)
  }) as typeof window.ym
  return calls
}

afterEach(() => {
  localStorage.removeItem(COOKIE_CONSENT_KEY)
  localStorage.clear()
  sessionStorage.clear()
  tag()?.remove()
  delete (window as Window & { __bookingoMetrikaLoaded?: boolean }).__bookingoMetrikaLoaded
  delete window.ym
})

describe('loadMetrikaIfAllowed', () => {
  it('does not insert tag.js without consent', () => {
    loadMetrikaIfAllowed()
    expect(hasAnalyticsConsent()).toBe(false)
    expect(tag()).toBeNull()
    expect(window.ym).toBeUndefined()
  })

  it('does not insert tag.js for necessary-only', () => {
    saveCookieConsent(false)
    loadMetrikaIfAllowed()
    expect(tag()).toBeNull()
  })

  it('does not load the live counter in tests even after accept', () => {
    saveCookieConsent(true)
    loadMetrikaIfAllowed()
    expect(tag()).toBeNull()
  })
})

describe('booking funnel goals', () => {
  it('does not send funnel goals without analytics consent', () => {
    const calls = installYmMock()
    trackBookingSlotSelected('pool', 'abc', '10:00')
    trackBookingCreated(12, 'pool')
    trackBookingPaymentSucceeded({ bookingId: 12, paymentStatus: 'succeeded', paymentMethod: 'online', price: 650 })
    expect(calls).toEqual([])
  })

  it('sends existing goal names once and skips unpaid, cash, and duplicate payment', () => {
    saveCookieConsent(true)
    const calls = installYmMock()
    trackBookingSlotSelected('pool', 'abc', '10:00')
    trackBookingSlotSelected('pool', 'abc', '10:00')
    trackBookingCreated(12, 'pool')
    trackBookingCreated(12, 'pool')
    trackBookingPaymentSucceeded({ bookingId: 12, paymentStatus: 'pending', paymentMethod: 'online', price: 650 })
    trackBookingPaymentSucceeded({ bookingId: 13, paymentStatus: 'succeeded', paymentMethod: 'cash', price: 500 })
    trackBookingPaymentSucceeded({ bookingId: 14, paymentStatus: 'succeeded', paymentMethod: 'online', price: 0 })
    trackBookingPaymentSucceeded({ bookingId: 12, paymentStatus: 'succeeded', paymentMethod: 'online', price: 650 })
    trackBookingPaymentSucceeded({ bookingId: 12, paymentStatus: 'succeeded', paymentMethod: 'online', price: 650 })
    const goals = calls.filter((args) => args[1] === 'reachGoal').map((args) => args[2])
    expect(goals).toEqual([
      'booking_slot_selected',
      'booking_created',
      'booking_payment_succeeded',
    ])
    for (const args of calls) {
      const params = (args[3] ?? {}) as Record<string, unknown>
      expect(params).not.toHaveProperty('email')
      expect(params).not.toHaveProperty('phone')
      expect(params).not.toHaveProperty('name')
    }
  })

  it('does not treat a payment-page redirect as a successful payment', () => {
    saveCookieConsent(true)
    const calls = installYmMock()
    trackBookingPaymentSucceeded({ bookingId: 22, paymentStatus: 'pending', paymentId: 'pay-1', price: 650 })
    expect(calls.filter((args) => args[1] === 'reachGoal')).toEqual([])
  })

  it('does not count a succeeded booking without an online payment signal', () => {
    saveCookieConsent(true)
    const calls = installYmMock()
    trackBookingPaymentSucceeded({ bookingId: 23, paymentStatus: 'succeeded', price: 650 })
    expect(calls.filter((args) => args[1] === 'reachGoal')).toEqual([])
  })
})

describe('live host gate', () => {
  it('keeps pool_buy_click as an existing goal name', async () => {
    const { METRIKA_GOALS, trackPoolBuyClick } = await import('./metrika')
    expect(METRIKA_GOALS.poolBuyClick).toBe('pool_buy_click')
    saveCookieConsent(true)
    const calls = installYmMock()
    trackPoolBuyClick({ id: '1', name: 'Pool', city: 'Москва', price: '650' })
    expect(calls.some((args) => args[2] === 'pool_buy_click')).toBe(true)
  })
})
