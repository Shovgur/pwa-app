import { placesLabel } from '../../utils/ruPlural'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { Navigation, X } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useBookings } from '../../contexts/BookingContext'
import { createClientBooking, isPriceChangedError } from '../../lib/clientBookings'
import { isAuthExpiredError } from '../../lib/authErrors'
import type { CabinetItem } from '../../lib/cabinetCatalog'
import { useCabinetSheet } from '../../hooks/useCabinetSheet'
import {
  fetchPokerClub,
  formatBuyIn,
  formatPokerMoney,
  formatPokerSeats,
  formatPokerStack,
  formatPokerWhen,
  groupPokerTournaments,
  pokerNeedsPay,
  type PokerTournament,
} from '../../lib/pokerApi'
import {
  fetchPoolDetail,
  quotePool,
  sessionClock,
  sessionDay,
  type PoolSession,
} from '../../lib/poolsApi'
import { redirectToYookassa } from '../../lib/yookassaPayments'
import { describeBookingDay } from '../../utils/bookingDates'
import { stashBookingBeforeAuth } from '../../utils/bookingDraft'
import { openYandexRoute } from '../../utils/yandexRoute'
import { VenueScheduleLoader } from '../ui/VenueLoaders'

function SheetHero({ item }: { item: CabinetItem }) {
  const [broken, setBroken] = useState(false)
  const poker = item.kind === 'poker'
  const showImage = Boolean(item.image) && !broken
  return (
    <div className={`cabinet-sheet-hero${poker ? ' is-poker' : ''}`} style={!poker && !showImage ? { background: item.gradient } : undefined}>
      {showImage && (
        <img
          src={item.image}
          alt=""
          className={poker || item.imageFit === 'contain' ? 'is-logo' : 'is-cover'}
          onError={() => setBroken(true)}
        />
      )}
      {!showImage && <span className="cabinet-sheet-hero-fallback" aria-hidden>{poker ? '♠' : '🏊'}</span>}
    </div>
  )
}

export function CabinetSheetHost({ items, loading = false }: { items: CabinetItem[]; loading?: boolean }) {
  const { target, close } = useCabinetSheet()
  if (!target) return null
  const item = items.find((row) => row.kind === target.kind && row.ref === target.id)
  if (!item) {
    if (!loading) return null
    return createPortal(
      <div className="court-sheet-overlay" onClick={close}>
        <div role="dialog" aria-label="Загрузка" className="court-sheet court-sheet--live" onClick={(event) => event.stopPropagation()}>
          <VenueScheduleLoader variant="venue" />
        </div>
      </div>,
      document.body,
    )
  }
  return <CabinetBookingSheet item={item} onClose={close} />
}

