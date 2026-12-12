import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CabinetItem } from '../../lib/cabinetCatalog'

const items: CabinetItem[] = [
  {
    id: 'poker:club-1',
    kind: 'poker',
    to: '/poker/club-1',
    title: 'Friendly Green Edition',
    location: 'Москва',
    priceText: 'Запись',
    priceUnit: '',
    gradient: 'linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)',
    image: 'https://example.test/logo.png',
    imageFit: 'contain',
    badge: 'Покер',
    ref: 'club-1',
    city: 'Москва',
    lat: 55.7,
    lng: 37.6,
  },
  {
    id: 'pool:arbat',
    kind: 'pool',
    to: '/pools/arbat',
    title: 'Бассейн Арбат',
    location: 'Москва',
    priceText: '1 500 ₽',
    priceUnit: '/визит',
    gradient: 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)',
    imageFit: 'cover',
    badge: 'Бассейн',
    ref: 'arbat',
    city: 'Москва',
    lat: 55.75,
    lng: 37.59,
  },
]

vi.mock('../../lib/pokerApi', async () => {
  const actual = await vi.importActual<typeof import('../../lib/pokerApi')>('../../lib/pokerApi')
  return {
    ...actual,
    fetchPokerClub: vi.fn(async () => ({
      club: {
        id: 'club-1',
        name: 'Friendly Green Edition',
        city: 'Москва',
        address: 'ул. Серпуховский Вал, 3',
        phone: null,
        logoUrl: null,
        description: '',
      },
      tournaments: [{
        id: 'tour-1',
        name: 'Mystery Bounty',
        startTime: '2026-12-12T18:10:00+03:00',
        registrationEnd: '2026-12-12T22:10:00+03:00',
        entryFee: 1000,
        reentryFee: 0,
        startingStack: 30000,
        description: '',
        maxParticipants: 45,
        occupied: 1,
        seatsLeft: 44,
        freeroll: false,
        payRequired: false,
        bookable: true,
        reason: '',
        registeredOnSite: 1,
      }],
    })),
  }
})

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, user: { id: 1 } }),
}))
vi.mock('../../contexts/BookingContext', () => ({
  useBookings: () => ({ reload: vi.fn() }),
}))
vi.mock('../../hooks/useCabinetCatalog', () => ({
  useCabinetCatalog: () => ({
    items,
    loading: false,
    chips: [
      { id: 'all', label: 'Все · 2' },
      { id: 'pool', label: 'Бассейны · 1' },
      { id: 'poker', label: 'Покер · 1' },
    ],
  }),
}))

import { CourtsTab } from './CourtsTab'

function PathProbe() {
  const location = useLocation()
  return <div data-testid="path">{location.pathname}{location.search}</div>
}

describe('courts tab catalog', () => {
  afterEach(cleanup)

  it('открывает клуб окном брони и остаётся в кабинете', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/dashboard/courts']}>
        <PathProbe />
        <Routes>
          <Route path="/dashboard/courts" element={<CourtsTab />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByRole('tab', { name: 'Покер · 1' })).toBeInTheDocument()
    expect(screen.getByText('Запись')).toBeInTheDocument()
    expect(screen.getByText('1 500 ₽ /визит')).toBeInTheDocument()
    expect(screen.queryByText(/0 ₽\/час/)).toBeNull()
    expect(screen.queryByText(/20:00/)).toBeNull()
    const media = screen.getByTestId('cabinet-media-poker')
    expect(media).toHaveClass('cabinet-card-media--logo')
    expect(media.querySelector('img')).toHaveClass('cabinet-card-logo')
    await user.click(screen.getByRole('button', { name: /Friendly Green Edition/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Friendly Green Edition' })
    expect(screen.getByTestId('path')).toHaveTextContent('/dashboard/courts?sheet=poker%3Aclub-1')
    expect(dialog.textContent).toContain('Mystery Bounty')
    expect(screen.queryByText('09:00')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Площадки' })).toBeInTheDocument()
  })
})
