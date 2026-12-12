import { useEffect, useState } from 'react'
import { MapPin, Navigation } from 'lucide-react'
import { openYandexRoute } from '../../utils/yandexRoute'
import { colors } from '../../theme/tokens'

function cleanMapQuery(address: string, city?: string) {
  const cleaned = String(address || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  const cityName = String(city || '').trim()
  if (cityName && cleaned && !cleaned.toLowerCase().includes(cityName.toLowerCase())) {
    return `${cleaned}, ${cityName}`
  }
  return cleaned || cityName
}

function yandexMapSrc(query: string) {
  const url = new URL('https://yandex.ru/map-widget/v1/')
  url.searchParams.set('text', query)
  url.searchParams.set('z', '17')
  return url.toString()
}

function yandexPinSrc(lat: number, lng: number) {
  const url = new URL('https://yandex.ru/map-widget/v1/')
  url.searchParams.set('ll', `${lng},${lat}`)
  url.searchParams.set('z', '17')
  url.searchParams.set('pt', `${lng},${lat},pm2gnl`)
  return url.toString()
}

interface VenueMapProps {
  address: string
  city?: string
  lat?: number | null
  lng?: number | null
  height?: number
  accentColor?: string
  /** Показать кнопку «Проложить маршрут» (по умолчанию да) */
  showRouteButton?: boolean
}

export function VenueMap({
  address,
  city,
  lat,
  lng,
  height = 280,
  accentColor = colors.green,
  showRouteButton = true,
}: VenueMapProps) {
  const hasCoords = lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(() =>
    hasCoords ? { lat: lat as number, lng: lng as number } : null,
  )
  const [routing, setRouting] = useState(false)

  useEffect(() => {
    setCoords(hasCoords ? { lat: lat as number, lng: lng as number } : null)
  }, [hasCoords, lat, lng])

  const addressLine = cleanMapQuery(address, city)

  function handleRoute() {
    if (routing) return
    setRouting(true)
    if (coords) openYandexRoute(coords.lat, coords.lng)
    else if (addressLine) {
      window.open(
        `https://yandex.ru/maps/?text=${encodeURIComponent(addressLine)}`,
        '_blank',
        'noopener,noreferrer',
      )
    }
    window.setTimeout(() => setRouting(false), 1500)
  }

  if (!coords && addressLine) {
    return (
      <div>
        <div style={{
          borderRadius: 20,
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.1)',
          height,
          position: 'relative',
        }}>
          <iframe
            title={`Карта — ${addressLine}`}
            src={yandexMapSrc(addressLine)}
            width="100%"
            height={height}
            style={{ border: 'none', display: 'block' }}
            loading="eager"
          />
        </div>
        {showRouteButton && (
          <button
            type="button"
            onClick={handleRoute}
            disabled={routing}
            title="Проложить маршрут"
            style={{
              marginTop: 10,
              width: '100%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              padding: '12px 16px',
              borderRadius: 12,
              border: '1px solid rgba(34,197,94,0.35)',
              background: 'rgba(34,197,94,0.12)',
              color: '#86efac',
              fontSize: 14,
              fontWeight: 700,
              fontFamily: 'inherit',
              cursor: routing ? 'wait' : 'pointer',
              opacity: routing ? 0.75 : 1,
            }}
          >
            <Navigation size={16} />
            {routing ? 'Открываем Яндекс.Карты…' : 'Проложить маршрут'}
          </button>
        )}
      </div>
    )
  }

  if (!coords) {
    return (
      <div style={{
        borderRadius: 20,
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)',
        height,
        background: 'linear-gradient(135deg, #0d1f2d 0%, #111827 100%)',
        position: 'relative',
        display: 'flex',
        alignItems: 'flex-end',
      }}>
        <div style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 24px), repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 24px)',
        }} />
        <div style={{
          position: 'relative',
          width: '100%',
          padding: '12px 14px',
          background: 'linear-gradient(transparent, rgba(10,15,25,0.95))',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}>
          <MapPin size={14} color={accentColor} />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#e2e8f0' }}>{addressLine || 'Адрес не указан'}</span>
        </div>
      </div>
    )
  }

  return (
    <div>
      <div style={{
        borderRadius: 20,
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)',
        height,
        position: 'relative',
      }}>
        <iframe
          title={`Карта — ${addressLine}`}
          src={yandexPinSrc(coords.lat, coords.lng)}
          width="100%"
          height={height}
          style={{ border: 'none', display: 'block' }}
          loading="eager"
        />
        <div style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          right: 12,
          background: 'rgba(10,15,25,0.88)',
          backdropFilter: 'blur(12px)',
          borderRadius: 12,
          padding: '8px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: 7,
          pointerEvents: 'none',
        }}>
          <MapPin size={14} color={accentColor} />
          <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>{addressLine}</span>
        </div>
      </div>

      {showRouteButton && (
        <button
          type="button"
          onClick={handleRoute}
          disabled={routing}
          title="Проложить маршрут"
          style={{
            marginTop: 10,
            width: '100%',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: '12px 16px',
            borderRadius: 12,
            border: '1px solid rgba(34,197,94,0.35)',
            background: 'rgba(34,197,94,0.12)',
            color: '#86efac',
            fontSize: 14,
            fontWeight: 700,
            fontFamily: 'inherit',
            cursor: routing ? 'wait' : 'pointer',
            opacity: routing ? 0.75 : 1,
          }}
        >
          <Navigation size={16} />
          {routing ? 'Открываем Яндекс.Карты…' : 'Проложить маршрут'}
        </button>
      )}
    </div>
  )
}
