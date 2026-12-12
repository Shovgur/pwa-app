import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { CabinetSheetHost } from '../cabinet/CabinetBookingSheet'
import { CabinetVenueCard } from '../cabinet/CabinetVenueCard'
import { useCabinetSheet } from '../../hooks/useCabinetSheet'
import { VenueGridLoader } from '../ui/VenueLoaders'
import { useCabinetCatalog } from '../../hooks/useCabinetCatalog'
import { filterCabinetItems, type CabinetChip } from '../../lib/cabinetCatalog'

export function CourtsTab() {
  const { items, chips, loading } = useCabinetCatalog()
  const sheet = useCabinetSheet()
  const [query, setQuery] = useState('')
  const [chip, setChip] = useState<CabinetChip['id']>('all')

  const filtered = useMemo(
    () => filterCabinetItems(items, chip, query),
    [items, chip, query],
  )

  return (
    <div className="dashboard-page">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginBottom: 18 }}>
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 700, color: '#F1F5F9', marginBottom: 2, fontFamily: 'var(--font-display)' }}>
            Площадки
          </h1>
          <p style={{ color: '#64748b', fontSize: 14 }}>{loading ? 'Загружаем каталог' : `${filtered.length} объектов`}</p>
        </div>
        <div style={{ position: 'relative', width: '100%', maxWidth: 340 }}>
          <Search size={16} color="#64748b" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)' }} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск площадки…"
            style={{
              width: '100%', padding: '13px 40px', borderRadius: 12,
              background: '#222D3F', border: '1px solid rgba(255,255,255,0.08)',
              color: '#f1f5f9', fontSize: 14, outline: 'none', boxSizing: 'border-box',
            }}
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} aria-label="Очистить поиск" style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 22 }} role="tablist">
        {chips.map((item) => {
          const active = item.id === chip
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setChip(item.id)}
              style={{
                padding: '8px 16px',
                borderRadius: 100,
                border: active ? '1.5px solid #22c55e' : '1px solid rgba(255,255,255,0.08)',
                background: active ? 'rgba(34,197,94,0.12)' : 'transparent',
                color: active ? '#86efac' : '#94a3b8',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      {loading && <VenueGridLoader />}
      {!loading && (
        <div className="dashboard-courts-grid" data-guide="cabinet-courts-list">
          {filtered.map((item) => (
            <CabinetVenueCard
              key={item.id}
              item={item}
              onOpen={(next) => sheet.open(next)}
            />
          ))}
          {filtered.length === 0 && (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px 20px', color: '#94a3b8' }}>
              Ничего не найдено
            </div>
          )}
        </div>
      )}
      <CabinetSheetHost items={items} loading={loading} />
    </div>
  )
}
