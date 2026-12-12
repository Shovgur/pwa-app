import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthExpiredError } from './authErrors'

vi.mock('../demo/demoMode', () => ({ isDemoMode: () => false }))
vi.mock('../config/api', () => ({ API_BASE: 'https://api.test' }))

const getAuthToken = vi.fn()
const clearClientAuthStorage = vi.fn()

vi.mock('../config/auth', () => ({
  getAuthToken: () => getAuthToken(),
}))

vi.mock('./authErrors', async () => {
  const actual = await vi.importActual<typeof import('./authErrors')>('./authErrors')
  return {
    ...actual,
    clearClientAuthStorage: (...args: unknown[]) => clearClientAuthStorage(...args),
  }
})

describe('yookassaPayments auth', () => {
  beforeEach(() => {
    getAuthToken.mockReset()
    clearClientAuthStorage.mockReset()
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('нет токена → AuthExpiredError без clearClientAuthStorage', async () => {
    getAuthToken.mockReturnValue(null)
    const { createYookassaPayment } = await import('./yookassaPayments')
    await expect(createYookassaPayment(1)).rejects.toBeInstanceOf(AuthExpiredError)
    expect(clearClientAuthStorage).not.toHaveBeenCalled()
  })

  it('fetchYookassaPaymentStatus: 401 не чистит сессию', async () => {
    getAuthToken.mockReturnValue('tok')
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: 'Unauthorized' }),
    } as Response)

    const { fetchYookassaPaymentStatus } = await import('./yookassaPayments')
    await expect(fetchYookassaPaymentStatus({ bookingId: 5 })).rejects.toBeInstanceOf(
      AuthExpiredError,
    )
    expect(clearClientAuthStorage).not.toHaveBeenCalled()
  })

  it('createYookassaPayment передаёт returnOrigin', async () => {
    getAuthToken.mockReturnValue('tok')
    vi.stubGlobal('window', { location: { origin: 'https://www.bookingo.ru' } })
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        confirmationUrl: 'https://yookassa.test/pay',
        paymentId: 'pay_1',
        bookingId: 9,
      }),
    } as Response)

    const { createYookassaPayment } = await import('./yookassaPayments')
    await createYookassaPayment(9)
    expect(fetch).toHaveBeenCalledWith(
      'https://api.test/payments/yookassa/create',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          bookingId: 9,
          returnOrigin: 'https://www.bookingo.ru',
        }),
      }),
    )
  })
})
