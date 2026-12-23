import { API_BASE } from '../config/api'
import { getAuthToken } from '../config/auth'
import { markPaymentRedirectStarted } from './appUpdate'
import {
  AuthExpiredError,
  clearClientAuthStorage,
  isAuthFailureStatus,
} from './authErrors'

export interface YookassaCreatePaymentResult {
  confirmationUrl?: string
  paymentId?: string
  bookingId: number
  alreadyPaid?: boolean
}

export interface YookassaPaymentStatus {
  bookingId: number
  code: string | null
  paymentId: string | null
  paymentStatus: string
  paymentMethod?: string | null
  price: number
  venueName: string | null
  paymentExpiresAt?: string | null
  canContinuePayment?: boolean
}

interface AuthRequestOpts extends RequestInit {
  /** Не чистить сессию при 401 (страница return после ЮKassa) */
  clearOnAuthFail?: boolean
}

async function authRequest<T>(path: string, options: AuthRequestOpts = {}): Promise<T> {
  const { clearOnAuthFail = true, ...fetchOpts } = options
  const token = getAuthToken()
  if (!token) {
    // Нет токена: не трогаем storage — cookie ещё может подняться / параллельный restore
    throw new AuthExpiredError('Войдите в аккаунт, чтобы оплатить', 401)
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...fetchOpts,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(fetchOpts.headers as Record<string, string> | undefined),
    },
  })

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>

  if (isAuthFailureStatus(res.status)) {
    if (clearOnAuthFail) clearClientAuthStorage()
    throw new AuthExpiredError(
      (data.message as string) || (data.error as string) || 'Сессия истекла',
      res.status,
    )
  }

  if (!res.ok) {
    throw new Error(
      (data.error as string) || (data.message as string) || `Ошибка ${res.status}`,
    )
  }

  return data as T
}

/** Создать платёж ЮKassa и получить URL формы оплаты. */
export function createYookassaPayment(bookingId: number) {
  const returnOrigin =
    typeof window !== 'undefined' ? window.location.origin : undefined
  return authRequest<YookassaCreatePaymentResult>('/payments/yookassa/create', {
    method: 'POST',
    body: JSON.stringify({ bookingId, returnOrigin }),
  })
}

export function fetchYookassaPaymentStatus(params: {
  bookingId?: number
  paymentId?: string
}) {
  const q = new URLSearchParams()
  if (params.bookingId != null) q.set('bookingId', String(params.bookingId))
  if (params.paymentId) q.set('paymentId', params.paymentId)
  return authRequest<YookassaPaymentStatus>(
    `/payments/yookassa/status?${q.toString()}`,
    { clearOnAuthFail: false },
  )
}

/**
 * После создания online-брони уйти на форму ЮKassa.
 * В демо-режиме ничего не делает (вызывающий код показывает success).
 * @returns redirect — ушли на форму, paid — ЮKassa уже подтвердила оплату, false — демо
 */
export async function redirectToYookassa(bookingId: number): Promise<'redirect' | 'paid' | false> {
  const { confirmationUrl, paymentId, alreadyPaid } = await createYookassaPayment(bookingId)
  if (alreadyPaid) return 'paid'
  if (!confirmationUrl) throw new Error('Не удалось открыть оплату')
  try {
    if (paymentId) sessionStorage.setItem('bookingo:last_payment_id', paymentId)
  } catch {
    /* ignore */
  }
  markPaymentRedirectStarted()
  window.location.assign(confirmationUrl)
  return 'redirect'
}
