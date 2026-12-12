import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react'
import { API_BASE } from '../config/api'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY, clearAuthToken, getAuthToken, setAuthToken } from '../config/auth'
import { buildLoginPayload, isDuplicateEmailError, isValidPhone, normalizePhone } from '../utils/authHelpers'
import { isDemoMode } from '../demo/demoMode'
import { tryClientLogin } from '../demo/demoAuth'
import { apiGetProfile } from '../lib/api'
import { handoffGuidesAfterAuth } from '../hooks/useCabinetGuide'

const TOKEN_KEY = AUTH_TOKEN_KEY
const USER_KEY  = AUTH_USER_KEY

// ─── types ───────────────────────────────────────────────
export interface User {
  id: number
  name: string
  email: string
  phone?: string | null
  avatar: string
}

interface AuthCtx {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (login: string, password: string) => Promise<{ success: boolean; error?: string }>
  register: (name: string, email: string, password: string, phone?: string) => Promise<{ success: boolean; error?: string; email?: string; emailExists?: boolean }>
  sendCode: (email: string) => Promise<{ success: boolean; error?: string }>
  verifyCodeAndLogin: (
    email: string,
    code: string,
    profile?: { name?: string; phone?: string },
  ) => Promise<{ success: boolean; error?: string }>
  logout: () => void
  updateUser: (patch: Partial<Pick<User, 'name' | 'email' | 'phone' | 'avatar'>>) => void
}

