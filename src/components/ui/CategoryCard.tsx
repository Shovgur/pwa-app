import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import type { VenueCategory } from '../../data/venues'

interface CategoryCardProps {
  id: VenueCategory | 'hotel' | 'meeting' | 'pool' | 'poker'
  emoji: string
  label: string
  color: string
  desc: string
  to?: string
  comingSoon?: boolean
}

export function CategoryCard({ id, emoji, label, color, desc, to, comingSoon = false }: CategoryCardProps) {
  const body = (
    <>
      <div className="category-card-glow" />
      <div className="category-card-top">
        <span className="category-card-emoji">{emoji}</span>
        {comingSoon ? (
          <span className="category-card-soon">Скоро</span>
        ) : (
          <ArrowRight size={18} className="category-card-arrow" />
        )}
      </div>
      <h3>{label}</h3>
      <p>{desc}</p>
    </>
  )

  if (comingSoon) {
    return (
      <div
        className="category-card category-card--soon"
        style={{ '--cat-color': color } as React.CSSProperties}
        aria-disabled="true"
        tabIndex={-1}
      >
        {body}
      </div>
    )
  }

  return (
    <Link to={to ?? `/catalog/?type=${id}`} style={{ textDecoration: 'none' }}>
      <motion.div
        className="category-card"
        style={{ '--cat-color': color } as React.CSSProperties}
        whileHover={{ y: -6 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      >
        {body}
      </motion.div>
    </Link>
  )
}
