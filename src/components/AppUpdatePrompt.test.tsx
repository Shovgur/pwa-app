import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppUpdatePrompt } from './AppUpdatePrompt'
import { PAYMENT_REDIRECT_KEY, clearPaymentRedirectFlag, markPaymentRedirectStarted } from '../lib/appUpdate'

const startAppUpdateMonitor = vi.fn<(onReady: () => void) => () => void>()
const applyAppUpdate = vi.fn<(reload?: () => void, pathname?: string) => boolean>(() => true)

vi.mock('../lib/appUpdate', async () => {
  const actual = await vi.importActual<typeof import('../lib/appUpdate')>('../lib/appUpdate')
  return {
    ...actual,
    startAppUpdateMonitor: (onReady: () => void) => startAppUpdateMonitor(onReady),
    applyAppUpdate: (reload?: () => void, pathname?: string) => applyAppUpdate(reload, pathname),
  }
})

afterEach(() => {
  cleanup()
  clearPaymentRedirectFlag()
  sessionStorage.removeItem(PAYMENT_REDIRECT_KEY)
  startAppUpdateMonitor.mockReset()
  applyAppUpdate.mockReset()
})

function renderPrompt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppUpdatePrompt />
    </MemoryRouter>,
  )
}

describe('AppUpdatePrompt', () => {
  it('stays hidden until a new version is detected', () => {
    startAppUpdateMonitor.mockReturnValue(() => {})
    renderPrompt()
    expect(screen.queryByText('Доступна новая версия')).not.toBeInTheDocument()
  })

  it('asks the user to refresh and does not reload on its own', () => {
    startAppUpdateMonitor.mockImplementation((onReady: () => void) => {
      onReady()
      return () => {}
    })
    renderPrompt('/catalog')
    expect(screen.getByText('Доступна новая версия')).toBeInTheDocument()
    expect(applyAppUpdate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Обновить' }))
    expect(applyAppUpdate).toHaveBeenCalledOnce()
  })

  it('hides the prompt on the payment return page', () => {
    startAppUpdateMonitor.mockImplementation((onReady: () => void) => {
      onReady()
      return () => {}
    })
    renderPrompt('/booking/payment-result?bookingId=12')
    expect(screen.queryByRole('button', { name: 'Обновить' })).not.toBeInTheDocument()
  })

  it('hides the prompt while checkout is redirecting to YooKassa', () => {
    markPaymentRedirectStarted()
    startAppUpdateMonitor.mockImplementation((onReady: () => void) => {
      onReady()
      return () => {}
    })
    renderPrompt('/venue/20')
    expect(screen.queryByRole('button', { name: 'Обновить' })).not.toBeInTheDocument()
  })
})