export function CabinetBookingSheet({ item, onClose }: { item: CabinetItem; onClose: () => void }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { isAuthenticated } = useAuth()
  const { reload } = useBookings()
  const [error, setError] = useState('')
  const [confirmedPrice, setConfirmedPrice] = useState<number | null>(null)
  const [banner, setBanner] = useState('')
  const [busy, setBusy] = useState(false)
  const [sessions, setSessions] = useState<PoolSession[] | null>(null)
  const [medCert, setMedCert] = useState(false)
  const [duration, setDuration] = useState(60)
  const [bookablePool, setBookablePool] = useState(true)
  const [day, setDay] = useState('')
  const [session, setSession] = useState<PoolSession | null>(null)
  const [adults] = useState(1)
  const [tournaments, setTournaments] = useState<PokerTournament[] | null>(null)
  const [tournamentId, setTournamentId] = useState('')

  useEffect(() => {
    let alive = true
    setError('')
    setBanner('')
    setSessions(null)
    setTournaments(null)
    setSession(null)
    setTournamentId('')
    const load = item.kind === 'pool'
      ? fetchPoolDetail(item.ref).then((detail) => {
        if (!alive) return
        setMedCert(detail.pool.medCert)
        setDuration(detail.pool.durationMinutes || 60)
        setBookablePool(detail.pool.bookable !== false)
        setSessions(detail.sessions)
        setDay(detail.sessions[0] ? sessionDay(detail.sessions[0].start) : '')
      })
      : fetchPokerClub(item.ref).then((detail) => {
        if (!alive) return
        setTournaments(detail.tournaments)
      })
    load.catch((err: Error) => {
      if (alive) setError(err.message || 'Не удалось загрузить')
    })
    return () => { alive = false }
  }, [item.kind, item.ref])

  const poolDays = useMemo(() => [...new Set((sessions ?? []).map((row) => sessionDay(row.start)))], [sessions])
  const daySessions = (sessions ?? []).filter((row) => sessionDay(row.start) === day)
  const pokerDays = groupPokerTournaments(tournaments ?? [])
  const activePokerDay = pokerDays.some((group) => group.key === day) ? day : pokerDays[0]?.key || ''
  const dayTournaments = pokerDays.find((group) => group.key === activePokerDay)?.items ?? []
  const selectedTournament = dayTournaments.find((row) => row.id === tournamentId) ?? null
  const total = session ? quotePool(session, adults, 0) : 0

  function returnPath() {
    const params = new URLSearchParams(location.search)
    params.set('sheet', `${item.kind}:${item.ref}`)
    return `${location.pathname}?${params.toString()}`
  }

  function sendGuest(slot: string, dateIso: string) {
    stashBookingBeforeAuth({
      venueId: item.ref,
      dateIso,
      slot,
      durationMinutes: duration,
      returnPath: returnPath(),
      adults,
      tournamentId: item.kind === 'poker' ? slot : undefined,
    })
    onClose()
    navigate('/register', { state: { from: returnPath() } })
  }

  async function bookPool() {
    if (!session || !bookablePool) return
    if (!isAuthenticated) {
      sendGuest(session.start, sessionDay(session.start))
      return
    }
    setBusy(true)
    setError('')
    try {
      const created = await createClientBooking({
        venueRef: `basseiny:${item.ref}`,
        venueName: item.title,
        venueKind: 'pool',
        venueSport: 'Бассейн',
        venueAddress: item.location,
        date: sessionDay(session.start),
        time: sessionClock(session.start),
        durationMinutes: duration,
        price: confirmedPrice ?? total,
        priceConfirmed: confirmedPrice != null,
        paymentMethod: 'online',
        adults,
        kids: 0,
        sessionStart: session.start,
      })
      await reload()
      await redirectToYookassa(created.id)
    } catch (err) {
      if (isAuthExpiredError(err)) {
        sendGuest(session.start, sessionDay(session.start))
        return
      }
      if (isPriceChangedError(err)) {
        setConfirmedPrice(err.price)
        setError(`Стоимость изменилась: ${err.price.toLocaleString('ru-RU')} ₽. Нажмите ещё раз, чтобы подтвердить новую сумму.`)
        return
      }
      setError(err instanceof Error ? err.message : 'Не удалось создать бронь')
    } finally {
      setBusy(false)
    }
  }

  async function bookPoker() {
    if (!selectedTournament || !selectedTournament.bookable) return
    const when = formatPokerWhen(selectedTournament.startTime)
    if (!isAuthenticated) {
      sendGuest(selectedTournament.id, when.date || '2026-01-01')
      return
    }
    setBusy(true)
    setError('')
    try {
      const booking = await createClientBooking({
        venueRef: `poker:${selectedTournament.id}`,
        venueName: item.title,
        venueKind: 'poker',
        venueSport: selectedTournament.name,
        venueAddress: item.location,
        date: when.date,
        time: when.time || '00:00',
        durationMinutes: 60,
        price: confirmedPrice ?? selectedTournament.entryFee,
        priceConfirmed: confirmedPrice != null,
        paymentMethod: pokerNeedsPay(selectedTournament) ? 'online' : 'cash',
        guests: 1,
        comment: `Турнир: ${selectedTournament.name}`,
      })
      if (!pokerNeedsPay(selectedTournament)) {
        await reload()
        setBanner('Заявка принята. Оплата не нужна.')
        return
      }
      await redirectToYookassa(booking.id)
    } catch (err) {
      if (isAuthExpiredError(err)) {
        sendGuest(selectedTournament.id, when.date || '2026-01-01')
        return
      }
      if (isPriceChangedError(err)) {
        setConfirmedPrice(err.price)
        setError(`Стоимость изменилась: ${err.price.toLocaleString('ru-RU')} ₽. Нажмите ещё раз, чтобы подтвердить новую сумму.`)
        return
      }
      setError(err instanceof Error ? err.message : 'Не удалось создать запись')
    } finally {
      setBusy(false)
    }
  }

  const sheet = (
    <div className="court-sheet-overlay" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        className="court-sheet court-sheet--live"
        onClick={(event) => event.stopPropagation()}
      >
        <button type="button" className="cabinet-sheet-close" aria-label="Закрыть" onClick={onClose}>
          <X size={18} />
        </button>
        <div className="cabinet-sheet-handle" />
        <div className="cabinet-sheet-layout">
          <SheetHero item={item} />
          <div className="cabinet-sheet-main">
        <div className="cabinet-sheet-head">
          <div className="cabinet-sheet-title">{item.title}</div>
          <div className="cabinet-sheet-address">{item.location}</div>
        </div>
        <div className="cabinet-sheet-scroll">
          {item.kind === 'pool' && sessions === null && !error && <VenueScheduleLoader variant="pool" />}
          {item.kind === 'poker' && tournaments === null && !error && <VenueScheduleLoader variant="poker" />}
          {error && <p style={{ color: '#f87171' }}>{error}</p>}
          {banner && <p role="status" style={{ color: '#86efac' }}>{banner}</p>}
          {item.kind === 'pool' && sessions !== null && (
            <>
              <p style={{ color: '#94a3b8', fontSize: 13 }}>{medCert ? 'Нужна медсправка' : 'Справка не нужна'}</p>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '10px 0' }}>
                {poolDays.map((iso) => (
                  <button key={iso} type="button" onClick={() => { setDay(iso); setSession(null) }} style={chip(iso === day)}>
                    {describeBookingDay(iso).label}
                  </button>
                ))}
              </div>
              {daySessions.map((row) => (
                <button
                  key={row.start}
                  type="button"
                  disabled={row.places < 1}
                  onClick={() => setSession(row)}
                  style={choice(session?.start === row.start)}
                >
                  <strong>{sessionClock(row.start)}–{sessionClock(row.finish)}</strong>
                  <span>{placesLabel(row.places)} · {row.price.toLocaleString('ru-RU')} ₽</span>
                </button>
              ))}
            </>
          )}
          {item.kind === 'poker' && tournaments !== null && (
            <>
              <div style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '10px 0' }}>
                {pokerDays.map((group) => (
                  <button key={group.key} type="button" onClick={() => { setDay(group.key); setTournamentId('') }} style={chip(group.key === activePokerDay)}>
                    {group.heading}
                  </button>
                ))}
              </div>
              {dayTournaments.map((row) => {
                const when = formatPokerWhen(row.startTime)
                const late = formatPokerWhen(row.registrationEnd)
                const seatsLine = formatPokerSeats(row)
                const stack = formatPokerStack(row.startingStack)
                return (
                  <button
                    key={row.id}
                    type="button"
                    className={`booking-poker-card${row.id === tournamentId ? ' is-active' : ''}`}
                    disabled={!row.bookable}
                    onClick={() => setTournamentId(row.id)}
                  >
                    <div className="booking-poker-card-top">
                      <div>
                        <div className="booking-poker-time">{when.time || '—'}</div>
                        <div className="booking-poker-name">{row.name}</div>
                      </div>
                      <div className="booking-poker-buyin">{formatBuyIn(row.entryFee)}</div>
                    </div>
                    {row.description ? <p className="booking-poker-desc">{row.description}</p> : null}
                    <div className="booking-poker-stats">
                      <div className="booking-poker-stat"><span>Бай-ин</span><strong>{formatBuyIn(row.entryFee)}</strong></div>
                      <div className="booking-poker-stat"><span>Стек</span><strong>{stack || '—'}</strong></div>
                      <div className="booking-poker-stat"><span>Игроков</span><strong>{row.maxParticipants ? `${row.maxParticipants} max` : '—'}</strong></div>
                      <div className="booking-poker-stat"><span>Запись до</span><strong>{late.time || '—'}</strong></div>
                    </div>
                    {row.reentryFee > 0 && (
                      <p className="booking-poker-site">Реэнтри {formatPokerMoney(row.reentryFee)} — в клубе</p>
                    )}
                    {seatsLine ? <p className="booking-poker-seats">{seatsLine}</p> : null}
                  </button>
                )
              })}
            </>
          )}
        </div>
        <div className="court-sheet-footer cabinet-sheet-footer" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {item.lat != null && item.lng != null && (
            <button type="button" onClick={() => openYandexRoute(item.lat as number, item.lng as number)} style={routeButton}>
              <Navigation size={16} /> Проложить маршрут
            </button>
          )}
          {item.kind === 'pool' && (
            <button type="button" disabled={!session || busy || !bookablePool} onClick={() => { void bookPool() }} style={payButton}>
              {session ? `Оплатить ${total.toLocaleString('ru-RU')} ₽` : 'Выберите сеанс'}
            </button>
          )}
          {item.kind === 'poker' && (
            <button type="button" disabled={!selectedTournament?.bookable || busy} onClick={() => { void bookPoker() }} style={payButton}>
              {selectedTournament && pokerNeedsPay(selectedTournament) ? 'Оплатить' : 'Оставить заявку'}
            </button>
          )}
        </div>
          </div>
        </div>
      </div>
    </div>
  )

  return createPortal(sheet, document.body)
}

const routeButton: CSSProperties = {
  width: '100%',
  minHeight: 44,
  borderRadius: 12,
  border: '1px solid rgba(34,197,94,0.35)',
  background: 'transparent',
  color: '#86efac',
  fontWeight: 700,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 8,
  cursor: 'pointer',
}

const payButton: CSSProperties = {
  width: '100%',
  minHeight: 48,
  borderRadius: 12,
  border: 'none',
  background: '#22c55e',
  color: '#052e16',
  fontWeight: 800,
  cursor: 'pointer',
}

function chip(active: boolean): CSSProperties {
  return {
    flexShrink: 0,
    minHeight: 40,
    padding: '8px 12px',
    borderRadius: 999,
    border: active ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.1)',
    background: active ? 'rgba(34,197,94,0.15)' : 'transparent',
    color: '#e2e8f0',
    cursor: 'pointer',
  }
}

function choice(active: boolean): CSSProperties {
  return {
    width: '100%',
    textAlign: 'left',
    marginBottom: 8,
    padding: '12px 14px',
    borderRadius: 14,
    border: active ? '1px solid #22c55e' : '1px solid rgba(255,255,255,0.08)',
    background: '#1e293b',
    color: '#e2e8f0',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    cursor: 'pointer',
  }
}
