import { describe, expect, it } from 'vitest'
import {
  PAYMENT_HOLD_MS,
  computeCanContinuePayment,
  isPaymentHoldExpired,
  paymentHoldExpiresAt,
} from './paymentHold.js'

describe('paymentHold', () => {
  const base = {
    payment_method: 'online',
    status: 'upcoming',
    payment_status: 'pending',
    payment_expires_at: new Date(Date.now() + 60_000).toISOString(),
  }

  it('PAYMENT_HOLD_MS is 10 minutes', () => {
    expect(PAYMENT_HOLD_MS).toBe(10 * 60 * 1000)
  })

  it('paymentHoldExpiresAt is +10m', () => {
    const from = new Date('2026-11-12T10:00:00.000Z')
    expect(paymentHoldExpiresAt(from).toISOString()).toBe('2026-11-12T10:10:00.000Z')
  })

  it('canContinue when online unpaid and before expires', () => {
    expect(computeCanContinuePayment(base)).toBe(true)
    expect(isPaymentHoldExpired(base)).toBe(false)
  })

  it('expired at boundary: now === expires → expired, no continue', () => {
    const now = new Date('2026-11-12T10:10:00.000Z')
    const row = { ...base, payment_expires_at: now.toISOString() }
    expect(isPaymentHoldExpired(row, now)).toBe(true)
    expect(computeCanContinuePayment(row, now)).toBe(false)
  })

  it('create after expire should be treated as expired', () => {
    const now = new Date('2026-11-12T10:11:00.000Z')
    const row = {
      ...base,
      payment_expires_at: '2026-11-12T10:10:00.000Z',
    }
    expect(isPaymentHoldExpired(row, now)).toBe(true)
    expect(computeCanContinuePayment(row, now)).toBe(false)
  })

  it('succeeded is never expired / never continue', () => {
    const now = new Date('2026-11-12T10:11:00.000Z')
    const row = {
      ...base,
      payment_status: 'succeeded',
      payment_expires_at: '2026-11-12T10:00:00.000Z',
    }
    expect(isPaymentHoldExpired(row, now)).toBe(false)
    expect(computeCanContinuePayment(row, now)).toBe(false)
  })

  it('cancelled / cash / missing expires → no continue', () => {
    expect(computeCanContinuePayment({ ...base, status: 'cancelled' })).toBe(false)
    expect(computeCanContinuePayment({ ...base, payment_method: 'cash' })).toBe(false)
    expect(computeCanContinuePayment({ ...base, payment_expires_at: null })).toBe(false)
  })
})
