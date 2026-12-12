export const PAYMENT_HOLD_MS = 10 * 60 * 1000

/** Remaining ms until paymentExpiresAt; 0 if expired/missing. */
export function paymentRemainingMs(expiresAt: string | null | undefined, now = Date.now()): number {
  if (!expiresAt) return 0
  const end = new Date(expiresAt).getTime()
  if (!Number.isFinite(end)) return 0
  return Math.max(0, end - now)
}

/** Format as MM:SS */
export function formatPaymentCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
