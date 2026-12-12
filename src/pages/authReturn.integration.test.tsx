import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { clearReturnPath } from '../utils/authReturn'

const verifyCodeAndLogin = vi.fn(async () => ({ success: true as const }))
const authLogin = vi.fn(async () => ({ success: true as const }))

vi.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    login: authLogin,
    register: vi.fn(async () => ({ success: true })),
    sendCode: vi.fn(async () => ({ success: true })),
    verifyCodeAndLogin,
    isLoading: false,
    isAuthenticated: false,
  }),
}))

vi.mock('../contexts/PartnerAuthContext', () => ({
  usePartnerAuth: () => ({
    loginPartner: vi.fn(async () => ({ success: true })),
    isLoading: false,
  }),
}))

vi.mock('../components/ParticleField', () => ({ ParticleField: () => null }))
vi.mock('../components/layout/SiteLegalBar', () => ({ SiteLegalBar: () => null }))
vi.mock('../components/ui/BackToSiteLink', () => ({ BackToSiteLink: () => null }))
vi.mock('../components/ui/Loaders', () => ({
  AuthTransitionLoader: ({ message }: { message: string }) => <div>{message}</div>,
}))

import { LoginPage } from './LoginPage'
import { RegisterPage } from './RegisterPage'

describe('LoginPage return path', () => {
  beforeEach(() => {
    clearReturnPath()
    sessionStorage.clear()
    authLogin.mockClear()
  })
  afterEach(cleanup)

  it('ссылка «Зарегистрироваться» сохраняет from', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/venue/9' } }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<div data-testid="register-page">reg</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('link', { name: /Зарегистрироваться/i }))
    expect(screen.getByTestId('register-page')).toBeInTheDocument()
    expect(sessionStorage.getItem('bookingo:auth_return')).toBe('/venue/9')
  })

  it('после успешного входа уходит на from', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from: '/venue/4' } }]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/venue/:id" element={<div data-testid="venue">venue</div>} />
          <Route path="/dashboard" element={<div>dash</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('example@mail.ru'), 'user@test.com')
    await user.type(screen.getByPlaceholderText('••••••••'), 'secret123')
    await user.click(screen.getByRole('button', { name: /^Войти$/i }))

    expect(await screen.findByTestId('venue')).toBeInTheDocument()
    expect(sessionStorage.getItem('bookingo:auth_return')).toBeNull()
  })
})

describe('RegisterPage return path', () => {
  beforeEach(() => {
    clearReturnPath()
    sessionStorage.clear()
    verifyCodeAndLogin.mockClear()
  })
  afterEach(cleanup)

  it('ссылка «Войти» передаёт from и email', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[{ pathname: '/register', state: { from: '/venue/8' } }]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div data-testid="login-page">login</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('link', { name: /^Войти$/i }))
    expect(screen.getByTestId('login-page')).toBeInTheDocument()
    expect(sessionStorage.getItem('bookingo:auth_return')).toBe('/venue/8')
  })

  it('после подтверждения email возвращает на карточку, не в кабинет', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[{ pathname: '/register', state: { from: '/pools/abc123' } }]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/pools/:id" element={<div data-testid="pool-card">pool</div>} />
          <Route path="/dashboard" element={<div data-testid="dash">dash</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Ваше имя'), 'Анна')
    await user.type(screen.getByPlaceholderText('you@example.com'), 'anna@test.com')
    await user.type(screen.getByPlaceholderText('+7 999 123-45-67'), '+7 999 123-45-67')
    await user.type(screen.getByPlaceholderText('Минимум 6 символов'), 'secret123')
    await user.click(screen.getByRole('button', { name: /Создать аккаунт/i }))

    expect(await screen.findByText(/Уже есть аккаунт/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /^Войти$/i })).toBeInTheDocument()
    await user.type(screen.getByPlaceholderText('000000'), '123456')

    expect(await screen.findByTestId('pool-card')).toBeInTheDocument()
    expect(screen.queryByTestId('dash')).toBeNull()
  })

  it('со шага кода «Войти» сохраняет from', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={[{ pathname: '/register', state: { from: '/pools/abc123' } }]}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div data-testid="login-page">login</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Ваше имя'), 'Анна')
    await user.type(screen.getByPlaceholderText('you@example.com'), 'anna@test.com')
    await user.type(screen.getByPlaceholderText('+7 999 123-45-67'), '+7 999 123-45-67')
    await user.type(screen.getByPlaceholderText('Минимум 6 символов'), 'secret123')
    await user.click(screen.getByRole('button', { name: /Создать аккаунт/i }))
    await screen.findByPlaceholderText('000000')
    await user.click(screen.getByRole('link', { name: /^Войти$/i }))

    expect(screen.getByTestId('login-page')).toBeInTheDocument()
    expect(sessionStorage.getItem('bookingo:auth_return')).toBe('/pools/abc123')
  })
})
