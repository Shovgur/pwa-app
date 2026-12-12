import { describe, expect, it } from 'vitest'
import { formatPaymentCountdown, paymentRemainingMs, PAYMENT_HOLD_MS } from './paymentHold'

describe('paymentHold utils', () => {
  it('PAYMENT_HOLD_MS is 10 minutes', () => {
    expect(PAYMENT_HOLD_MS).toBe(10 * 60 * 1000)
  })

  it('paymentRemainingMs clamps at 0', () => {
    const now = Date.parse('2026-11-12T10:10:00.000Z')
    expect(paymentRemainingMs('2026-11-12T10:10:00.000Z', now)).toBe(0)
    expect(paymentRemainingMs('2026-11-12T10:09:00.000Z', now)).toBe(0)
    expect(paymentRemainingMs(null, now)).toBe(0)
  })

  it('formatPaymentCountdown MM:SS', () => {
    expect(formatPaymentCountdown(0)).toBe('00:00')
    expect(formatPaymentCountdown(1000)).toBe('00:01')
    expect(formatPaymentCountdown(65_000)).toBe('01:05')
    expect(formatPaymentCountdown(PAYMENT_HOLD_MS)).toBe('10:00')
  })
})
