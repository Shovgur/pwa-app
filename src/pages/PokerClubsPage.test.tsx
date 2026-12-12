import { cleanup, render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PokerClubsPage } from './PokerClubsPage'

vi.mock('../lib/pokerApi', () => ({
  fetchPokerClubs: vi.fn(() => new Promise(() => {})),
}))

describe('PokerClubsPage loader', () => {
  afterEach(cleanup)

  it('пока клубы null показывает скелеты, не серую строку', () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <PokerClubsPage />
        </MemoryRouter>
      </HelmetProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Покер' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: /Ищем площадки/ })).toBeInTheDocument()
    expect(document.querySelectorAll('.venue-card-skeleton')).toHaveLength(6)
    expect(screen.queryByText('Загружаем клубы…')).toBeNull()
  })
})
