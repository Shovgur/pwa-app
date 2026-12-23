import { placesLabel } from '../utils/ruPlural'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MapPin, ShieldCheck, ShieldX } from 'lucide-react'
import { NoIndexHead, SeoHead } from '../components/SeoHead'
import { colors } from '../theme/tokens'
import { FadeImg } from '../components/ui/FadeImg'
import { VenueMap } from '../components/ui/VenueMap'
import { BookingSummaryPanel } from '../components/ui/BookingSummaryPanel'
import { useAuth } from '../contexts/AuthContext'
import { useBookings } from '../contexts/BookingContext'
import { createClientBooking, isPriceChangedError } from '../lib/clientBookings'
import { redirectToYookassa } from '../lib/yookassaPayments'
import { isAuthExpiredError } from '../lib/authErrors'
import { poolImage } from '../lib/poolVisuals'
import { describeBookingDay, formatBookingDisplayDate } from '../utils/bookingDates'
import {
  fetchPoolDetail,
  peekPool,
  quotePool,
  sessionClock,
  sessionDay,
  type PoolComplex,
  type PoolSession,
} from '../lib/poolsApi'
import {
  clearBookingDraft,
  loadBookingDraft,
  stashBookingBeforeAuth,
} from '../utils/bookingDraft'
import { VenueScheduleLoader } from '../components/ui/VenueLoaders'
import { trackBookingSlotSelected } from '../utils/metrika'

