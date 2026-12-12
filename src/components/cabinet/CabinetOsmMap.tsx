import { useEffect, useRef } from 'react'
import { divIcon, DomEvent, latLngBounds, map as createMap, marker, tileLayer, type Map as LeafletMap } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { CabinetItem } from '../../lib/cabinetCatalog'
import { hasMapCoords, pinMarkerElement } from '../../lib/mapPins'

const MOSCOW: [number, number] = [55.75, 37.62]
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

function pinPositions(items: CabinetItem[]) {
  const groups = new Map<string, CabinetItem[]>()
  for (const item of items) {
    const key = `${(item.lat as number).toFixed(5)}:${(item.lng as number).toFixed(5)}`
    groups.set(key, [...(groups.get(key) ?? []), item])
  }
  const placed = new Map<string, [number, number]>()
  for (const group of groups.values()) {
    group.forEach((item, index) => {
      const lat = item.lat as number
      const lng = item.lng as number
      if (group.length < 2) {
        placed.set(item.id, [lat, lng])
        return
      }
      const angle = (2 * Math.PI * index) / group.length
      const meters = 40
      const dLat = (meters * Math.cos(angle)) / 111320
      const dLng = (meters * Math.sin(angle)) / (111320 * Math.cos((lat * Math.PI) / 180))
      placed.set(item.id, [lat + dLat, lng + dLng])
    })
  }
  return placed
}

export function CabinetOsmMap({
  items,
  selectedId,
  onSelect,
  onBackgroundClick,
}: {
  items: CabinetItem[]
  selectedId: string
  onSelect: (item: CabinetItem) => void
  onBackgroundClick: () => void
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletMap | null>(null)
  const onSelectRef = useRef(onSelect)
  const onBackgroundRef = useRef(onBackgroundClick)
  const itemsRef = useRef(items)
  useEffect(() => {
    onSelectRef.current = onSelect
    onBackgroundRef.current = onBackgroundClick
    itemsRef.current = items
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const map = createMap(host, {
      attributionControl: false,
      zoomControl: true,
      markerZoomAnimation: false,
      center: MOSCOW,
      zoom: 10,
    })
    tileLayer(TILES, { maxZoom: 19 }).addTo(map)
    map.on('click', () => onBackgroundRef.current())
    mapRef.current = map
    const observer = new ResizeObserver(() => map.invalidateSize())
    observer.observe(host)
    requestAnimationFrame(() => map.invalidateSize())
    return () => {
      observer.disconnect()
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const located = items.filter(hasMapCoords)
    const positions = pinPositions(located)
    const pins = located.map((item) => {
      const element = pinMarkerElement(item, item.id === selectedId)
      DomEvent.disableClickPropagation(element)
      element.addEventListener('click', (event) => {
        event.stopPropagation()
        onSelectRef.current(item)
      })
      return marker(positions.get(item.id) ?? [item.lat as number, item.lng as number], {
        icon: divIcon({
          className: 'cabinet-leaflet-pin',
          html: element,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
      }).addTo(map)
    })
    return () => {
      pins.forEach((pin) => pin.remove())
    }
  }, [items, selectedId])

  const frameKey = items
    .filter(hasMapCoords)
    .map((item) => `${item.id}:${item.lat}:${item.lng}`)
    .sort()
    .join('|')

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const fit = () => {
      const located = itemsRef.current.filter(hasMapCoords)
      if (!located.length) return
      map.invalidateSize()
      const bounds = latLngBounds(located.map((item) => [item.lat as number, item.lng as number]))
      map.flyToBounds(bounds, { padding: [48, 48], maxZoom: 15, duration: 0.45 })
    }
    map.whenReady(fit)
  }, [frameKey])

  return <div ref={hostRef} className="cabinet-osm-map" />
}
