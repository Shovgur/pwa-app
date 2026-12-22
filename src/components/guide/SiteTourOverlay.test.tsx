import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SiteTourOverlay } from './SiteTourOverlay'
import {
  createSiteProgress,
  readSiteProgress,
  setSiteGuideActive,
  writeSiteProgress,
} from '../../utils/siteGuideStorage'

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ user: null, isAuthenticated: false }),
}))

function Catalog({ hrefs }: { hrefs: string[] }) {
  return (
    <div className="site-grid-catalog">
      {hrefs.map((href, i) => (
        <div key={href} data-guide={i === 0 ? 'site-catalog-first-card' : undefined}>
          <Link to={href}>card {href}</Link>
        </div>
      ))}
    </div>
  )
}

function Where() {
  const navigate = useNavigate()
  return (
    <>
      <output data-testid="where">{useLocation().pathname}</output>
      <button type="button" onClick={() => navigate(-1)}>browser back</button>
    </>
  )
}

function renderTour(opts: { at: string; step: number; hrefs?: string[]; active?: boolean }) {
  writeSiteProgress(createSiteProgress('in_progress', opts.step))
  setSiteGuideActive(opts.active ?? true)
  const hrefs = opts.hrefs ?? ['/sport/1', '/sport/2', '/pools/7']

  return render(
    <MemoryRouter initialEntries={[opts.at]}>
      <Routes>
        <Route path="/" element={<div>home</div>} />
        <Route path="/catalog" element={<Catalog hrefs={hrefs} />} />
        <Route path="*" element={<div>page</div>} />
      </Routes>
      <Where />
      <SiteTourOverlay />
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Далее' }))
const back = () => fireEvent.click(screen.getByRole('button', { name: 'Назад' }))

describe('SiteTourOverlay', () => {
  beforeEach(() => {
    localStorage.clear()
    setSiteGuideActive(false)
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
    setSiteGuideActive(false)
  })

  it('«Далее» с главной ведёт в каталог на шаг 2', () => {
    renderTour({ at: '/', step: 0 })
    expect(screen.getByText('Шаг 1 из 5')).toBeTruthy()

    next()

    expect(where()).toBe('/catalog/')
    expect(screen.getByText('Шаг 2 из 5')).toBeTruthy()
  })

  it('«Далее» на шаге карточки открывает площадку /sport и шаг 4', () => {
    renderTour({ at: '/catalog', step: 2 })
    expect(screen.getByText('Шаг 3 из 5')).toBeTruthy()

    next()

    expect(where()).toBe('/sport/1')
    expect(screen.getByText('Шаг 4 из 5')).toBeTruthy()
    expect(screen.getByText('Дата и время')).toBeTruthy()
  })

  it('клик по любой карточке на шаге 3 переводит тур на шаг 4', () => {
    renderTour({ at: '/catalog', step: 2 })

    fireEvent.click(screen.getByText('card /sport/2'))

    expect(where()).toBe('/sport/2')
    expect(screen.getByText('Шаг 4 из 5')).toBeTruthy()
    expect(readSiteProgress()?.step).toBe(3)
  })

  it('бассейн: слотов нет, после карточки сразу шаг оплаты', () => {
    renderTour({ at: '/catalog', step: 2, hrefs: ['/pools/7'] })

    next()

    expect(where()).toBe('/pools/7')
    expect(screen.getByText('Шаг 5 из 5')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Создать аккаунт' })).toBeTruthy()
  })

  it('шаги 4 → 5 идут на той же странице площадки', () => {
    renderTour({ at: '/catalog', step: 2 })
    next()
    next()

    expect(where()).toBe('/sport/1')
    expect(screen.getByText('Шаг 5 из 5')).toBeTruthy()
    expect(screen.getByText('Оплата')).toBeTruthy()
  })

  it('«Назад» с площадки возвращает в каталог на шаг карточки', () => {
    renderTour({ at: '/catalog', step: 2 })
    next()

    back()

    expect(where()).toBe('/catalog/')
    expect(screen.getByText('Шаг 3 из 5')).toBeTruthy()
  })

  it('браузерное «назад» с площадки возвращает шаг карточки и сохраняет его', () => {
    renderTour({ at: '/catalog', step: 2 })
    next()
    next()
    expect(readSiteProgress()?.step).toBe(4)

    fireEvent.click(screen.getByText('browser back'))

    expect(where()).toBe('/catalog')
    expect(screen.getByText('Шаг 3 из 5')).toBeTruthy()
    expect(readSiteProgress()?.step).toBe(2)
  })

  it('браузерное «назад» с бассейна (сразу шаг оплаты) тоже ведёт к карточке', () => {
    renderTour({ at: '/catalog', step: 2, hrefs: ['/pools/7'] })
    next()
    expect(screen.getByText('Шаг 5 из 5')).toBeTruthy()

    fireEvent.click(screen.getByText('browser back'))

    expect(where()).toBe('/catalog')
    expect(screen.getByText('Шаг 3 из 5')).toBeTruthy()
    expect(readSiteProgress()?.step).toBe(2)
  })

  it('страница вне тура шаг не сбрасывает', () => {
    renderTour({ at: '/catalog', step: 2, hrefs: ['/about'] })

    fireEvent.click(screen.getByText('card /about'))

    expect(where()).toBe('/about')
    expect(screen.getByText('Шаг 3 из 5')).toBeTruthy()
    expect(readSiteProgress()?.step).toBe(2)
  })

  it('пустой каталог: «Далее» на шаге карточки завершает тур регистрацией', () => {
    renderTour({ at: '/catalog', step: 2, hrefs: [] })

    next()

    expect(where()).toBe('/register')
    expect(readSiteProgress()?.status).toBe('completed')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('после обновления страницы тур скрыт, хотя прогресс in_progress сохранён', () => {
    renderTour({ at: '/catalog', step: 2, active: false })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(readSiteProgress()?.status).toBe('in_progress')
  })
})
