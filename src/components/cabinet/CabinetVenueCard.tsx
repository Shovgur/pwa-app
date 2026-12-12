import { motion } from 'framer-motion'
import { MapPin } from 'lucide-react'
import type { CabinetItem } from '../../lib/cabinetCatalog'

export function CabinetVenueCard({
  item,
  onOpen,
}: {
  item: CabinetItem
  onOpen: (item: CabinetItem) => void
}) {
  const price = `${item.priceText}${item.priceUnit ? ` ${item.priceUnit}` : ''}`
  return (
    <motion.div className="cabinet-card-hover" whileHover={{ y: -3 }} whileTap={{ scale: 0.98 }}>
      <button
        type="button"
        className="cabinet-card"
        data-testid={`cabinet-card-${item.kind}`}
        onClick={() => onOpen(item)}
      >
        <div
          className={`cabinet-card-media${item.imageFit === 'contain' ? ' cabinet-card-media--logo' : ''}`}
          data-testid={`cabinet-media-${item.kind}`}
          style={{ background: item.gradient }}
        >
          {item.image && (
            <img
              src={item.image}
              alt=""
              className={item.imageFit === 'contain' ? 'cabinet-card-logo' : 'cabinet-card-cover'}
            />
          )}
          <span className="cabinet-card-badge">{item.badge}</span>
        </div>
        <div style={{ padding: '14px 16px 16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#f1f5f9' }}>{item.title}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#86efac', whiteSpace: 'nowrap' }}>{price}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#64748b', fontSize: 12 }}>
            <MapPin size={12} />
            <span>{item.location}</span>
          </div>
        </div>
      </button>
    </motion.div>
  )
}
