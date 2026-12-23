import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  PAYMENT_REDIRECT_KEY,
  applyAppUpdate,
  clearPaymentRedirectFlag,
  fetchLatestFingerprint,
  fingerprintFromHtml,
  isPaymentReloadBlocked,
  markPaymentRedirectStarted,
  readLoadedAssetFingerprint,
  startAppUpdateMonitor,
  syncPaymentRedirectFlag,
} from './appUpdate'

afterEach(() => {
  clearPaymentRedirectFlag()
  sessionStorage.removeItem(PAYMENT_REDIRECT_KEY)
  vi.unstubAllGlobals()
})

describe('appUpdate fingerprint', () => {
  it('reads hashed assets from built HTML', () => {
    const html = `
      <link rel="stylesheet" href="/assets/index-aaa.css">
      <script type="module" src="/assets/index-bbb.js"></script>
    `
    expect(fingerprintFromHtml(html)).toBe('/assets/index-aaa.css|/assets/index-bbb.js')
  })

  it('reads the assets already loaded in the document', () => {
    document.head.innerHTML = '<script type="module" src="/assets/index-old.js"></script>'
    expect(readLoadedAssetFingerprint(document)).toBe('/assets/index-old.js')
    document.head.innerHTML = ''
  })

  it('returns the fingerprint from a fresh index response', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      text: async () => '<script type="module" src="/assets/index-new.js"></script>',
    })) as unknown as typeof fetch
    await expect(fetchLatestFingerprint(fetchImpl)).resolves.toBe('/assets/index-new.js')
  })
})

describe('appUpdate payment guard', () => {
  it('blocks reload on the payment return page and during the YooKassa redirect', () => {
    expect(isPaymentReloadBlocked('/booking/payment-result')).toBe(true)
    expect(isPaymentReloadBlocked('/venue/20')).toBe(false)
    markPaymentRedirectStarted()
    expect(isPaymentReloadBlocked('/venue/20')).toBe(true)
  })

  it('does not reload while payment is in progress', () => {
    const reload = vi.fn()
    markPaymentRedirectStarted()
    expect(applyAppUpdate(reload, '/venue/20')).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads after payment when the user asks', () => {
    const reload = vi.fn()
    expect(applyAppUpdate(reload, '/catalog')).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('keeps blocking during checkout, then drops a leftover flag on a later page', () => {
    markPaymentRedirectStarted()
    syncPaymentRedirectFlag('/venue/20')
    expect(isPaymentReloadBlocked('/venue/20')).toBe(true)
    clearPaymentRedirectFlag()
    sessionStorage.setItem(PAYMENT_REDIRECT_KEY, '1')
    syncPaymentRedirectFlag('/dashboard/bookings')
    expect(sessionStorage.getItem(PAYMENT_REDIRECT_KEY)).toBeNull()
    expect(isPaymentReloadBlocked('/dashboard/bookings')).toBe(false)
  })
})

describe('startAppUpdateMonitor', () => {
  it('notifies when the deployed assets differ from the open tab', async () => {
    const onReady = vi.fn()
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      text: async () => '<script type="module" src="/assets/index-new.js"></script>',
    })) as unknown as typeof fetch

    const stop = startAppUpdateMonitor(onReady, {
      loadedFingerprint: '/assets/index-old.js',
      intervalMs: 60_000,
      fetchImpl,
    })

    await vi.waitFor(() => expect(onReady).toHaveBeenCalledOnce())
    stop()
  })

  it('stays quiet when the open tab already has the latest assets', async () => {
    const onReady = vi.fn()
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      text: async () => '<script type="module" src="/assets/index-old.js"></script>',
    })) as unknown as typeof fetch

    const stop = startAppUpdateMonitor(onReady, {
      loadedFingerprint: '/assets/index-old.js',
      fetchImpl,
    })

    await Promise.resolve()
    await Promise.resolve()
    expect(onReady).not.toHaveBeenCalled()
    stop()
  })
})
