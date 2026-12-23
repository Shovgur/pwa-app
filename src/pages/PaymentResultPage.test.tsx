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
const fetchYookassaPaymentStatus = vi.fn(async () => ({
  bookingId: 10,
  code: 'AB12',
  paymentId: 'pay-1',
  paymentStatus: 'succeeded',
  paymentMethod: 'online',
  price: 1500,
  venueName: 'Бассейн Арбат',
}))
vi.mock('../lib/yookassaPayments', () => ({
  fetchYookassaPaymentStatus: () => fetchYookassaPaymentStatus(),
}))
vi.mock('../utils/metrika', async () => {
  const actual = await vi.importActual<typeof import('../utils/metrika')>('../utils/metrika')
  return {
    ...actual,
    trackBookingPaymentSucceeded: vi.fn(),
  }
})
vi.mock('../components/payments/ContinuePaymentButton', () => ({
  ContinuePaymentButton: () => null,
}))

import { PaymentResultPage } from './PaymentResultPage'
import { trackBookingPaymentSucceeded } from '../utils/metrika'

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
    vi.mocked(trackBookingPaymentSucceeded).mockClear()
    fetchYookassaPaymentStatus.mockResolvedValue({
      bookingId: 10,
      code: 'AB12',
      paymentId: 'pay-1',
      paymentStatus: 'succeeded',
      paymentMethod: 'online',
      price: 1500,
      venueName: 'Бассейн Арбат',
    })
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
    expect(trackBookingPaymentSucceeded).toHaveBeenCalledTimes(1)
    expect(trackBookingPaymentSucceeded).toHaveBeenCalledWith({
      bookingId: 10,
      paymentStatus: 'succeeded',
      paymentMethod: 'online',
      price: 1500,
      paymentId: 'pay-1',
    })
  })

  it('не считает оплату по одному возврату со статусом pending', async () => {
    fetchYookassaPaymentStatus.mockResolvedValue({
      bookingId: 10,
      code: 'AB12',
      paymentId: 'pay-1',
      paymentStatus: 'pending',
      paymentMethod: 'online',
      price: 1500,
      venueName: 'Бассейн Арбат',
    })
    renderPage()
    await waitFor(() => expect(fetchYookassaPaymentStatus).toHaveBeenCalled())
    expect(trackBookingPaymentSucceeded).not.toHaveBeenCalled()
  })

  it('передаёт способ оплаты, чтобы наличная бронь не считалась картой', async () => {
    fetchYookassaPaymentStatus.mockResolvedValue({
      bookingId: 10,
      code: 'AB12',
      paymentId: '',
      paymentStatus: 'succeeded',
      paymentMethod: 'cash',
      price: 1500,
      venueName: 'Бассейн Арбат',
    })
    renderPage()
    await waitFor(() => expect(trackBookingPaymentSucceeded).toHaveBeenCalledTimes(1))
    expect(trackBookingPaymentSucceeded).toHaveBeenCalledWith({
      bookingId: 10,
      paymentStatus: 'succeeded',
      paymentMethod: 'cash',
      price: 1500,
      paymentId: '',
    })
  })
})