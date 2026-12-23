import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MapPin } from 'lucide-react'
import { NoIndexHead, SeoHead } from '../components/SeoHead'
import { FadeImg } from '../components/ui/FadeImg'
import { VenueMap } from '../components/ui/VenueMap'
import { BookingSummaryPanel } from '../components/ui/BookingSummaryPanel'
import { useAuth } from '../contexts/AuthContext'
import { useBookings } from '../contexts/BookingContext'
import { createClientBooking, isPriceChangedError } from '../lib/clientBookings'
import { redirectToYookassa } from '../lib/yookassaPayments'
import { trackBookingSlotSelected } from '../utils/metrika'
import { isAuthExpiredError } from '../lib/authErrors'
import {
  fetchPokerClub,
  formatBuyIn,
  formatPokerMoney,
  formatPokerSeats,
  formatPokerStack,
  defaultPokerDay,
  formatPokerWhen,
  groupPokerTournaments,
  pokerNeedsPay,
  type PokerClub,
  type PokerTournament,
} from '../lib/pokerApi'
import { describeBookingDay } from '../utils/bookingDates'
import { colors } from '../theme/tokens'
import {
  clearBookingDraft,
  loadBookingDraft,
  stashBookingBeforeAuth,
} from '../utils/bookingDraft'
import { VenueScheduleLoader } from '../components/ui/VenueLoaders'

