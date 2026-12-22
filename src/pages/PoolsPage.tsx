import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { MapPin, Waves, ChevronRight } from 'lucide-react'
import { SeoHead } from '../components/SeoHead'
import { FadeImg } from '../components/ui/FadeImg'
import { fetchPools, type PoolComplex } from '../lib/poolsApi'
import { poolImage } from '../lib/poolVisuals'
import { colors } from '../theme/tokens'
import { VenueGridLoader } from '../components/ui/VenueLoaders'

const PLACEHOLDER = 'linear-gradient(135deg, #0c4a6e 0%, #0e7490 100%)'

export function PoolsPage() {
  const [pools, setPools] = useState<PoolComplex[]>([])
  const [cityFilter, setCityFilter] = useState('Все города')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let alive = true
    fetchPools()
      .then((rows) => { if (alive) setPools(rows) })
      .catch((err) => { if (alive) setError(err instanceof Error ? err.message : 'Не удалось загрузить бассейны') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const cities = useMemo(() => {
    const names = [...new Set(pools.map((pool) => pool.city).filter(Boolean))].sort()
    return ['Все города', ...names]
  }, [pools])

  const filtered = useMemo(() => {
    if (cityFilter === 'Все города') return pools
    return pools.filter((pool) => pool.city === cityFilter)
  }, [pools, cityFilter])

  return (
    <div className="site-container" style={{ paddingTop: 40, paddingBottom: 80 }}>
      <SeoHead
        title="Бассейны онлайн — расписание и билеты"
        description="Бронируй сеансы в бассейны онлайн. Расписание, места и оплата на BookinGo."
        path="/pools/"
      />

      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <span style={{ fontSize: 40 }}>🏊</span>
          <div>
            <h1 style={{ fontSize: 36, fontWeight: 800, margin: 0 }}>Бассейны</h1>
            <p style={{ color: colors.muted, fontSize: 15, margin: 0 }}>
              {loading ? 'Партнёр basseiny.online' : `${pools.length} комплексов · Партнёр basseiny.online`}
            </p>
          </div>
        </div>
        <p style={{ margin: '16px 0 24px', color: colors.muted, fontSize: 14 }}>
          Живое расписание сеансов. Оплата проходит на BookinGo.
        </p>
      </motion.div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 28 }}>
        {cities.map((city) => (
          <button
            key={city}
            type="button"
            onClick={() => setCityFilter(city)}
            style={{
              padding: '8px 16px',
              borderRadius: 100,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 13,
              background: cityFilter === city ? colors.green : 'rgba(255,255,255,0.06)',
              color: cityFilter === city ? '#000' : colors.muted,
            }}
          >
            {city}
          </button>
        ))}
      </div>

      {error && <p style={{ color: '#f87171' }}>{error}</p>}

      {loading ? (
        <VenueGridLoader />
      ) : (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
        {filtered.map((pool) => (
          <Link key={pool.code} to={`/pools/${pool.code}/`} style={{ textDecoration: 'none', display: 'block' }}>
            <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, overflow: 'hidden' }}>
              <div style={{ position: 'relative', height: 160, background: PLACEHOLDER }}>
                {poolImage(pool) && (
                  <FadeImg src={poolImage(pool) || ''} alt={pool.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                )}
              </div>
              <div style={{ padding: '16px 16px 14px' }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 700, color: '#fff' }}>{pool.name}</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: colors.muted, fontSize: 13, marginBottom: 12 }}>
                  <MapPin size={13} />
                  <span>{pool.address}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ background: 'rgba(16,185,129,0.12)', color: colors.green, borderRadius: 8, padding: '4px 10px', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Waves size={12} /> {pool.medCert ? 'Нужна справка' : 'Без справки'}
                  </span>
                  <ChevronRight size={18} color={colors.muted} />
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
      )}
    </div>
  )
}
