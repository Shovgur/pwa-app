import { NavLink } from 'react-router-dom'
import { Home, Search, CalendarCheck, MapPin, User, Trophy } from 'lucide-react'
import { useBookings } from '../contexts/BookingContext'
import { computeAchievements, getAchievementStats } from '../utils/achievements'

export function MobileNav() {
  const { bookings } = useBookings()
  const upcomingCount = bookings.filter(b => b.status === 'upcoming').length
  const unlockedCount = getAchievementStats(computeAchievements(bookings)).unlockedCount

  const items = [
    { to: '/dashboard', icon: Home, label: 'Главная', color: '#22c55e', guide: 'cabinet-nav-home' },
    { to: '/dashboard/courts', icon: Search, label: 'Площадки', color: '#3b82f6', guide: 'cabinet-nav-courts' },
    { to: '/dashboard/bookings', icon: CalendarCheck, label: 'Брони', color: '#f97316', badge: upcomingCount, guide: 'cabinet-nav-bookings' },
    { to: '/dashboard/achievements', icon: Trophy, label: 'Награды', color: '#eab308', badge: unlockedCount || undefined },
    { to: '/dashboard/map', icon: MapPin, label: 'Карта', color: '#a855f7' },
    { to: '/dashboard/profile', icon: User, label: 'Профиль', color: '#06b6d4', guide: 'cabinet-nav-profile' },
  ]

  return (
    <div
      className="md:hidden"
      style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        background: 'rgba(15, 22, 35, 0.97)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderTop: '1px solid rgba(255,255,255,0.08)',
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'stretch', padding: '6px 4px' }}>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/dashboard'}
              style={{ flex: 1, textDecoration: 'none', display: 'block' }}
            >
              {({ isActive }) => (
                <div
                  data-guide={'guide' in item ? item.guide : undefined}
                  data-guide-scope={'guide' in item && item.guide ? 'compact' : undefined}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    padding: '8px 4px',
                    borderRadius: 14,
                    background: isActive ? `${item.color}14` : 'transparent',
                    position: 'relative',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: '50%',
                      transform: 'translateX(-50%)',
                      width: isActive ? 24 : 0,
                      height: 2.5,
                      borderRadius: 2,
                      background: item.color,
                      transition: 'width 0.25s ease',
                    }}
                  />
                  <div style={{ position: 'relative' }}>
                    <Icon size={20} color={isActive ? item.color : '#64748b'} />
                    {item.badge != null && item.badge > 0 && !isActive && (
                      <span
                        style={{
                          position: 'absolute',
                          top: -5,
                          right: -5,
                          minWidth: 15,
                          height: 15,
                          padding: '0 3px',
                          borderRadius: '50%',
                          background: item.color,
                          color: '#fff',
                          fontSize: 8,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                        }}
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span
                    style={{
                      fontSize: 9,
                      fontWeight: isActive ? 700 : 400,
                      color: isActive ? item.color : '#64748b',
                      transition: 'color 0.2s',
                    }}
                  >
                    {item.label}
                  </span>
                </div>
              )}
            </NavLink>
          )
        })}
      </div>
    </div>
  )
}
