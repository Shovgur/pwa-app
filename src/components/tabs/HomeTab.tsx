import { CalendarCheck, ChevronRight, Compass } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { CabinetSheetHost } from '../cabinet/CabinetBookingSheet'
import { CabinetVenueCard } from '../cabinet/CabinetVenueCard'
import { useCabinetSheet } from '../../hooks/useCabinetSheet'
import { VenueGridLoader } from '../ui/VenueLoaders'
import { useCabinetGuide } from '../../hooks/useCabinetGuide'
import { useCabinetCatalog } from '../../hooks/useCabinetCatalog'
import { popularCabinetItems, type CabinetItem } from '../../lib/cabinetCatalog'

export function HomeTab() {
  const navigate = useNavigate()
  const { canContinue, continueGuide } = useCabinetGuide()
  const { items, loading } = useCabinetCatalog()
  const sheet = useCabinetSheet()
  const popular = popularCabinetItems(items)
  const pools = items.filter((item) => item.kind === 'pool').length
  const clubs = items.filter((item) => item.kind === 'poker').length

  function openGuide() {
    const meta = continueGuide()
    navigate(meta.path)
  }

  function openItem(item: CabinetItem) {
    sheet.open(item)
  }

  return (
    <div className="dashboard-home" style={{
      padding: '28px 32px 40px',
      paddingBottom: 100,
      display: 'flex',
      flexDirection: 'column',
      gap: 28,
    }}>
      {canContinue && (
        <button type="button" className="site-guide-entry" onClick={openGuide}>
          <span>
            <span className="site-guide-entry-title">Продолжить руководство</span>
            <span className="site-guide-entry-sub" style={{ display: 'block' }}>
              Вернёмся к шагу, на котором остановились
            </span>
          </span>
          <Compass size={20} color="#86efac" aria-hidden />
        </button>
      )}

      <div style={{
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        padding: '22px 26px',
        borderRadius: 18,
        background: '#222D3F',
        border: '1px solid rgba(255,255,255,0.07)',
        gap: 20,
        overflowX: 'auto',
      }}>
        <Stat icon={CalendarCheck} label="Бассейнов" value={loading ? '…' : String(pools)} color="#0ea5e9" />
        <Stat icon={CalendarCheck} label="Покер-клубов" value={loading ? '…' : String(clubs)} color="#2E5FFF" />
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#F1F5F9', margin: 0, fontFamily: 'var(--font-display)' }}>
            Популярные площадки
          </h2>
          <button
            type="button"
            onClick={() => navigate('/dashboard/courts')}
            style={{
              background: 'none', border: 'none', color: '#22c55e',
              fontSize: 13, fontWeight: 600, cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 2,
            }}
          >
            Все <ChevronRight size={14} />
          </button>
        </div>
        {loading && <VenueGridLoader />}
        {!loading && (
          <div className="dashboard-venue-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
            {popular.map((item) => (
              <CabinetVenueCard key={item.id} item={item} onOpen={openItem} />
            ))}
          </div>
        )}
      </div>
      <CabinetSheetHost items={items} loading={loading} />
    </div>
  )
}

function Stat({ icon: Icon, label, value, color }: { icon: typeof CalendarCheck; label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 160 }}>
      <div style={{
        width: 40, height: 40, borderRadius: 12, background: `${color}20`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={18} color={color} />
      </div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 700, color: '#F1F5F9', lineHeight: 1 }}>{value}</div>
        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>{label}</div>
      </div>
    </div>
  )
}
