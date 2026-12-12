import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { redirectToYookassa } from '../../lib/yookassaPayments'
import { formatPaymentCountdown, paymentRemainingMs } from '../../utils/paymentHold'
import { isDemoMode } from '../../demo/demoMode'

export function ContinuePaymentButton({
  bookingId,
  paymentExpiresAt,
  canContinuePayment,
  onExpired,
  onPaid,
  size = 'md',
}: {
  bookingId: number
  paymentExpiresAt?: string | null
  canContinuePayment?: boolean
  onExpired?: () => void
  onPaid?: () => void
  size?: 'sm' | 'md'
}) {
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remaining = paymentRemainingMs(paymentExpiresAt, now)
  const active = Boolean(canContinuePayment) && remaining > 0

  useEffect(() => {
    if (!canContinuePayment && !paymentExpiresAt) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [canContinuePayment, paymentExpiresAt])

  useEffect(() => {
    if (canContinuePayment && remaining === 0) onExpired?.()
  }, [canContinuePayment, remaining, onExpired])

  if (!canContinuePayment && remaining === 0 && paymentExpiresAt) {
    return (
      <span style={{ fontSize: 12, fontWeight: 600, color: '#f87171' }}>
        Время оплаты истекло
      </span>
    )
  }

  if (!active) return null

  async function pay() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (isDemoMode()) {
        setError('В демо оплата ЮKassa отключена — таймер только для проверки UI')
        return
      }
      const result = await redirectToYookassa(bookingId)
      if (result === 'paid') onPaid?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось продолжить оплату')
    } finally {
      setBusy(false)
    }
  }

  const pad = size === 'sm' ? '8px 12px' : '10px 16px'
  const fontSize = size === 'sm' ? 12 : 13

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
      <button
        type="button"
        onClick={() => void pay()}
        disabled={busy}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: pad,
          borderRadius: 12,
          border: 'none',
          background: '#22c55e',
          color: '#04110a',
          fontWeight: 800,
          fontSize,
          fontFamily: 'inherit',
          cursor: busy ? 'wait' : 'pointer',
          opacity: busy ? 0.7 : 1,
        }}
      >
        {busy ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : null}
        Продолжить оплату · {formatPaymentCountdown(remaining)}
      </button>
      {error ? (
        <span style={{ fontSize: 11, color: '#f87171', maxWidth: 220, textAlign: 'right' }}>{error}</span>
      ) : null}
    </div>
  )
}
