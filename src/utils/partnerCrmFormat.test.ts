import { describe, expect, it } from 'vitest'
import { formatPartnerPaidValue, formatPartnerRefundLabel } from './partnerCrmFormat'

describe('partner CRM refund labels', () => {
  it('shows a confirmed full refund as returned, without an unpaid remainder', () => {
    expect(formatPartnerPaidValue({
      amount: 1000,
      paidAmount: 0,
      refundStatus: 'confirmed',
    })).toBe('Возвращено')
    expect(formatPartnerRefundLabel('confirmed')).toBe('Подтверждён')
  })

  it('does not treat an unfinished refund as successful', () => {
    expect(formatPartnerRefundLabel('processing')).toBe('Обрабатывается')
    expect(formatPartnerRefundLabel('processing')).not.toBe('Подтверждён')
    expect(formatPartnerPaidValue({
      amount: 1000,
      paidAmount: 1000,
      refundStatus: 'processing',
    })).toBe('Полностью')
    expect(formatPartnerPaidValue({
      amount: 1000,
      paidAmount: 400,
      refundStatus: 'processing',
    })).toBe('400 ₽ · остаток 600 ₽')
  })

  it('does not treat a failed refund as successful', () => {
    expect(formatPartnerRefundLabel('error')).toBe('Ошибка, нужна проверка')
    expect(formatPartnerRefundLabel('error')).not.toBe('Подтверждён')
    expect(formatPartnerPaidValue({
      amount: 1000,
      paidAmount: 1000,
      refundStatus: 'error',
    })).toBe('Полностью')
  })

  it('still shows the unpaid remainder before a refund', () => {
    expect(formatPartnerPaidValue({
      amount: 1000,
      paidAmount: 400,
      refundStatus: null,
    })).toBe('400 ₽ · остаток 600 ₽')
  })
})
