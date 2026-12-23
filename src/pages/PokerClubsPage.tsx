import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SeoHead } from '../components/SeoHead'
import { fetchPokerClubs, type PokerClub } from '../lib/pokerApi'
import { colors } from '../theme/tokens'
import { VenueGridLoader } from '../components/ui/VenueLoaders'

export function PokerClubsPage() {
  const [clubs, setClubs] = useState<PokerClub[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetchPokerClubs()
      .then((rows) => {
        if (alive) setClubs(rows)
      })
      .catch((err: Error) => {
        if (alive) setError(err.message || 'Не удалось загрузить клубы')
      })
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="site-container" style={{ paddingTop: 32, paddingBottom: 64 }}>
      <SeoHead title="Покер-клубы" description="Турниры Friendly Poker. Запись и оплата на BookinGo." path="/poker/" />
      <h1 className="page-title" style={{ fontSize: 36, fontWeight: 800, marginBottom: 8 }}>Покер</h1>
      <p style={{ color: colors.muted, marginBottom: 24 }}>Клубы Friendly Poker. Запись на турнир — на BookinGo. Спортивный покер без денежных ставок.</p>
      {error && <p style={{ color: '#f87171' }}>{error}</p>}
      {clubs === null && !error ? (
        <VenueGridLoader />
      ) : (
        <div className="site-grid-catalog">
          {(clubs ?? []).map((club) => (
            <Link key={club.id} to={`/poker/${club.id}/`} className="venue-card" style={{ textDecoration: 'none' }}>
              <div className="booking-poker-cover" style={{ height: 160, marginBottom: 12 }}>
                {club.logoUrl && <img src={club.logoUrl} alt="" />}
              </div>
              <div style={{ fontWeight: 700, color: '#f1f5f9' }}>{club.name}</div>
              <div style={{ color: colors.muted, fontSize: 14, marginTop: 4 }}>{club.city} · {club.address}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
