import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HelmetProvider } from 'react-helmet-async'
import { ChunkLoadErrorBoundary } from './ChunkLoadErrorBoundary'
import {
  CHUNK_RELOAD_KEY,
  resetChunkLoadRecoveryForTests,
  setChunkReloadForTests,
} from '../lib/chunkLoadRecovery'

function Boom({ error }: { error: Error }): never {
  throw error
}

function renderBoundary(error: Error) {
  return render(
    <HelmetProvider>
      <ChunkLoadErrorBoundary>
        <Boom error={error} />
      </ChunkLoadErrorBoundary>
    </HelmetProvider>,
  )
}

describe('ChunkLoadErrorBoundary', () => {
  const reload = vi.fn()

  beforeEach(() => {
    resetChunkLoadRecoveryForTests()
    sessionStorage.clear()
    reload.mockReset()
    setChunkReloadForTests(reload)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    cleanup()
    resetChunkLoadRecoveryForTests()
    sessionStorage.clear()
    vi.restoreAllMocks()
  })

  it('при первой ошибке чанка перезагружает страницу', () => {
    renderBoundary(new TypeError('Failed to fetch dynamically imported module: /assets/DashboardPage-old.js'))
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('1')
    expect(screen.getByText('Обновляем страницу...')).toBeInTheDocument()
  })

  it('если перезагрузка уже была, показывает понятное сообщение', () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
    renderBoundary(new TypeError('Failed to fetch dynamically imported module: /assets/DashboardPage-old.js'))
    expect(reload).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить кабинет')
    expect(screen.getByRole('button', { name: 'Обновить страницу' })).toBeInTheDocument()
  })
})
