import { useEffect, useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { CabinetOsmMap } from '../cabinet/CabinetOsmMap'
import { CabinetSheetHost } from '../cabinet/CabinetBookingSheet'
import { useCabinetCatalog } from '../../hooks/useCabinetCatalog'
import { useCabinetSheet } from '../../hooks/useCabinetSheet'
import type { CabinetItem } from '../../lib/cabinetCatalog'
import {
  cityCounts,
  filterMapItems,
  hasMapCoords,
  mapChromeAfter,
  venueCountLabel,
  type MapChrome,
  type MapKind,
} from '../../lib/mapPins'

const KINDS: { id: MapKind; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'pool', label: 'Бассейны' },
  { id: 'poker', label: 'Покер' },
]

export function MapTab() {
  const { items, loading } = useCabinetCatalog()
  const sheet = useCabinetSheet()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<MapKind>('all')
  const [city, setCity] = useState('')
  const [chrome, setChrome] = useState<MapChrome>('split')
  const [selectedId, setSelectedId] = useState('')

  const byKind = useMemo(
    () => items.filter((item) => kind === 'all' || item.kind === kind),
    [items, kind],
  )
  const filtered = useMemo(() => filterMapItems(items, kind, city, query), [items, kind, city, query])
  const located = useMemo(() => filtered.filter(hasMapCoords), [filtered])
  const cities = useMemo(() => cityCounts(byKind.filter(hasMapCoords)), [byKind])
  const counts = useMemo(() => ({
    all: items.filter((item) => item.kind === 'pool' || item.kind === 'poker').length,
    pool: items.filter((item) => item.kind === 'pool').length,
    poker: items.filter((item) => item.kind === 'poker').length,
  }), [items])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setChrome((current) => mapChromeAfter(current, 'escape'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function chooseKind(next: MapKind) {
    setKind(next)
    setCity((current) => {
      const rows = cityCounts(items.filter((item) => (next === 'all' || item.kind === next) && hasMapCoords(item)))
      return rows.some((row) => row.name === current) ? current : ''
    })
    setChrome((current) => mapChromeAfter(current, 'city'))
    setSelectedId('')
  }

  function chooseCity(name: string) {
    setCity((current) => (current === name ? '' : name))
    setChrome((current) => mapChromeAfter(current, 'city'))
    setSelectedId('')
  }

  function openPin(item: CabinetItem) {
    setSelectedId(item.id)
    setChrome((current) => mapChromeAfter(current, 'pin'))
    sheet.open(item)
  }

  return (
    <div className={`cabinet-map-screen${chrome === 'wide' ? ' is-wide' : ''}`}>
      <div className="cabinet-map-top">
        <div className="cabinet-map-search">
          <Search size={16} color="#64748b" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Поиск"
            aria-label="Поиск на карте"
          />
        </div>
        <div className="cabinet-map-chips">
          <div className="cabinet-map-chip-row" role="tablist" aria-label="Тип">
            {KINDS.map((row) => (
              <button
                key={row.id}
                type="button"
                className={kind === row.id ? 'is-active' : ''}
                onClick={() => chooseKind(row.id)}
              >
                {row.label}
                <span>{counts[row.id]}</span>
              </button>
            ))}
          </div>
          <div className="cabinet-map-chip-row" role="tablist" aria-label="Город">
            <button type="button" className={!city ? 'is-active' : ''} onClick={() => chooseCity('')}>Все</button>
            {cities.map((row) => (
              <button
                key={row.name}
                type="button"
                className={city === row.name ? 'is-active' : ''}
                onClick={() => chooseCity(row.name)}
              >
                {row.name}
                <span>{venueCountLabel(row.count)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="cabinet-map-body">
        <div
          className="cabinet-map-canvas"
          onClick={() => setChrome((current) => mapChromeAfter(current, 'map'))}
        >
          <CabinetOsmMap
            items={located}
            selectedId={selectedId}
            onSelect={openPin}
            onBackgroundClick={() => setChrome((current) => mapChromeAfter(current, 'map'))}
          />
          {located.length === 0 && !loading && (
            <p className="cabinet-map-empty">Нет площадок с координатами</p>
          )}
        </div>

        <aside className="cabinet-map-side">
          <h2>Тип</h2>
          {KINDS.map((row) => (
            <button
              key={row.id}
              type="button"
              className={kind === row.id ? 'is-active' : ''}
              onClick={() => chooseKind(row.id)}
            >
              <strong>{row.label}</strong>
              <span>{counts[row.id]}</span>
            </button>
          ))}
          <h2>Город</h2>
          <button type="button" className={!city ? 'is-active' : ''} onClick={() => chooseCity('')}>
            <strong>Все</strong>
          </button>
          {cities.map((row) => (
            <button
              key={row.name}
              type="button"
              className={city === row.name ? 'is-active' : ''}
              onClick={() => chooseCity(row.name)}
            >
              <strong>{row.name}</strong>
              <span>{venueCountLabel(row.count)}</span>
            </button>
          ))}
        </aside>
      </div>
      <CabinetSheetHost items={items} loading={loading} />
    </div>
  )
}
