import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { clearBookingDraft, loadBookingDraft, saveBookingDraft } from '../utils/bookingDraft'
import { clearReturnPath } from '../utils/authReturn'

let authenticated = false

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: authenticated, user: authenticated ? { id: 1 } : null }),
}))

vi.mock('../contexts/BookingContext', () => ({
  useBookings: () => ({ reload: vi.fn() }),
}))

vi.mock('../components/SeoHead', () => ({ SeoHead: () => null }))
vi.mock('../components/ui/FadeImg', () => ({ FadeImg: () => null }))
vi.mock('../components/ui/VenueMap', () => ({
  VenueMap: () => <div data-testid="venue-map" />,
}))

const createClientBooking = vi.fn<(...args: unknown[]) => Promise<{ id: number }>>(async () => ({ id: 77 }))
const redirectToYookassa = vi.fn<(...args: unknown[]) => Promise<'redirect'>>(async () => 'redirect')

vi.mock('../lib/clientBookings', () => ({
  createClientBooking: (...args: unknown[]) => createClientBooking(...args),
}))

vi.mock('../lib/yookassaPayments', () => ({
  redirectToYookassa: (...args: unknown[]) => redirectToYookassa(...args),
}))

const { poolDetail } = vi.hoisted(() => ({
  poolDetail: {
    pool: {
      code: 'abc123abc123abcd',
      name: 'Арбат',
      address: 'Композиторская улица, 17',
      city: 'Москва',
      durationMinutes: 45,
      medCert: false,
      image: null,
      lat: 55.75,
      lon: 37.62,
      bookable: true,
    },
    sessions: [
      {
        start: '2026-12-04T10:00:00',
        finish: '2026-12-04T10:45:00',
        places: 10,
        price: 600,
        priceKid: 0,
        sex: '2',
        sexLabel: 'Смешанный',
      },
      {
        start: '2026-12-04T11:00:00',
        finish: '2026-12-04T11:45:00',
        places: 8,
        price: 650,
        priceKid: 0,
        sex: '2',
        sexLabel: 'Смешанный',
      },
    ],
    dateFrom: '2026-12-04',
    dateTo: '2026-12-05',
  },
}))

vi.mock('../lib/poolsApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/poolsApi')>('../lib/poolsApi')
  return {
    ...actual,
    peekPool: vi.fn(() => null),
    fetchPoolDetail: vi.fn(async () => poolDetail),
  }
})

import { fetchPoolDetail, peekPool } from '../lib/poolsApi'
import { PoolDetailPage } from './PoolDetailPage'

function RegisterProbe() {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? ''
  return <div data-testid="register-page">{from}</div>
}

function renderPool() {
  return render(
    <MemoryRouter initialEntries={['/pools/abc123abc123abcd']}>
      <Routes>
        <Route path="/pools/:id" element={<PoolDetailPage />} />
        <Route path="/register" element={<RegisterProbe />} />
        <Route path="/login" element={<div data-testid="login-page">login</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('PoolDetailPage', () => {
  beforeEach(() => {
    authenticated = false
    sessionStorage.clear()
    clearBookingDraft()
    clearReturnPath()
    createClientBooking.mockClear()
    redirectToYookassa.mockClear()
    vi.mocked(peekPool).mockReturnValue(null)
    vi.mocked(fetchPoolDetail).mockImplementation(async () => poolDetail)
  })

  it('пока sessions === null показывает скелет, hero и карту, без серой строки', () => {
    vi.mocked(fetchPoolDetail).mockImplementation(() => new Promise(() => {}))
    vi.mocked(peekPool).mockReturnValue(poolDetail.pool)
    renderPool()
    expect(screen.getByRole('heading', { name: 'Арбат' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: /Собираем сеансы/ })).toBeInTheDocument()
    expect(screen.queryByText('Загружаем расписание…')).toBeNull()
    expect(screen.getByTestId('pool-map-section')).toBeInTheDocument()
  })

  it('после данных лоадер пропадает, слоты на месте', async () => {
    renderPool()
    expect(await screen.findByRole('button', { name: /11:00/ })).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: /Собираем сеансы/ })).toBeNull()
  })

  afterEach(cleanup)

  it('дата и сеансы раньше карты', async () => {
    renderPool()
    expect(await screen.findByRole('heading', { name: 'Выберите дату' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Арбат' })).toBeInTheDocument()
    const dates = screen.getByTestId('pool-dates-section')
    const slots = screen.getByTestId('pool-slots-section')
    const map = screen.getByTestId('pool-map-section')
    expect(dates.compareDocumentPosition(slots) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(slots.textContent).toContain('Сеансы')
    expect(slots.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('гость с оплатой уходит на регистрацию и сохраняет сеанс', async () => {
    const user = userEvent.setup()
    renderPool()
    await user.click(await screen.findByRole('button', { name: /11:00/ }))
    await user.click(screen.getAllByRole('button', { name: 'Оплатить' })[0])

    expect(screen.getByTestId('register-page')).toHaveTextContent('/pools/abc123abc123abcd/')
    expect(screen.queryByTestId('login-page')).toBeNull()
    expect(sessionStorage.getItem('bookingo:auth_return')).toBe('/pools/abc123abc123abcd/')
    expect(loadBookingDraft('abc123abc123abcd')).toMatchObject({
      dateIso: '2026-12-04',
      slot: '2026-12-04T11:00:00',
      adults: 1,
    })
    expect(createClientBooking).not.toHaveBeenCalled()
  })

  it('после входа восстанавливает дату и сеанс', async () => {
    authenticated = true
    saveBookingDraft({
      venueId: 'abc123abc123abcd',
      dateIso: '2026-12-04',
      slot: '2026-12-04T11:00:00',
      durationMinutes: 45,
      adults: 2,
    })
    renderPool()
    expect(await screen.findByText(/11:00/)).toBeInTheDocument()
    expect(await screen.findByText(/Вы вошли — проверьте детали/)).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('залогиненный оплачивает без регистрации', async () => {
    authenticated = true
    const user = userEvent.setup()
    renderPool()
    await user.click(await screen.findByRole('button', { name: /11:00/ }))
    await user.click(screen.getAllByRole('button', { name: 'Оплатить' })[0])
    expect(createClientBooking).toHaveBeenCalled()
    expect(screen.queryByTestId('register-page')).toBeNull()
  })
})
