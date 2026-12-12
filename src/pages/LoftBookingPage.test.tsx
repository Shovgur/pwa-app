import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

const addLoftBooking = vi.fn(async (_loft: unknown, timeSlot: string) => ({
  id: 42,
  time: timeSlot,
}))

vi.mock('../contexts/BookingContext', () => ({
  useBookings: () => ({
    addLoftBooking,
    bookings: [],
    isLoading: false,
    error: null,
    reload: vi.fn(),
    addBooking: vi.fn(),
    cancelBooking: vi.fn(),
  }),
}))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
  }),
}))

vi.mock('../demo/demoMode', () => ({
  isDemoMode: () => true,
}))

vi.mock('../lib/yookassaPayments', () => ({
  redirectToYookassa: vi.fn(async () => false),
}))

vi.mock('../components/SeoHead', () => ({
  SeoHead: () => null,
}))

vi.mock('../components/ui/VenueMap', () => ({
  VenueMap: () => null,
}))

import { LoftBookingPage } from './LoftBookingPage'

function renderPage(loftId = 'loft-sunset') {
  return render(
    <MemoryRouter initialEntries={[`/loft/${loftId}`]}>
      <Routes>
        <Route path="/loft/:id" element={<LoftBookingPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('LoftBookingPage', () => {
  beforeEach(() => {
    addLoftBooking.mockClear()
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(cleanup)

  it('confirm без слота не зовёт addLoftBooking и скроллит к слотам', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getAllByRole('button', { name: /Подтвердить бронь/i })[0])

    expect(addLoftBooking).not.toHaveBeenCalled()
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'center',
    })
    expect(screen.getByTestId('loft-slots-section')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Выберите время')
    const slots = screen.getByTestId('loft-slots-section')
    const map = screen.getByTestId('loft-map-section')
    expect(slots.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('со слотом — addLoftBooking получает слот, API time = 20:00', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '20:00–22:00' }))
    await user.click(screen.getAllByRole('button', { name: /Подтвердить бронь/i })[0])

    expect(addLoftBooking).toHaveBeenCalledTimes(1)
    const [, timeSlot] = addLoftBooking.mock.calls[0]
    expect(timeSlot).toBe('20:00–22:00')
    const { parseLoftTimeSlot } = await import('../utils/parseLoftTimeSlot')
    expect(parseLoftTimeSlot(timeSlot as string)?.time).toBe('20:00')
  })
})
