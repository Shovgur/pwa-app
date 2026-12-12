import { useEffect, useState } from 'react'
import { colors } from '../../theme/tokens'
import { PulseRingLoader } from './Loaders'

export type VenueScheduleVariant = 'pool' | 'poker' | 'table' | 'venue'

const GRID_CARDS = 6
const DATE_CHIPS = 5
const SESSION_CARDS = 6
const POKER_CARDS = 3

const SCHEDULE_CAPTION: Record<VenueScheduleVariant, string> = {
  pool: 'Собираем сеансы',
  poker: 'Собираем турниры',
  table: 'Смотрим свободное время',
  venue: 'Ищем площадку',
}

function readPrefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(readPrefersReducedMotion)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReduced(mq.matches)
    apply()
    mq.addEventListener?.('change', apply)
    return () => mq.removeEventListener?.('change', apply)
  }, [])
  return reduced
}

function LoaderPulse({ size }: { size: number }) {
  const reduced = usePrefersReducedMotion()
  if (reduced) {
    return (
      <div className="venue-loader-pulse-static" style={{ width: size, height: size }} aria-hidden="true">
        <span style={{ inset: 0, borderWidth: 3, borderColor: 'rgba(34,197,94,0.3)' }} />
        <span style={{ inset: 8, borderWidth: 2, borderColor: 'rgba(34,197,94,0.45)' }} />
        <span style={{ inset: 16, borderWidth: 3, borderColor: colors.green, background: colors.green }} />
      </div>
    )
  }
  return <PulseRingLoader size={size} />
}

function LoaderKicker({ size, label }: { size: number; label: string }) {
  return (
    <div className="venue-loader-kicker">
      <LoaderPulse size={size} />
      <p aria-hidden="true">{label}</p>
    </div>
  )
}

function SkeletonCard() {
  return (
    <article className="venue-card venue-card--featured venue-card-skeleton" aria-hidden="true">
      <div className="venue-card-media crm-skeleton" />
      <div className="venue-card-body">
        <div className="venue-skeleton-line crm-skeleton" />
        <div className="venue-skeleton-line venue-skeleton-line--short crm-skeleton" />
        <div className="venue-skeleton-price crm-skeleton" />
      </div>
    </article>
  )
}

export function VenueGridLoader() {
  const reduced = usePrefersReducedMotion()
  const cards = Array.from({ length: GRID_CARDS }, (_, index) => index)
  return (
    <div
      className={`venue-loader${reduced ? ' venue-loader--static' : ''}`}
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label="Ищем площадки"
    >
      <LoaderKicker size={36} label="Ищем площадки" />
      <div className="site-grid-catalog">
        {cards.map((index) => (
          <SkeletonCard key={index} />
        ))}
      </div>
    </div>
  )
}

export function VenueScheduleLoader({ variant }: { variant: VenueScheduleVariant }) {
  const reduced = usePrefersReducedMotion()
  const caption = SCHEDULE_CAPTION[variant]
  const chips = Array.from({ length: DATE_CHIPS }, (_, index) => index)
  const poker = variant === 'poker'
  const slots = Array.from({ length: poker ? POKER_CARDS : SESSION_CARDS }, (_, index) => index)

  return (
    <div
      className={`venue-loader venue-schedule-loader${reduced ? ' venue-loader--static' : ''}`}
      role="status"
      aria-busy="true"
      aria-live="polite"
      aria-label={caption}
    >
      <LoaderKicker size={48} label={caption} />
      <div className="booking-slots" aria-hidden="true">
        {chips.map((index) => (
          <div key={index} className="venue-schedule-chip crm-skeleton" />
        ))}
      </div>
      {poker ? (
        <div className="venue-schedule-poker" aria-hidden="true">
          {slots.map((index) => (
            <div key={index} className="venue-schedule-poker-card crm-skeleton" />
          ))}
        </div>
      ) : (
        <div className="venue-schedule-sessions" aria-hidden="true">
          {slots.map((index) => (
            <div key={index} className="venue-schedule-session crm-skeleton" />
          ))}
        </div>
      )}
    </div>
  )
}
