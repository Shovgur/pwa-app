import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Sidebar } from '../components/Sidebar'
import { DashboardTopbar } from '../components/DashboardTopbar'
import { MobileNav } from '../components/MobileNav'
import { HomeTab } from '../components/tabs/HomeTab'
import { CourtsTab } from '../components/tabs/CourtsTab'
import { BookingsTab } from '../components/tabs/BookingsTab'
import { MapTab } from '../components/tabs/MapTab'
import { ProfileTab } from '../components/tabs/ProfileTab'
import { AchievementsTab } from '../components/tabs/AchievementsTab'
import { ReviewPromptPopup } from '../components/reviews/ReviewPromptPopup'
import { UnpaidPaymentBanner } from '../components/payments/UnpaidPaymentBanner'
import { CabinetTourOverlay } from '../components/guide/CabinetTourOverlay'
import { useCabinetGuide } from '../hooks/useCabinetGuide'

function TabPage({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      className="dashboard-tab-content"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      style={{ minHeight: '100%' }}
    >
      {children}
    </motion.div>
  )
}

export function DashboardPage() {
  const location = useLocation()
  const { ensureRunningOnDashboard } = useCabinetGuide()

  useEffect(() => {
    ensureRunningOnDashboard()
  }, [ensureRunningOnDashboard])

  return (
    <div
      className="flex h-screen overflow-hidden"
      style={{ background: '#121820', position: 'relative' }}
    >
      {/* z-index выше main, чтобы кнопка сворачивания не обрезалась правой панелью */}
      <div
        className="hidden md:block"
        style={{ position: 'relative', zIndex: 30, flexShrink: 0, overflow: 'visible' }}
      >
        <Sidebar />
      </div>

      <main
        className="flex-1 overflow-y-auto overflow-x-hidden dashboard-main"
        style={{ position: 'relative', zIndex: 10 }}
      >
        <DashboardTopbar />

        <Routes location={location} key={location.pathname}>
          <Route index element={<TabPage><HomeTab /></TabPage>} />
          <Route path="courts" element={<TabPage><CourtsTab /></TabPage>} />
          <Route path="bookings" element={<TabPage><BookingsTab /></TabPage>} />
          <Route path="map" element={<TabPage><MapTab /></TabPage>} />
          <Route path="profile" element={<TabPage><ProfileTab /></TabPage>} />
          <Route path="achievements" element={<TabPage><AchievementsTab /></TabPage>} />
          <Route path="notifications" element={<Navigate to="/dashboard" replace />} />
          <Route path="settings" element={<Navigate to="/dashboard/profile" replace />} />
        </Routes>
      </main>

      <MobileNav />
      <ReviewPromptPopup />
      <UnpaidPaymentBanner />
      <CabinetTourOverlay />
    </div>
  )
}
