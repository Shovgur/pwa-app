import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { SELLER } from '../content/legal'

const reload = vi.fn(async () => undefined)

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false }),
}))
vi.mock('../contexts/BookingContext', () => ({
  useBookings: () => ({ reload }),
}))
vi.mock('../config/auth', () => ({
  getAuthToken: () => 'test-token',
}))
vi.mock('../lib/yookassaPayments', () => ({
  fetchYookassaPaymentStatus: vi.fn(async () => ({
    bookingId: 10,
    code: 'AB12',
    paymentId: 'pay-1',
    paymentStatus: 'succeeded',
    price: 1500,
    venueName: 'Бассейн Арбат',
  })),
}))
vi.mock('../components/payments/ContinuePaymentButton', () => ({
  ContinuePaymentButton: () => null,
}))

import { PaymentResultPage } from './PaymentResultPage'

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/booking/payment-result?bookingId=10']}>
      <Routes>
        <Route path="/booking/payment-result" element={<PaymentResultPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('PaymentResultPage успешная оплата', () => {
  beforeEach(() => {
    reload.mockClear()
  })
  afterEach(cleanup)

  it('показывает строку с почтой поддержки', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Оплата прошла' })).toBeInTheDocument()
    expect(screen.getByText(/Бассейн Арбат/)).toBeInTheDocument()

    const link = screen.getByRole('link', { name: SELLER.email })
    expect(link).toHaveAttribute('href', `mailto:${SELLER.email}`)
    expect(screen.getByText(/Если возникнут вопросы, напишите на/)).toBeInTheDocument()

    await waitFor(() => expect(reload).toHaveBeenCalled())
  })
})