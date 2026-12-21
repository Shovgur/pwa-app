import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { ContinuePaymentButton } from './ContinuePaymentButton'

vi.mock('../../lib/yookassaPayments', () => ({
  redirectToYookassa: vi.fn(async () => true),
}))

import { redirectToYookassa } from '../../lib/yookassaPayments'

describe('ContinuePaymentButton', () => {
  beforeEach(() => {
    vi.mocked(redirectToYookassa).mockClear()
  })
  afterEach(() => {
    cleanup()
  })

  it('shows continue only when canContinuePayment', () => {
    const { rerender } = render(
      <ContinuePaymentButton
        bookingId={7}
        canContinuePayment={false}
        paymentExpiresAt={new Date(Date.now() + 60_000).toISOString()}
      />,
    )
    expect(screen.queryByText(/Продолжить оплату/)).toBeNull()

    rerender(
      <ContinuePaymentButton
        bookingId={7}
        canContinuePayment
        paymentExpiresAt={new Date(Date.now() + 60_000).toISOString()}
      />,
    )
    expect(screen.getByText(/Продолжить оплату/)).toBeTruthy()
  })

  it('click calls create/redirect with bookingId', async () => {
    const { unmount } = render(
      <ContinuePaymentButton
        bookingId={42}
        canContinuePayment
        paymentExpiresAt={new Date(Date.now() + 120_000).toISOString()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Продолжить оплату/ }))
    expect(redirectToYookassa).toHaveBeenCalledWith(42)
    unmount()
  })

  it('does not label an ended hold; the bookings list owns that text', () => {
    render(
      <ContinuePaymentButton
        bookingId={1}
        canContinuePayment={false}
        paymentExpiresAt={new Date(Date.now() - 1000).toISOString()}
      />,
    )
    expect(screen.queryByText('Время оплаты истекло')).toBeNull()
    expect(screen.queryByText(/Продолжить оплату/)).toBeNull()
  })
})
