/** Yandex Metrika counter ID. The live tag loads only after analytics consent on production hosts. */
export const METRIKA_COUNTER_ID = 110228611

export const COOKIE_CONSENT_KEY = 'bookingo:cookie_consent'
export const COOKIE_CONSENT_CHANGE_EVENT = 'bookingo:cookie-consent-change'

const METRIKA_TAG_SRC = `https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_COUNTER_ID}`
const METRIKA_LOADED = '__bookingoMetrikaLoaded'
const PRODUCTION_HOSTS = new Set(['bookingo.ru', 'www.bookingo.ru'])

export type CookieConsent = {
  necessary: true
  analytics: boolean
  at: string
}

type YmStub = NonNullable<Window['ym']> & { a?: unknown[][]; l?: number }

export function readCookieConsent(): CookieConsent | null {
  try {
    const raw = localStorage.getItem(COOKIE_CONSENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CookieConsent>
    if (parsed.necessary !== true || typeof parsed.analytics !== 'boolean' || typeof parsed.at !== 'string') {
      return null
    }
    return { necessary: true, analytics: parsed.analytics, at: parsed.at }
  } catch {
    return null
  }
}

export function hasAnalyticsConsent(): boolean {
  return readCookieConsent()?.analytics === true
}

export function saveCookieConsent(analytics: boolean): CookieConsent {
  const consent: CookieConsent = {
    necessary: true,
    analytics,
    at: new Date().toISOString(),
  }
  localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(consent))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(COOKIE_CONSENT_CHANGE_EVENT))
  return consent
}

/** Live counter 110228611 is production-only. Stage, preview, and tests must not send hits. */
export function isLiveMetrikaHost(hostname = typeof location !== 'undefined' ? location.hostname : ''): boolean {
  return PRODUCTION_HOSTS.has(hostname)
}

function isTestRuntime(): boolean {
  return import.meta.env.MODE === 'test'
}

function canLoadLiveTag(): boolean {
  return hasAnalyticsConsent() && isLiveMetrikaHost() && !isTestRuntime()
}

function canEmitGoal(): boolean {
  if (!hasAnalyticsConsent()) return false
  if (isTestRuntime()) return true
  return isLiveMetrikaHost()
}

function ensureYmStub(): YmStub {
  const existing = window.ym as YmStub | undefined
  if (existing) return existing
  const stub = ((...args: unknown[]) => {
    stub.a = stub.a || []
    stub.a.push(args)
  }) as YmStub
  stub.l = Date.now()
  window.ym = stub
  return stub
}

/** Insert tag.js and init the counter when the visitor allowed analytics on production. */
export function loadMetrikaIfAllowed(): void {
  if (!canLoadLiveTag()) return
  if (typeof document === 'undefined') return
  const mark = window as Window & { [METRIKA_LOADED]?: boolean }
  if (mark[METRIKA_LOADED]) return
  mark[METRIKA_LOADED] = true
  ensureYmStub()
  if (!document.querySelector(`script[src="${METRIKA_TAG_SRC}"]`)) {
    const script = document.createElement('script')
    script.async = true
    script.src = METRIKA_TAG_SRC
    document.head.appendChild(script)
  }
  window.ym?.(METRIKA_COUNTER_ID, 'init', {
    ssr: true,
    webvisor: true,
    clickmap: true,
    ecommerce: 'dataLayer',
    referrer: document.referrer,
    url: location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  })
}

/** Goal identifiers already configured on counter 110228611. Do not invent extra names. */
export const METRIKA_GOALS = {
  poolBuyClick: 'pool_buy_click',
  bookingSlotSelected: 'booking_slot_selected',
  bookingCreated: 'booking_created',
  bookingPaymentSucceeded: 'booking_payment_succeeded',
} as const

const FUNNEL_STORAGE_PREFIX = 'bookingo:metrika:'

function funnelParams(params: Record<string, string | number | boolean>) {
  const safe: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(params)) {
    if (key === 'email' || key === 'phone' || key === 'name' || key === 'token') continue
    safe[key] = value
  }
  return safe
}

function storedOnce(dedupeKey: string, persistent: boolean): boolean {
  const storageKey = FUNNEL_STORAGE_PREFIX + dedupeKey
  try {
    const store = persistent ? localStorage : sessionStorage
    if (store.getItem(storageKey) === '1') return true
    store.setItem(storageKey, '1')
    return false
  } catch {
    // If dedupe storage is unavailable, skip the goal rather than count it repeatedly.
    return true
  }
}

function reachGoalOnce(
  goal: string,
  dedupeKey: string,
  params?: Record<string, string | number | boolean>,
  persistent = false,
) {
  if (!canEmitGoal()) return
  if (storedOnce(dedupeKey, persistent)) return
  reachGoal(goal, params ? funnelParams(params) : undefined)
}

export function trackBookingSlotSelected(venueKind: string, venueId: string, slot: string) {
  if (!venueKind || !venueId || !slot) return
  reachGoalOnce(METRIKA_GOALS.bookingSlotSelected, `slot:${venueKind}:${venueId}:${slot}`, {
    venue_kind: venueKind,
    venue_id: venueId,
  })
}

export function trackBookingCreated(bookingId: number, venueKind: string) {
  if (!Number.isFinite(bookingId) || bookingId <= 0) return
  reachGoalOnce(METRIKA_GOALS.bookingCreated, `booking:${bookingId}`, {
    booking_id: bookingId,
    venue_kind: venueKind || 'unknown',
  }, true)
}

export type ConfirmedPaymentSignal = {
  bookingId: number
  paymentStatus?: string | null
  paymentMethod?: string | null
  price?: number | null
  paymentId?: string | null
}

/** Count a paid booking only after the server reports a succeeded online payment. */
export function trackBookingPaymentSucceeded(signal: ConfirmedPaymentSignal) {
  const bookingId = Number(signal.bookingId)
  if (!Number.isFinite(bookingId) || bookingId <= 0) return
  if (signal.paymentStatus !== 'succeeded') return
  if (signal.paymentMethod === 'cash') return
  if (signal.price != null && !(Number(signal.price) > 0)) return
  if (signal.paymentMethod && signal.paymentMethod !== 'online') return
  if (!signal.paymentMethod && !signal.paymentId) return
  reachGoalOnce(METRIKA_GOALS.bookingPaymentSucceeded, `paid:${bookingId}`, {
    booking_id: bookingId,
  }, true)
}

declare global {
  interface Window {
    ym?: (counterId: number, method: string, ...args: unknown[]) => void
  }
}

export function reachGoal(
  goal: string,
  params?: Record<string, string | number | boolean>,
) {
  if (!canEmitGoal()) return
  window.ym?.(METRIKA_COUNTER_ID, 'reachGoal', goal, params)
}

export function trackPoolBuyClick(pool: {
  id: string
  name: string
  city: string
  price: string
}) {
  reachGoal(METRIKA_GOALS.poolBuyClick, {
    pool_id: pool.id,
    pool_name: pool.name,
    pool_city: pool.city,
    pool_price: pool.price,
  })
}
