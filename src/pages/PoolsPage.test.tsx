import { cleanup, render, screen } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PoolsPage } from './PoolsPage'

vi.mock('../lib/poolsApi', () => ({
  fetchPools: vi.fn(() => new Promise(() => {})),
}))
vi.mock('../lib/poolVisuals', () => ({
  poolImage: () => null,
}))

describe('PoolsPage loader', () => {
  afterEach(cleanup)

  it('пока нет данных показывает скелеты, шапка остаётся', () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <PoolsPage />
        </MemoryRouter>
      </HelmetProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Бассейны' })).toBeInTheDocument()
    expect(screen.getByRole('status', { name: /Ищем площадки/ })).toBeInTheDocument()
    expect(document.querySelectorAll('.venue-card-skeleton')).toHaveLength(6)
    expect(screen.queryByText('Загружаем комплексы')).toBeNull()
  })
})
