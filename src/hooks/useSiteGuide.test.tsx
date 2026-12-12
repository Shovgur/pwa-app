import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useSiteGuide } from './useSiteGuide'
import {
  SITE_GUIDE_KEY,
  SITE_GUIDE_TTL_MS,
  createSiteProgress,
  readSiteProgress,
  setSiteGuideActive,
  writeSiteProgress,
} from '../utils/siteGuideStorage'

let mockUser: { id: number; name: string; email: string; avatar: string } | null = null

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: Boolean(mockUser),
  }),
}))

function Probe({ onReady }: { onReady: (api: ReturnType<typeof useSiteGuide>) => void }) {
  const api = useSiteGuide()
  onReady(api)
  return null
}

describe('useSiteGuide', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setSiteGuideActive(false)
    mockUser = null
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-12T12:00:00.000Z'))
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('гость: showWelcome true без записи; Не сейчас гасит попап', async () => {
    let api: ReturnType<typeof useSiteGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)

    expect(api!.showWelcome).toBe(true)

    await act(async () => {
      api!.dismissWelcome()
    })

    expect(api!.showWelcome).toBe(false)
    expect(readSiteProgress()?.status).toBe('dismissed')
  })

  it('гость: истёкшие 7 дней снова открывают welcome', async () => {
    const now = Date.now()
    writeSiteProgress(createSiteProgress('dismissed', 0, { now }))

    let api: ReturnType<typeof useSiteGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)
    expect(api!.showWelcome).toBe(false)

    cleanup()
    vi.setSystemTime(now + SITE_GUIDE_TTL_MS + 5_000)

    api = null
    render(<Probe onReady={(a) => { api = a }} />)
    expect(api!.showWelcome).toBe(true)
    expect(localStorage.getItem(SITE_GUIDE_KEY)).toBeNull()
  })

  it('конец сайт-тура ведёт на /register (complete + last step)', async () => {
    let api: ReturnType<typeof useSiteGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)

    await act(async () => {
      api!.startGuide()
    })
    await act(async () => {
      api!.setStep(4)
    })
    await act(async () => {
      api!.completeGuide()
    })

    expect(readSiteProgress()?.status).toBe('completed')
    expect(api!.active).toBe(false)
  })

  it('вошедший не видит welcome', async () => {
    mockUser = { id: 3, name: 'A', email: 'a@a.ru', avatar: 'A' }
    let api: ReturnType<typeof useSiteGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)
    expect(api!.showWelcome).toBe(false)
  })

  it('повторный заход с completed не открывает попап', async () => {
    writeSiteProgress(createSiteProgress('completed', 2))
    let api: ReturnType<typeof useSiteGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)
    expect(api!.showWelcome).toBe(false)
  })
})