// ─── helpers ─────────────────────────────────────────────
function saveSession(token: string, user: User) {
  setAuthToken(token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

function clearSession() {
  localStorage.removeItem(USER_KEY)
  clearAuthToken()
  // clean up legacy keys
  localStorage.removeItem('bookingo_user')
  localStorage.removeItem('nexus_user')
}

function loadSession(): User | null {
  try {
    // Без токена «залогиненный» user — ложная сессия (на проде даёт 403 Invalid token)
    // getAuthToken также поднимает cookie после return с ЮKassa
    if (!getAuthToken()) {
      localStorage.removeItem(USER_KEY)
      return null
    }
    const raw = localStorage.getItem(USER_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function makeAvatar(name?: string | null): string {
  if (!name) return '?'
  return name.trim().slice(0, 2).toUpperCase()
}

function localizeClientLoginError(raw: string, status?: number): string {
  const text = raw.trim()
  const lower = text.toLowerCase()
  if (
    lower.includes('user not found')
    || lower.includes('invalid credentials')
    || lower.includes('invalid login')
    || lower.includes('invalid password')
    || lower.includes('wrong password')
    || lower.includes('incorrect password')
    || lower.includes('unauthorized')
    || lower.includes('authentication failed')
    || status === 401
    || status === 404
  ) {
    return 'Неверный логин или пароль'
  }
  // Уже русское сообщение с бэка — показываем как есть
  if (/[а-яё]/i.test(text)) return text
  return 'Не удалось войти. Проверьте данные.'
}

function parseApiError(data: Record<string, unknown>, status: number): string {
  const raw = String(data.message ?? data.error ?? '')
  if (isDuplicateEmailError(raw, status)) return 'Этот email уже зарегистрирован'
  if (raw) return raw
  return `Ошибка ${status}`
}

class ApiRequestError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function apiFetch<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({})) as Record<string, unknown>
  if (!res.ok) throw new ApiRequestError(parseApiError(data, res.status), res.status)
  return data as T
}

// ─── context ─────────────────────────────────────────────
const AuthContext = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  // Restore session instantly from localStorage — no network request
  const [user, setUser] = useState<User | null>(() => loadSession())
  const [isLoading, setIsLoading] = useState(() => Boolean(getAuthToken()) && !loadSession())

  // Clean up legacy keys / рассинхрон user↔token; слушаем истечение сессии из lib
  useEffect(() => {
    const legacy = localStorage.getItem('bookingo_user') ?? localStorage.getItem('nexus_user')
    if (legacy && !localStorage.getItem(USER_KEY)) {
      if (!localStorage.getItem(TOKEN_KEY)) clearSession()
    }
    if (localStorage.getItem(USER_KEY) && !localStorage.getItem(TOKEN_KEY)) {
      clearSession()
      setUser(null)
    }

    const onExpired = () => setUser(null)
    window.addEventListener('bookingo:auth-expired', onExpired)
    return () => window.removeEventListener('bookingo:auth-expired', onExpired)
  }, [])

  // Токен есть, user нет (часто после return с ЮKassa / другой вкладки) → подтянуть профиль
  useEffect(() => {
    const token = getAuthToken()
    if (!token || user) {
      if (!token) setIsLoading(false)
      return
    }
    let cancelled = false
    setIsLoading(true)
    void apiGetProfile()
      .then((profile) => {
        if (cancelled) return
        const u: User = {
          id: profile.id,
          name: profile.name ?? profile.email,
          email: profile.email,
          phone: profile.phone ?? null,
          avatar: makeAvatar(profile.name ?? profile.email),
        }
        localStorage.setItem(USER_KEY, JSON.stringify(u))
        setUser(u)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const msg = err instanceof Error ? err.message : String(err)
        // Только явный auth-fail чистит сессию; сеть/5xx не трогаем токен (return ЮKassa)
        if (/сессия истекла|401|unauthorized|войдите снова/i.test(msg)) {
          clearSession()
          setUser(null)
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => { cancelled = true }
  }, [user])

  const login = useCallback(async (loginValue: string, password: string) => {
    setIsLoading(true)
    try {
      if (isDemoMode()) {
        const demo = tryClientLogin(loginValue, password)
        if (!demo) return { success: false, error: 'Неверный логин или пароль' }
        setUser(demo.user)
        saveSession(demo.token, demo.user)
        handoffGuidesAfterAuth(demo.user.id)
        return { success: true }
      }
      const data = await apiFetch<{ token: string; userId: number; email: string; name: string; phone?: string | null }>(
        '/auth/login',
        buildLoginPayload(loginValue, password),
      )
      const u: User = {
        id:     data.userId,
        name:   data.name  ?? loginValue,
        email:  data.email,
        phone:  data.phone ?? null,
        avatar: makeAvatar(data.name ?? loginValue),
      }
      setUser(u)
      saveSession(data.token, u)
      handoffGuidesAfterAuth(u.id)
      return { success: true }
    } catch (e) {
      if (e instanceof ApiRequestError) {
        return { success: false, error: localizeClientLoginError(e.message, e.status) }
      }
      const message = e instanceof Error ? e.message : ''
      return { success: false, error: localizeClientLoginError(message) }
    } finally {
      setIsLoading(false)
    }
  }, [])

  const register = useCallback(async (name: string, email: string, password: string, phone?: string) => {
    setIsLoading(true)
    try {
      if (!phone?.trim() || !isValidPhone(phone)) {
        return { success: false, error: 'Укажите корректный номер телефона' }
      }
      const payload: Record<string, string> = { name, email, password, phone: normalizePhone(phone) }

      await apiFetch<{ token?: string; userId: number; email: string; name: string; phone?: string | null }>(
        '/auth/register',
        payload,
      )
      // Сессию не создаём — вход только после verify-code
      return { success: true, email }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Ошибка регистрации'
      const status = e instanceof ApiRequestError ? e.status : undefined
      const emailExists = isDuplicateEmailError(message, status)
      return {
        success: false,
        error: emailExists ? 'Этот email уже зарегистрирован' : message,
        emailExists,
      }
    } finally {
      setIsLoading(false)
    }
  }, [])

  const sendCode = useCallback(async (email: string) => {
    try {
      await apiFetch<{ success?: boolean; message?: string }>(
        '/auth/send-code',
        { email: email.trim() },
      )
      return { success: true }
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Не удалось отправить код' }
    }
  }, [])

  const verifyCodeAndLogin = useCallback(async (
    email: string,
    code: string,
    profile?: { name?: string; phone?: string },
  ) => {
    setIsLoading(true)
    try {
      const body: Record<string, string> = { email: email.trim(), code: code.trim() }
      if (profile?.name?.trim()) body.name = profile.name.trim()
      if (profile?.phone?.trim()) body.phone = normalizePhone(profile.phone)

      const data = await apiFetch<{ token: string; userId: number; email: string; name: string; phone?: string | null }>(
        '/auth/verify-code',
        body,
      )
      const u: User = {
        id:     data.userId,
        name:   data.name ?? email,
        email:  data.email,
        phone:  data.phone ?? null,
        avatar: makeAvatar(data.name ?? email),
      }
      setUser(u)
      saveSession(data.token, u)
      handoffGuidesAfterAuth(u.id)
      return { success: true }
    } catch (e) {
      return { success: false, error: e instanceof Error ? e.message : 'Неверный код' }
    } finally {
      setIsLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    clearSession()
  }, [])

  const updateUser = useCallback((patch: Partial<Pick<User, 'name' | 'email' | 'phone' | 'avatar'>>) => {
    setUser((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      localStorage.setItem(USER_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user && !!getAuthToken(),
      isLoading,
      login,
      register,
      sendCode,
      verifyCodeAndLogin,
      logout,
      updateUser,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}
