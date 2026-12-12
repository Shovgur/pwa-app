import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handoffGuidesAfterAuth, useCabinetGuide } from './useCabinetGuide'
import {
  createCabinetProgress,
  readCabinetGuideActive,
  readCabinetProgress,
  writeCabinetProgress,
} from '../utils/cabinetGuideStorage'
import {
  SITE_GUIDE_KEY,
  createSiteProgress,
  writeSiteProgress,
} from '../utils/siteGuideStorage'

let mockUser: { id: number; name: string; email: string; avatar: string } | null = null

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    isAuthenticated: Boolean(mockUser),
  }),
}))

function Probe({ onReady }: { onReady: (api: ReturnType<typeof useCabinetGuide>) => void }) {
  const api = useCabinetGuide()
  onReady(api)
  return null
}

describe('useCabinetGuide', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    mockUser = null
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('логин переносит гостевой сайт-тур и открывает кабинетный тур со шага 0', () => {
    writeSiteProgress(createSiteProgress('in_progress', 1))
    handoffGuidesAfterAuth(55)

    expect(localStorage.getItem(SITE_GUIDE_KEY)).toBeNull()
    expect(readCabinetProgress(55)?.status).toBe('in_progress')
    expect(readCabinetProgress(55)?.step).toBe(0)
    expect(readCabinetGuideActive()).toBe(true)
  })

  it('вход без кабинетного тура стартует с шага 0', () => {
    handoffGuidesAfterAuth(9)
    expect(readCabinetProgress(9)?.step).toBe(0)
    expect(readCabinetGuideActive()).toBe(true)
  })

  it('completed кабинет не перезапускается при логине', () => {
    writeCabinetProgress(4, createCabinetProgress('completed', 6))
    writeSiteProgress(createSiteProgress('completed', 2))
    handoffGuidesAfterAuth(4)

    expect(readCabinetProgress(4)?.status).toBe('completed')
  })

  it('Пройти снова стартует с шага 0', async () => {
    mockUser = { id: 12, name: 'B', email: 'b@b.ru', avatar: 'B' }
    writeCabinetProgress(12, createCabinetProgress('completed', 6))

    let api: ReturnType<typeof useCabinetGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)

    expect(api!.canRestart).toBe(true)

    await act(async () => {
      api!.restartGuide()
    })

    expect(readCabinetProgress(12)?.status).toBe('in_progress')
    expect(readCabinetProgress(12)?.step).toBe(0)
    expect(api!.active).toBe(true)
  })

  it('обновление страницы сохраняет шаг in_progress', async () => {
    mockUser = { id: 8, name: 'C', email: 'c@c.ru', avatar: 'C' }
    writeCabinetProgress(8, createCabinetProgress('in_progress', 3))
    sessionStorage.setItem('bookingo:cabinet_guide_active', '1')

    let api: ReturnType<typeof useCabinetGuide> | null = null
    render(<Probe onReady={(a) => { api = a }} />)

    expect(api!.currentStep).toBe(3)
    expect(api!.active).toBe(true)
  })
})