export function PoolDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { reload } = useBookings()
  const [pool, setPool] = useState<PoolComplex | null>(() => (id ? peekPool(id) : null))
  const [sessions, setSessions] = useState<PoolSession[] | null>(null)
  const [error, setError] = useState('')
  const [day, setDay] = useState('')
  const [session, setSession] = useState<PoolSession | null>(null)
  const [adults, setAdults] = useState(1)
  const [kids, setKids] = useState(0)
  const [busy, setBusy] = useState(false)
  const [bookError, setBookError] = useState('')
  const [confirmedPrice, setConfirmedPrice] = useState<number | null>(null)
  const [restoreBanner, setRestoreBanner] = useState<'ready' | 'slot_taken' | null>(null)
  const restoreTried = useRef(false)

  useEffect(() => {
    if (!id) return
    let alive = true
    setPool(peekPool(id))
    setSessions(null)
    setSession(null)
    setError('')
    setRestoreBanner(null)
    restoreTried.current = false
    fetchPoolDetail(id)
      .then((next) => {
        if (!alive) return
        setPool(next.pool)
        setSessions(next.sessions)
        setDay(next.sessions[0] ? sessionDay(next.sessions[0].start) : '')
      })
      .catch((err) => { if (alive) setError(err instanceof Error ? err.message : 'Бассейн не найден') })
    return () => { alive = false }
  }, [id])

  useEffect(() => {
    if (!isAuthenticated || !pool || sessions === null || restoreTried.current) return
    restoreTried.current = true
    const draft = loadBookingDraft(pool.code)
    if (!draft) return
    const match = sessions.find((item) => item.start === draft.slot)
    if (match) {
      setDay(sessionDay(match.start))
      setSession(match)
      if (draft.adults != null) setAdults(draft.adults)
      if (draft.kids != null && match.priceKid > 0) setKids(draft.kids)
      setRestoreBanner('ready')
    } else if (sessions.some((item) => sessionDay(item.start) === draft.dateIso)) {
      setDay(draft.dateIso)
      setSession(null)
      setRestoreBanner('slot_taken')
    } else {
      setRestoreBanner('slot_taken')
    }
    clearBookingDraft()
  }, [isAuthenticated, pool, sessions])

  const days = useMemo(() => {
    const unique = new Set((sessions ?? []).map((item) => sessionDay(item.start)))
    return [...unique]
  }, [sessions])

  const daySessions = useMemo(
    () => (sessions ?? []).filter((item) => sessionDay(item.start) === day),
    [sessions, day],
  )

  const kidsAllowed = Boolean(session && session.priceKid > 0)
  const kidsCount = kidsAllowed ? kids : 0
  const guests = adults + kidsCount
  const total = session ? quotePool(session, adults, kidsCount) : 0
  const bookable = pool?.bookable === true
  const canPay = bookable && Boolean(session && session.places >= guests && guests > 0)
  const image = pool ? poolImage(pool) : null

  function redirectGuestToRegister() {
    if (!session || !pool) return
    const returnPath = `/pools/${pool.code}/`
    stashBookingBeforeAuth({
      venueId: pool.code,
      dateIso: sessionDay(session.start),
      slot: session.start,
      durationMinutes: pool.durationMinutes || 60,
      returnPath,
      adults,
      kids: kidsCount,
    })
    navigate('/register', { state: { from: returnPath } })
  }

  async function pay() {
    if (!session || !pool || !pool.bookable || !canPay) return
    if (!isAuthenticated) {
      redirectGuestToRegister()
      return
    }
    setBusy(true)
    setBookError('')
    try {
      const created = await createClientBooking({
        venueRef: `basseiny:${pool.code}`,
        venueName: pool.name,
        venueKind: 'pool',
        venueSport: 'Бассейн',
        venueAddress: pool.address,
        venueEmoji: '🏊',
        date: sessionDay(session.start),
        time: sessionClock(session.start),
        durationMinutes: pool.durationMinutes || 60,
        price: confirmedPrice ?? total,
        priceConfirmed: confirmedPrice != null,
        paymentMethod: 'online',
        adults,
        kids: kidsCount,
        sessionStart: session.start,
      })
      await reload()
      const left = await redirectToYookassa(created.id)
      if (left === 'paid') {
        navigate('/dashboard/bookings')
        return
      }
      if (left !== 'redirect') setBookError('Не удалось открыть оплату')
    } catch (err) {
      if (isAuthExpiredError(err)) {
        redirectGuestToRegister()
        return
      }
      if (isPriceChangedError(err)) {
        setConfirmedPrice(err.price)
        setBookError(`Стоимость изменилась: ${err.price.toLocaleString('ru-RU')} ₽. Нажмите оплату ещё раз, чтобы подтвердить новую сумму.`)
        return
      }
      setBookError(err instanceof Error ? err.message : 'Не удалось создать бронь')
    } finally {
      setBusy(false)
    }
  }

  if (!pool && error) {
    return (
      <div className="page-center">
        <NoIndexHead title="Бассейн не найден" />
        <p style={{ color: colors.muted, marginBottom: 16 }}>{error}</p>
        <button type="button" className="booking-back" onClick={() => navigate('/catalog/?type=pool')}>
          <ArrowLeft size={18} /> К бассейнам
        </button>
      </div>
    )
  }

  const title = pool?.name || 'Бассейн'

  return (
    <div className="booking-layout">
      <SeoHead
        title={`${title} — расписание и билеты онлайн`}
        description={`Сеансы ${title}. ${pool?.address || ''}. Оплата на BookinGo.`}
        path={`/pools/${id || ''}/`}
      />
      <div className="booking-main">
        <div className="site-container booking-pool" style={{ paddingTop: 12, paddingBottom: 48 }}>
          <button type="button" className="booking-back" onClick={() => navigate(-1)}>
            <ArrowLeft size={18} /> Назад
          </button>
          <div className="booking-hero booking-hero--pool">
            <div className="booking-hero-image" style={{ background: 'linear-gradient(135deg, #0c4a6e 0%, #164e63 100%)' }}>
              {image && (
                <FadeImg src={image} alt="" loading="eager" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 62%' }} />
              )}
              <span className="booking-hero-badge">🏊 Бассейн</span>
              <div className="booking-hero-info">
                <h1>{title}</h1>
                {pool && (
                  <div className="booking-hero-meta">
                    <span><MapPin size={15} color={colors.green} /> {pool.address}</span>
                    <span>{pool.medCert ? <ShieldCheck size={15} /> : <ShieldX size={15} />} {pool.medCert ? 'Нужна медсправка' : 'Справка не нужна'}</span>
                  </div>
                )}
              </div>
            </div>

            <div className="booking-pool-dates" data-testid="pool-dates-section">
              <div className="booking-section-head">
                <div>
                  <h2>Выберите дату</h2>
                  <p>Ближайшие доступные дни</p>
                </div>
              </div>
              {sessions === null && !error && <VenueScheduleLoader variant="pool" />}
              {error && <p style={{ color: '#f87171' }}>{error}</p>}
              {sessions !== null && (
                <div className="booking-slots">
                  {days.map((iso) => {
                    const chip = describeBookingDay(iso)
                    return (
                      <button
                        key={iso}
                        type="button"
                        className={`booking-slot booking-slot--green ${day === iso ? 'booking-slot--active' : ''}`}
                        onClick={() => { setDay(iso); setSession(null); setKids(0) }}
                      >
                        <span style={{ display: 'block', fontSize: 12, opacity: 0.8, marginBottom: 4 }}>{chip.label}</span>
                        <span style={{ display: 'block', fontSize: 18, fontWeight: 800 }}>{chip.day}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {restoreBanner && (
            <div
              role="status"
              style={{
                marginBottom: 16,
                padding: '12px 16px',
                borderRadius: 12,
                border: restoreBanner === 'ready'
                  ? '1px solid rgba(34,197,94,0.35)'
                  : '1px solid rgba(251,191,36,0.35)',
                background: restoreBanner === 'ready'
                  ? 'rgba(34,197,94,0.12)'
                  : 'rgba(251,191,36,0.1)',
                color: restoreBanner === 'ready' ? '#86efac' : '#fcd34d',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {restoreBanner === 'ready'
                ? 'Вы вошли — проверьте детали и нажмите Оплатить'
                : 'Выбранный сеанс недоступен — выберите другое время'}
            </div>
          )}

          {sessions !== null && (
          <section className="booking-section booking-pool-slots" data-testid="pool-slots-section">
            <div className="booking-section-head">
              <div>
                <h2>Сеансы</h2>
                <p>{day ? `${describeBookingDay(day).label}, ${formatBookingDisplayDate(day)}` : 'Выберите удобное время'}</p>
              </div>
            </div>
            {daySessions.length === 0 && <p style={{ color: colors.muted }}>На эту неделю сеансов нет</p>}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
              {daySessions.map((item) => {
                const open = item.places > 0
                const selected = session?.start === item.start
                return (
                  <button
                    key={item.start}
                    type="button"
                    disabled={!open}
                    onClick={() => { setSession(item); if (item.priceKid <= 0) setKids(0); if (pool) trackBookingSlotSelected('pool', pool.code, item.start) }}
                    style={{
                      textAlign: 'left',
                      borderRadius: 14,
                      padding: '12px 14px',
                      cursor: open ? 'pointer' : 'not-allowed',
                      opacity: open ? 1 : 0.45,
                      border: selected ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.08)',
                      background: selected ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.04)',
                      color: '#fff',
                      fontFamily: 'inherit',
                    }}
                  >
                    <div style={{ fontWeight: 800 }}>{sessionClock(item.start)}–{sessionClock(item.finish)}</div>
                    <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>{item.sexLabel} · {placesLabel(item.places)}</div>
                    <div style={{ fontSize: 13, marginTop: 6 }}>
                      {item.price} ₽{item.priceKid > 0 ? ` · дети ${item.priceKid} ₽` : ''}
                    </div>
                  </button>
                )
              })}
            </div>
          </section>
          )}

          {pool?.address && (
            <section className="booking-section" data-testid="pool-map-section">
              <div className="booking-section-head">
                <div>
                  <h2>Расположение</h2>
                  <p>{pool.address}</p>
                </div>
              </div>
              <VenueMap
                address={pool.address}
                city={pool.city}
                lat={pool.lat}
                lng={pool.lon}
                height={280}
              />
            </section>
          )}
        </div>
      </div>

      <BookingSummaryPanel
        venueName={title}
        venueMeta="Бассейн"
        venueImage={image ? `url("${image}") center/cover` : 'linear-gradient(135deg, #0c4a6e 0%, #164e63 100%)'}
        metaChips={[]}
        lines={[
          {
            id: 'session',
            label: 'Сеанс',
            value: session
              ? `${describeBookingDay(sessionDay(session.start)).label}, ${formatBookingDisplayDate(sessionDay(session.start))} · ${sessionClock(session.start)}`
              : 'Не выбран',
          },
          { id: 'cert', label: 'Медсправка', value: pool?.medCert ? 'Нужна' : 'Не нужна' },
        ]}
        extra={(
          <>
            <GuestRow label="Взрослые" value={adults} min={1} onChange={setAdults} />
            {kidsAllowed && <GuestRow label="Дети" value={kids} min={0} onChange={setKids} />}
          </>
        )}
        total={total}
        buttonLabel={
          !bookable ? 'Оплата пока не открыта'
          : busy ? 'Открываем оплату…'
          : 'Оплатить'
        }
        buttonDisabled={!bookable || !canPay || busy}
        payBlockedMessage={bookable && canPay && total <= 0 ? 'Стоимость сеанса не определена, оплата недоступна' : null}
        onConfirm={() => void pay()}
        error={bookError}
        footerNote={bookable
          ? 'Оплата на BookinGo'
          : 'Бассейн можно посмотреть. Оплата для него ещё не открыта.'}
      />
    </div>
  )
}

function GuestRow({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <div className="pool-guest-row">
      <span>{label}</span>
      <div className="pool-guest-stepper">
        <button type="button" aria-label={`Меньше: ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
        <strong>{value}</strong>
        <button type="button" aria-label={`Больше: ${label}`} disabled={value >= 10} onClick={() => onChange(Math.min(10, value + 1))}>+</button>
      </div>
    </div>
  )
}
