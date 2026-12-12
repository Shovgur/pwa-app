import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CreditCard } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useBookings } from '../../contexts/BookingContext'
import { formatPaymentCountdown, paymentRemainingMs } from '../../utils/paymentHold'

/** Sticky banner: unpaid online booking with remaining hold time. */
export function UnpaidPaymentBanner() {
  const { isAuthenticated } = useAuth()
  const { bookings, reload } = useBookings()
  const navigate = useNavigate()
  const location = useLocation()
  const [now, setNow] = useState(() => Date.now())

  const target = useMemo(() => {
    return bookings.find((b) => b.canContinuePayment && paymentRemainingMs(b.paymentExpiresAt, now) > 0) ?? null
  }, [bookings, now])

  useEffect(() => {
    if (!target) return
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [target])

  useEffect(() => {
    if (!target) return
    if (paymentRemainingMs(target.paymentExpiresAt, now) === 0) {
      void reload()
    }
  }, [target, now, reload])

  if (!isAuthenticated || !target) return null
  if (location.pathname.startsWith('/partner')) return null

  const remaining = paymentRemainingMs(target.paymentExpiresAt, now)

  function go() {
    const bookingsPath = '/dashboard/bookings'
    if (location.pathname !== bookingsPath) {
      navigate(bookingsPath, { state: { focusBookingId: target!.id } })
      return
    }
    const el = document.getElementById(`booking-${target!.id}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el?.classList.add('booking-row-focus')
    window.setTimeout(() => el?.classList.remove('booking-row-focus'), 1600)
  }

  return (
    <button
      type="button"
      data-guide="cabinet-unpaid-banner"
      onClick={go}
      style={{
        position: 'fixed',
        left: 16,
        right: 16,
        bottom: 72,
        zIndex: 80,
        maxWidth: 520,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        borderRadius: 14,
        border: '1px solid rgba(34,197,94,0.35)',
        background: 'rgba(18, 40, 28, 0.95)',
        color: '#ecfdf5',
        boxShadow: '0 12px 40px rgba(0,0,0,0.35)',
        cursor: 'pointer',
        fontFamily: 'inherit',
        textAlign: 'left',
      }}
    >
      <CreditCard size={18} color="#4ade80" />
      <span style={{ flex: 1, fontSize: 13, fontWeight: 700, lineHeight: 1.35 }}>
        Неоплаченная бронь · осталось {formatPaymentCountdown(remaining)}
      </span>
    </button>
  )
}