export function PokerClubPage() {
  const { clubId = '' } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { reload } = useBookings()
  const [club, setClub] = useState<PokerClub | null>(null)
  const [tournaments, setTournaments] = useState<PokerTournament[] | null>(null)
  const [selectedId, setSelectedId] = useState('')
  const [day, setDay] = useState('')
  const [error, setError] = useState('')
  const [banner, setBanner] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmedPrice, setConfirmedPrice] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    setClub(null)
    setTournaments(null)
    setError('')
    setSelectedId('')
    setDay('')
    setBanner('')
    fetchPokerClub(clubId)
      .then((detail) => {
        if (!alive) return
        setClub(detail.club)
        setTournaments(detail.tournaments)
        const draft = loadBookingDraft(clubId)
        const saved = draft?.tournamentId || draft?.slot
        const match = detail.tournaments.find((item) => item.id === saved && item.bookable)
        if (match) {
          setSelectedId(match.id)
          setDay(formatPokerWhen(match.startTime).date)
          setBanner('Вы вошли — проверьте турнир и продолжите')
          clearBookingDraft()
        } else {
          setDay(defaultPokerDay(groupPokerTournaments(detail.tournaments)))
        }
      })
      .catch((err: Error) => {
        if (alive) setError(err.message || 'Не удалось загрузить клуб')
      })
    return () => {
      alive = false
    }
  }, [clubId])

  const groups = groupPokerTournaments(tournaments ?? [])
  const activeDay = groups.some((group) => group.key === day) ? day : defaultPokerDay(groups)
  const dayTournaments = groups.find((group) => group.key === activeDay)?.items ?? []
  const selected = dayTournaments.find((item) => item.id === selectedId) ?? null

  function selectDay(iso: string) {
    setDay(iso)
    const next = groups.find((group) => group.key === iso)?.items ?? []
    if (!next.some((item) => item.id === selectedId)) setSelectedId('')
  }

  function redirectGuest() {
    if (!selected || !club) return
    const when = formatPokerWhen(selected.startTime)
    stashBookingBeforeAuth({
      venueId: club.id,
      tournamentId: selected.id,
      dateIso: when.date || '2026-01-01',
      slot: selected.id,
      durationMinutes: 60,
      returnPath: `/poker/${club.id}/`,
    })
    navigate('/register', { state: { from: `/poker/${club.id}/` } })
  }

  async function confirm() {
    if (!selected || !club) return
    if (!selected.bookable) return
    if (!isAuthenticated) {
      redirectGuest()
      return
    }
    setBusy(true)
    setError('')
    const when = formatPokerWhen(selected.startTime)
    try {
      const booking = await createClientBooking({
        venueRef: `poker:${selected.id}`,
        venueName: club.name,
        venueKind: 'poker',
        venueSport: selected.name,
        venueAddress: club.address,
        date: when.date,
        time: when.time || '00:00',
        durationMinutes: 60,
        price: confirmedPrice ?? selected.entryFee,
        priceConfirmed: confirmedPrice != null,
        paymentMethod: pokerNeedsPay(selected) ? 'online' : 'cash',
        guests: 1,
        comment: `Турнир: ${selected.name}`,
      })
      if (!pokerNeedsPay(selected)) {
        await reload()
        setBanner('Запись принята. Оплата не нужна.')
        return
      }
      await redirectToYookassa(booking.id)
    } catch (err) {
      if (isAuthExpiredError(err)) {
        redirectGuest()
        return
      }
      if (isPriceChangedError(err)) {
        setConfirmedPrice(err.price)
        setError(`Стоимость изменилась: ${err.price.toLocaleString('ru-RU')} ₽. Нажмите ещё раз, чтобы подтвердить новую сумму.`)
        return
      }
      setError(err instanceof Error ? err.message : 'Не удалось оформить запись')
    } finally {
      setBusy(false)
    }
  }

  const title = club?.name || 'Покер-клуб'
  const until = selected ? formatPokerWhen(selected.registrationEnd) : null
  const start = selected ? formatPokerWhen(selected.startTime) : null

  return (
    <div className="booking-layout">
      {!club && error ? (
        <NoIndexHead title="Клуб не найден" />
      ) : (
        <SeoHead title={`${title} — турниры`} description={`Турниры ${title}. Запись и оплата на BookinGo.`} path={`/poker/${clubId}/`} />
      )}
      <div className="booking-main">
        <div className="site-container booking-pool" style={{ paddingTop: 12, paddingBottom: 48 }}>
          <button type="button" className="booking-back" onClick={() => navigate(-1)}>
            <ArrowLeft size={18} /> Назад
          </button>

          <div className="booking-hero booking-hero--poker">
            <div className="booking-hero-image booking-poker-cover">
              {club?.logoUrl && <FadeImg src={club.logoUrl} alt="" />}
            </div>
            <div className="booking-hero-info">
              <span className="booking-poker-chip">♠ Покер</span>
              <h1>{title}</h1>
              {club && (
                <div className="booking-hero-meta">
                  <span><MapPin size={15} color={colors.green} /> {club.address}{club.city ? `, ${club.city}` : ''}</span>
                </div>
              )}
            </div>
          </div>

          <p className="booking-poker-note" data-testid="poker-note" style={{ color: colors.muted, fontSize: 14, lineHeight: 1.5, margin: '0 0 16px' }}>
            Запись на турнир — на BookinGo. Если для турнира нужна оплата, взнос платится онлайн при записи. Спортивный покер проходит без денежных ставок.
          </p>

          {banner && <p role="status" style={{ color: '#86efac', fontWeight: 600 }}>{banner}</p>}

          {tournaments === null && !error && <VenueScheduleLoader variant="poker" />}
          {error && <p style={{ color: '#f87171' }}>{error}</p>}

          {tournaments !== null && (
          <section className="booking-pool-dates" data-testid="poker-dates" style={{ marginBottom: 18 }}>
            <div className="booking-section-head">
              <div>
                <h2>Выберите дату</h2>
                <p>Сначала день, затем турнир</p>
              </div>
            </div>
            <div className="booking-slots">
              {groups.map((group) => {
                const chip = describeBookingDay(group.key)
                const active = group.key === activeDay
                return (
                  <button
                    key={group.key}
                    type="button"
                    data-testid={`poker-day-${group.key}`}
                    className={`booking-slot booking-slot--poker ${active ? 'booking-slot--active' : ''}`}
                    onClick={() => selectDay(group.key)}
                  >
                    <span style={{ display: 'block', fontSize: 12, opacity: 0.8, marginBottom: 4 }}>{chip.label}</span>
                    <span style={{ display: 'block', fontSize: 18, fontWeight: 800 }}>{chip.day}</span>
                  </button>
                )
              })}
            </div>
          </section>
          )}

          {tournaments !== null && (
          <section data-testid="poker-tournaments" style={{ marginBottom: 24 }}>
            <h2 style={{ marginBottom: 4 }}>Турниры</h2>
            <p style={{ color: colors.muted, fontSize: 14, marginBottom: 8 }}>
              {activeDay ? groups.find((group) => group.key === activeDay)?.heading : 'Выберите дату'}
            </p>
            <div style={{ display: 'grid', gap: 10 }}>
              {dayTournaments.map((tournament) => {
                    const when = formatPokerWhen(tournament.startTime)
                    const late = formatPokerWhen(tournament.registrationEnd)
                    const active = tournament.id === selectedId
                    const stack = formatPokerStack(tournament.startingStack)
                    const seatsLine = formatPokerSeats(tournament)
                    return (
                      <button
                        key={tournament.id}
                        type="button"
                        className={`booking-poker-card${active ? ' is-active' : ''}`}
                        disabled={!tournament.bookable}
                        onClick={() => {
                          setSelectedId(tournament.id)
                          if (club) trackBookingSlotSelected('poker', club.id, tournament.id)
                        }}
                      >
                        <div className="booking-poker-card-top">
                          <div>
                            <div className="booking-poker-time">{when.time || '—'}</div>
                            <div className="booking-poker-name">{tournament.name}</div>
                          </div>
                          <div className="booking-poker-buyin">{formatBuyIn(tournament.entryFee)}</div>
                        </div>
                        {tournament.description && (
                          <p className="booking-poker-desc">{tournament.description}</p>
                        )}
                        <div className="booking-poker-stats">
                          <div className="booking-poker-stat">
                            <span>Бай-ин</span>
                            <strong>{formatBuyIn(tournament.entryFee)}</strong>
                          </div>
                          <div className="booking-poker-stat">
                            <span>Стек</span>
                            <strong>{stack || '—'}</strong>
                          </div>
                          <div className="booking-poker-stat">
                            <span>Игроков</span>
                            <strong>{tournament.maxParticipants ? `${tournament.maxParticipants} max` : '—'}</strong>
                          </div>
                          <div className="booking-poker-stat">
                            <span>Запись до</span>
                            <strong>{late.time || '—'}</strong>
                          </div>
                        </div>
                        {tournament.reentryFee > 0 && (
                          <p className="booking-poker-site">Реэнтри {formatPokerMoney(tournament.reentryFee)} — в клубе</p>
                        )}
                        {seatsLine ? <p className="booking-poker-seats">{seatsLine}</p> : null}
                        {!tournament.bookable && tournament.reason && tournament.reason !== seatsLine ? (
                          <p className="booking-poker-reason">{tournament.reason}</p>
                        ) : null}
                      </button>
                    )
                  })}
            </div>
          </section>
          )}

          <section className="booking-section" data-testid="poker-map-section">
            <h2 style={{ marginBottom: 12 }}>Расположение</h2>
            {club && (
              <VenueMap address={club.address} city={club.city} lat={club.lat} lng={club.lon} />
            )}
          </section>
        </div>
      </div>
      <BookingSummaryPanel
        venueName={title}
        venueMeta={club ? `${club.city} · ${club.address}` : ''}
        venueImage="linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)"
        metaChips={[]}
        lines={selected ? [
          { id: 'when', label: start?.label || selected.name, value: until?.time ? `до ${until.time}` : '' },
          { id: selected.id, label: selected.name, value: formatBuyIn(selected.entryFee) },
        ] : []}
        emptyMessage="Турнир не выбран"
        total={selected?.entryFee || 0}
        buttonLabel={selected && pokerNeedsPay(selected) ? 'Записаться и оплатить' : 'Записаться'}
        buttonDisabled={!selected || !selected.bookable || busy}
        payBlockedMessage={
          selected && selected.bookable && pokerNeedsPay(selected) && !(selected.entryFee > 0)
            ? 'Стоимость участия не указана, оплата недоступна'
            : null
        }
        onConfirm={() => { void confirm() }}
        error={error || (selected && !selected.bookable ? selected.reason : null)}
      />
    </div>
  )
}
