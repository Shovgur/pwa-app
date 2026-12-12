import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { MapPin, ArrowUpRight } from 'lucide-react'
import { scrollToTop } from '../../utils/scroll'
import { FadeImg } from './FadeImg'
import { prefetchPool } from '../../lib/poolsApi'
import { trackVenueView } from '../../lib/venueViews'
import { RatingBadge } from './RatingBadge'
import { hasPublicRating } from '../../utils/rating'
import { isSiteGuideRunning } from '../../utils/siteGuideStorage'

function venueIdFromPath(to: string): string | null {
  const m = to.match(/^\/venue\/([^/?#]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

function prefetchPoolFromPath(to: string) {
  const match = to.match(/^\/pools\/([^/?#]+)/)
  if (match) prefetchPool(decodeURIComponent(match[1]))
}

export interface VenueCardProps {
  to: string
  badge: string
  title: string
  location: string
  price: string
  /** Empty string hides the «от» prefix. Poker uses «Запись» instead of a price. */
  pricePrefix?: string
  rating: number | null
  /** Число отзывов; без отзывов звезда на карточке не показывается */
  reviews?: number | null
  gradient: string
  image?: string
  /** Logo or photo. Poker logos use contain so they are not cropped. */
  imageFit?: 'cover' | 'contain'
  delay?: number
  variant?: 'default' | 'featured'
  description?: string
  /** Бейдж акции, например «−20%» */
  promoBadge?: string | null
  /** Цель подсветки онбординг-тура */
  dataGuide?: string
  /** Плейсхолдер формата, которого ещё нет. Не ссылка. */
  comingSoon?: boolean
  /** В каталоге карточки не анимируют появление на каждый символ поиска */
  animateIn?: boolean
}

export function VenueCard({
  to,
  badge,
  title,
  location,
  price,
  pricePrefix = 'от',
  rating,
  reviews = 0,
  gradient,
  image,
  imageFit = 'cover',
  delay = 0,
  variant = 'default',
  description,
  promoBadge,
  dataGuide,
  comingSoon = false,
  animateIn = true,
}: VenueCardProps) {
  const featured = variant === 'featured'
  const showRating = hasPublicRating(rating, reviews)

  if (comingSoon) {
    return (
      <div className="venue-card-wrap">
        <article className="venue-card venue-card--soon" aria-disabled="true">
          <div className="venue-card-media" style={{ background: gradient, position: 'relative', overflow: 'hidden' }}>
            <div className="venue-card-media-overlay" />
            <span className="venue-card-badge">Скоро</span>
          </div>
          <div className="venue-card-body">
            <h3>{title}</h3>
            <p className="venue-card-location">{location || 'Скоро на BookinGo'}</p>
            {description?.trim() && <p className="venue-card-desc">{description.trim()}</p>}
          </div>
        </article>
      </div>
    )
  }

  const enter = animateIn && !dataGuide
  return (
    <motion.div
      className="venue-card-wrap"
      data-guide={dataGuide}
      initial={enter ? { opacity: 0, y: 32 } : false}
      animate={dataGuide ? { opacity: 1, y: 0 } : undefined}
      whileInView={enter ? { opacity: 1, y: 0 } : undefined}
      whileHover={{ y: -8 }}
      viewport={enter ? { once: true, margin: '-40px' } : undefined}
      transition={{ delay: enter ? delay : 0, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      <Link
        className="venue-card-link"
        to={to}
        onClick={() => {
          const venueId = venueIdFromPath(to)
          if (venueId) void trackVenueView(venueId)
          // В туре скроллом новой страницы управляет тур: отложенный сброс
          // к верху пришёл бы уже после того, как он подвёл страницу к цели.
          if (isSiteGuideRunning()) return
          scrollToTop()
          requestAnimationFrame(scrollToTop)
        }}
        onMouseEnter={() => prefetchPoolFromPath(to)}
        onPointerDown={() => prefetchPoolFromPath(to)}
      >
        <article
          className={`venue-card ${featured ? 'venue-card--featured' : ''}`}
          style={{ height: '100%' }}
        >
          <div
            className={`venue-card-media${imageFit === 'contain' ? ' venue-card-media--logo' : ''}`}
            style={{ background: gradient }}
          >
            {image && (
              <FadeImg
                src={image}
                alt={title}
                loading="lazy"
                style={imageFit === 'contain'
                  ? undefined
                  : { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                className={imageFit === 'contain' ? 'venue-card-logo' : undefined}
              />
            )}
            {imageFit !== 'contain' && <div className="venue-card-media-overlay" />}
            <span className="venue-card-badge">{badge.replace(/^[^\s]+\s/, '') || badge}</span>
            {promoBadge && (
              <span
                style={{
                  position: 'absolute',
                  top: 14,
                  right: 14,
                  zIndex: 2,
                  padding: '6px 10px',
                  borderRadius: 999,
                  fontSize: 12,
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #f97316, #ea580c)',
                  color: '#fff',
                  boxShadow: '0 8px 20px rgba(249,115,22,0.35)',
                }}
              >
                {promoBadge}
              </span>
            )}
            {featured && imageFit !== 'contain' && (
              <div className="venue-card-media-content">
                <h3>{title}</h3>
                <p><MapPin size={14} /> {location.split('·')[0]?.trim() || location}</p>
              </div>
            )}
            <motion.span className="venue-card-arrow">
              <ArrowUpRight size={22} />
            </motion.span>
          </div>

          <div className="venue-card-body">
            {(!featured || imageFit === 'contain') && (
              <>
                <h3>{title}</h3>
                <p className="venue-card-location"><MapPin size={14} /> {location}</p>
              </>
            )}
            {featured && (
              <p className="venue-card-desc">{description?.trim() || '\u00A0'}</p>
            )}
            <div className="venue-card-footer">
              <div className="venue-card-price-block">
                {price.trim() ? (
                  <>
                    <span className="venue-card-price-label">{pricePrefix || '\u00A0'}</span>
                    <span className="venue-card-price">{price.replace(/^от\s*/, '')}</span>
                  </>
                ) : (
                  <span className="venue-card-price" style={{ color: '#94a3b8', fontWeight: 600 }}>Смотрим цену…</span>
                )}
              </div>
              {showRating && (
                <div className="venue-card-rating">
                  <RatingBadge rating={rating} count={reviews} />
                </div>
              )}
            </div>
            {featured && (
              <span className="venue-card-cta">Смотреть и забронировать →</span>
            )}
          </div>
        </article>
      </Link>
    </motion.div>
  )
}
