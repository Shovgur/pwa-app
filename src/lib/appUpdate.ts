/** Survives the trip to YooKassa so a refresh prompt cannot interrupt checkout. */
export const PAYMENT_REDIRECT_KEY = 'bookingo:payment-redirect'

const PAYMENT_RESULT_PATH = '/booking/payment-result'
const CHECK_INTERVAL_MS = 60_000

let paymentRedirectStarted = false

export function fingerprintFromHtml(html: string): string {
  const assets = [...html.matchAll(/\/assets\/[^"'\\\s>]+/g)].map((match) => match[0])
  return [...new Set(assets)].sort().join('|')
}

export function readLoadedAssetFingerprint(doc: Document = document): string {
  const fromDom = [...doc.querySelectorAll('script[src*="/assets/"], link[href*="/assets/"]')]
    .map((node) => node.getAttribute('src') || node.getAttribute('href') || '')
    .filter(Boolean)
  if (fromDom.length > 0) return [...new Set(fromDom)].sort().join('|')
  return fingerprintFromHtml(doc.documentElement?.outerHTML ?? '')
}

export async function fetchLatestFingerprint(
  fetchImpl: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const res = await fetchImpl('/', {
      cache: 'no-store',
      headers: { Accept: 'text/html' },
    })
    if (!res.ok) return null
    const html = await res.text()
    const fingerprint = fingerprintFromHtml(html)
    return fingerprint || null
  } catch {
    return null
  }
}

export function markPaymentRedirectStarted(): void {
  paymentRedirectStarted = true
  try {
    sessionStorage.setItem(PAYMENT_REDIRECT_KEY, '1')
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearPaymentRedirectFlag(): void {
  paymentRedirectStarted = false
  try {
    sessionStorage.removeItem(PAYMENT_REDIRECT_KEY)
  } catch {
    /* ignore */
  }
}

export function isPaymentReloadBlocked(
  pathname: string = typeof window === 'undefined' ? '' : window.location.pathname,
): boolean {
  if (pathname.startsWith(PAYMENT_RESULT_PATH)) return true
  return paymentRedirectStarted
}

/**
 * A leftover session flag from YooKassa must not hide the prompt forever.
 * Keep blocking only while this document is handing off to checkout, or on the return page.
 */
export function syncPaymentRedirectFlag(pathname: string): void {
  if (pathname.startsWith(PAYMENT_RESULT_PATH)) return
  if (paymentRedirectStarted) return
  clearPaymentRedirectFlag()
}

export function applyAppUpdate(
  reload: () => void = () => window.location.reload(),
  pathname?: string,
): boolean {
  if (isPaymentReloadBlocked(pathname)) return false
  reload()
  return true
}

export function startAppUpdateMonitor(
  onReady: () => void,
  options: {
    loadedFingerprint?: string
    intervalMs?: number
    fetchImpl?: typeof fetch
  } = {},
): () => void {
  if (typeof window === 'undefined') return () => {}

  const loaded = options.loadedFingerprint ?? readLoadedAssetFingerprint()
  if (!loaded) return () => {}

  let stopped = false
  const intervalMs = options.intervalMs ?? CHECK_INTERVAL_MS

  const check = async () => {
    if (stopped) return
    const latest = await fetchLatestFingerprint(options.fetchImpl ?? fetch)
    if (stopped || !latest || latest === loaded) return
    onReady()
  }

  void check()
  const timer = window.setInterval(() => {
    void check()
  }, intervalMs)

  const onVisible = () => {
    if (document.visibilityState === 'visible') void check()
  }
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)

  const onControllerChange = () => {
    void check()
  }
  navigator.serviceWorker?.addEventListener('controllerchange', onControllerChange)
  void navigator.serviceWorker
    ?.getRegistration()
    .then((registration) => registration?.update())
    .catch(() => {})

  return () => {
    stopped = true
    window.clearInterval(timer)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
    navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange)
  }
}
