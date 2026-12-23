import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PokerClubDetail } from '../lib/pokerApi'
import { clearBookingDraft, loadBookingDraft } from '../utils/bookingDraft'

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

const createClientBooking = vi.fn()
vi.mock('../lib/clientBookings', () => ({
  createClientBooking: (...args: unknown[]) => createClientBooking(...args),
}))
const redirectToYookassa = vi.fn()
vi.mock('../lib/yookassaPayments', () => ({
  redirectToYookassa: (...args: unknown[]) => redirectToYookassa(...args),
}))

const { clubDetail } = vi.hoisted((): { clubDetail: PokerClubDetail } => ({
  clubDetail: {
  club: {
    id: 'club-1',
    name: 'Friendly Green Edition',
    city: 'Москва',
    address: 'ул. Серпуховский Вал, 3',
    phone: null,
    logoUrl: null,
    description: '',
    lat: 55.7,
    lon: 37.6,
  },
  tournaments: [
        {
          id: 'tour-1',
          name: 'Classic Knockout',
          startTime: '2026-12-08T14:10:00+03:00',
          registrationEnd: '2026-12-08T16:10:00+03:00',
          entryFee: 500,
          reentryFee: 1000,
          startingStack: 30000,
          description: 'Идеальный формат для тех, кто любит динамику.',
          maxParticipants: 45,
          occupied: 11,
          seatsLeft: 34,
          freeroll: false,
          bookable: true,
          reason: '',
          registeredOnSite: 11,
        },
        {
          id: 'tour-2',
          name: 'Bounty Hunter',
          startTime: '2026-12-09T19:10:00+03:00',
          registrationEnd: '2026-12-09T22:10:00+03:00',
          entryFee: 1000,
          reentryFee: 1000,
          startingStack: 30000,
          description: 'Золотой нокаут',
          maxParticipants: 45,
          occupied: 0,
          seatsLeft: 45,
          freeroll: false,
          bookable: true,
          reason: '',
          registeredOnSite: 0,
        },
        {
          id: 'tour-full',
          name: 'Full House',
          startTime: '2026-12-08T18:00:00+03:00',
          registrationEnd: '2026-12-08T20:00:00+03:00',
          entryFee: 500,
          reentryFee: 0,
          startingStack: 30000,
          description: '',
          maxParticipants: 2,
          occupied: 100,
          seatsLeft: 0,
          freeroll: false,
          bookable: false,
          reason: 'Мест нет',
          registeredOnSite: 100,
        },
  ],
  },
}))

vi.mock('../lib/pokerApi', async () => {
  const actual = await vi.importActual<typeof import('../lib/pokerApi')>('../lib/pokerApi')
  return {
    ...actual,
    fetchPokerClub: vi.fn(async () => clubDetail),
  }
})

import { fetchPokerClub } from '../lib/pokerApi'
import { PokerClubPage } from './PokerClubPage'

function RegisterProbe() {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  return <div data-testid="register-page">{from}</div>
}

describe('poker club card', () => {
  afterEach(cleanup)

  beforeEach(() => {
    authenticated = false
    createClientBooking.mockReset()
    redirectToYookassa.mockReset()
    clubDetail.tournaments[0].payRequired = undefined
    clearBookingDraft()
    vi.mocked(fetchPokerClub).mockImplementation(async () => clubDetail)
  })

  it('пока tournaments === null показывает скелет без серой строки', () => {
    vi.mocked(fetchPokerClub).mockImplementation(() => new Promise(() => {}))
    render(
      <MemoryRouter initialEntries={['/poker/club-1']}>
        <Routes>
          <Route path="/poker/:clubId" element={<PokerClubPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('status', { name: /Собираем турниры/ })).toBeInTheDocument()
    expect(screen.queryByText('Загружаем турниры…')).toBeNull()
    expect(screen.getByTestId('poker-map-section')).toBeInTheDocument()
  })

  it('после данных лоадер пропадает, турниры на месте', async () => {
    render(
      <MemoryRouter initialEntries={['/poker/club-1']}>
        <Routes>
          <Route path="/poker/:clubId" element={<PokerClubPage />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Classic Knockout')).toBeInTheDocument()
    expect(screen.queryByRole('status', { name: /Собираем турниры/ })).toBeNull()
  })

  it('ставит карту после списка турниров и уводит гостя на регистрацию', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/poker/club-1']}>
        <Routes>
          <Route path="/poker/:clubId" element={<PokerClubPage />} />
          <Route path="/register" element={<RegisterProbe />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole('heading', { name: 'Friendly Green Edition' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Выберите дату' })).toBeInTheDocument()
    expect(screen.getByText('Classic Knockout')).toBeInTheDocument()
    expect(screen.queryByText('Bounty Hunter')).toBeNull()
    await user.click(screen.getByTestId('poker-day-2026-12-09'))
    expect(screen.getByText('Bounty Hunter')).toBeInTheDocument()
    expect(screen.queryByText('Classic Knockout')).toBeNull()
    await user.click(screen.getByTestId('poker-day-2026-12-08'))
    expect(screen.getByText('Classic Knockout')).toBeInTheDocument()
    expect(screen.getByText(/Идеальный формат/)).toBeInTheDocument()
    expect(screen.getAllByText(/Стек/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/30 000/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Записано 11 из 45/)).toBeInTheDocument()
    expect(screen.getByText(/свободно 34/)).toBeInTheDocument()
    expect(screen.getByText('Мест нет')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Full House/ })).toBeDisabled()
    expect(screen.queryByText(/у нас/i)).toBeNull()
    expect(screen.queryByText(/у клуба/i)).toBeNull()
    expect(screen.queryByText(/На сайте клуба/i)).toBeNull()
    expect(screen.getByTestId('poker-note')).toHaveTextContent('без денежных ставок')
    const list = screen.getByTestId('poker-tournaments')
    const map = screen.getByTestId('poker-map-section')
    expect(list.compareDocumentPosition(map) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Classic Knockout/ }))
    await user.click(screen.getAllByRole('button', { name: 'Записаться и оплатить' })[0])

    expect(await screen.findByTestId('register-page')).toHaveTextContent('/poker/club-1/')
    expect(createClientBooking).not.toHaveBeenCalled()
    expect(loadBookingDraft('club-1')?.tournamentId).toBe('tour-1')
  })

  it('без ЮKassa создаёт заявку, если запись в клуб выключена', async () => {
    authenticated = true
    clubDetail.tournaments[0].payRequired = false
    createClientBooking.mockResolvedValue({ id: 42, paymentMethod: 'cash' })
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/poker/club-1']}>
        <Routes>
          <Route path="/poker/:clubId" element={<PokerClubPage />} />
        </Routes>
      </MemoryRouter>,
    )
    await user.click(await screen.findByRole('button', { name: /Classic Knockout/ }))
    await user.click(screen.getAllByRole('button', { name: 'Записаться' })[0])
    expect(createClientBooking).toHaveBeenCalledWith(expect.objectContaining({
      venueRef: 'poker:tour-1',
      paymentMethod: 'cash',
      price: 500,
    }))
    expect(redirectToYookassa).not.toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('Запись принята. Оплата не нужна.')
  })
})
