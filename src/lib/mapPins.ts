export interface MapPoint {
  id: string
  city: string
  lat: number | null
  lng: number | null
}

export interface PlacedPin<T> {
  item: T
  x: number
  y: number
}

export function venueCountLabel(count: number) {
  const n = Math.abs(Math.trunc(count))
  const mod10 = n % 10
  const mod100 = n % 100
  const word = mod10 === 1 && mod100 !== 11
    ? 'площадка'
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
      ? 'площадки'
      : 'площадок'
  return `${n} ${word}`
}

export function hasMapCoords(point: { lat: number | null; lng: number | null }) {
  return point.lat != null && point.lng != null && Number.isFinite(point.lat) && Number.isFinite(point.lng)
}

export function projectPins<T extends MapPoint>(items: T[]): PlacedPin<T>[] {
  const withCoords = items.filter(hasMapCoords)
  if (!withCoords.length) return []
  let minLat = Math.min(...withCoords.map((item) => item.lat as number))
  let maxLat = Math.max(...withCoords.map((item) => item.lat as number))
  let minLng = Math.min(...withCoords.map((item) => item.lng as number))
  let maxLng = Math.max(...withCoords.map((item) => item.lng as number))
  if (maxLat - minLat < 0.01) {
    minLat -= 0.02
    maxLat += 0.02
  }
  if (maxLng - minLng < 0.01) {
    minLng -= 0.02
    maxLng += 0.02
  }
  const pad = 12
  return withCoords.map((item) => ({
    item,
    x: pad + ((item.lng as number) - minLng) / (maxLng - minLng) * (100 - pad * 2),
    y: pad + (maxLat - (item.lat as number)) / (maxLat - minLat) * (100 - pad * 2),
  }))
}

export function cityCounts<T extends { city: string }>(items: T[]) {
  const counts = new Map<string, number>()
  for (const item of items) {
    const city = item.city.trim() || 'Другое'
    counts.set(city, (counts.get(city) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'))
}

export type MapKind = 'all' | 'pool' | 'poker'

export function filterMapItems<T extends { kind: string; city: string; title: string; location: string }>(
  items: T[],
  kind: MapKind,
  city: string,
  query: string,
) {
  const q = query.trim().toLowerCase()
  return items.filter((item) => {
    if (kind !== 'all' && item.kind !== kind) return false
    if (city && item.city !== city) return false
    if (!q) return true
    const haystack = `${item.title} ${item.city} ${item.location}`.toLowerCase()
    return haystack.includes(q)
  })
}

export function pinFallbackGlyph(kind: string) {
  return kind === 'poker' ? '♠' : '🏊'
}

export function pinMarkerElement(
  item: { kind: string; image?: string; title: string; city: string },
  selected: boolean,
) {
  const root = document.createElement('span')
  root.className = `cabinet-pin${item.kind === 'poker' ? ' is-poker' : ' is-pool'}`
  const face = document.createElement('span')
  face.className = 'cabinet-pin-face'
  const glyph = document.createElement('span')
  glyph.className = 'cabinet-pin-fallback'
  glyph.textContent = pinFallbackGlyph(item.kind)
  if (item.image) {
    const img = document.createElement('img')
    img.alt = ''
    img.src = item.image
    img.addEventListener('error', () => {
      img.replaceWith(glyph)
    })
    face.append(img)
  } else {
    face.append(glyph)
  }
  root.append(face)
  if (selected) {
    const label = document.createElement('span')
    label.className = 'cabinet-pin-label'
    label.append(document.createTextNode(item.title))
    const city = document.createElement('small')
    city.textContent = item.city
    label.append(city)
    root.append(label)
  }
  return root
}

export type MapChrome = 'split' | 'wide'

export function mapChromeAfter(chrome: MapChrome, action: 'map' | 'escape' | 'city' | 'pin'): MapChrome {
  if (action === 'map') return 'wide'
  if (action === 'escape') return 'split'
  return chrome
}
