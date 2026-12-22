import { lazy, Suspense } from 'react'
import { ChunkLoadErrorBoundary } from './components/ChunkLoadErrorBoundary'
import { loadDashboardPage } from './lib/chunkLoadRecovery'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { readReturnPath, rememberReturnPath } from './utils/authReturn'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { PartnerAuthProvider, usePartnerAuth } from './contexts/PartnerAuthContext'
import { BookingProvider } from './contexts/BookingContext'
import { PublicVenuesProvider } from './contexts/PublicVenuesContext'
import { ScrollToTop } from './components/ScrollToTop'
import { FullPageLoader } from './components/ui/Loaders'
import { PublicLayout } from './components/layout/PublicLayout'
import { PartnerLayout } from './components/partner/PartnerLayout'
import { LandingPage } from './pages/LandingPage'
import { CatalogPage } from './pages/CatalogPage'
import { HowItWorksPage } from './pages/HowItWorksPage'
import { RequisitesPage } from './pages/RequisitesPage'
import { LegalDocumentPage } from './pages/LegalDocumentPage'
import { PoolsPage } from './pages/PoolsPage'
import { PoolDetailPage } from './pages/PoolDetailPage'
import { PokerClubsPage } from './pages/PokerClubsPage'
import { PokerClubPage } from './pages/PokerClubPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { ProfilePage } from './pages/ProfilePage'
import { PartnersPage } from './pages/PartnersPage'
import { PartnerDashboardPage } from './pages/PartnerDashboardPage'
import { PartnerCrmPage } from './pages/PartnerCrmPage'
import { PartnerStaffPage } from './pages/PartnerStaffPage'
import { PartnerVenuesPage } from './pages/PartnerVenuesPage'
import { PartnerPromotionsPage } from './pages/PartnerPromotionsPage'
import { PartnerReviewsPage } from './pages/PartnerReviewsPage'
import { PartnerSettingsPage } from './pages/PartnerSettingsPage'
import { PublicVenuePage } from './pages/PublicVenuePage'
import { PaymentResultPage } from './pages/PaymentResultPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NoIndexHead } from './components/SeoHead'
import { can, partnerHomeRoute, PARTNER_BOOKINGS_PATH, type Capability } from './utils/partnerAccess'
import { features } from './config/features'
import { CookieConsentBanner } from './components/CookieConsentBanner'
import { InstallHint } from './components/InstallHint'
import { AppUpdatePrompt } from './components/AppUpdatePrompt'


const DashboardPage = lazy(loadDashboardPage)

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <><NoIndexHead title="Вход" /><FullPageLoader message="Проверяем сессию..." /></>
  if (isAuthenticated) return <><NoIndexHead title="Личный кабинет" />{children}</>
  const from = `${location.pathname}${location.search}`
  rememberReturnPath(from)
  return <><NoIndexHead title="Вход" /><Navigate to="/login" replace state={{ from }} /></>
}

// Гостевой маршрут: если уже залогинен → from или /dashboard
function GuestRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth()
  const location = useLocation()
  if (!isAuthenticated) return <><NoIndexHead title="Вход" />{children}</>
  const next = readReturnPath(location.state) ?? '/dashboard'
  return <Navigate to={next} replace />
}

// Защищённый маршрут для кабинета партнёра (роль подтверждается на бэкенде:
// токен принимается только эндпоинтами /api/partner/*)
function PartnerProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isPartnerAuthenticated, isInitializing } = usePartnerAuth()
  if (isInitializing) return <><NoIndexHead title="Кабинет партнёра" /><FullPageLoader message="Проверяем сессию..." /></>
  return (
    <>
      <NoIndexHead title="Кабинет партнёра" />
      {isPartnerAuthenticated ? children : <Navigate to="/login" replace />}
    </>
  )
}

function PartnerCapabilityRoute({
  cap,
  children,
}: {
  cap: Capability
  children: React.ReactNode
}) {
  const { partner } = usePartnerAuth()
  const role = partner?.role
  if (!role || !can(role, cap)) {
    return <Navigate to={partnerHomeRoute(role)} replace state={{ accessDenied: true }} />
  }
  return <>{children}</>
}

function AppRoutes() {
  return (
    <Routes>
      {/* Публичный сайт */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/venue/:id" element={<PublicVenuePage />} />
        <Route path="/sport/:id" element={<NotFoundPage variant="soon" />} />
        <Route path="/loft/:id" element={<NotFoundPage variant="soon" />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/requisites" element={<RequisitesPage />} />
        <Route path="/legal/:slug" element={<LegalDocumentPage />} />
        <Route path="/booking/payment-result" element={<><NoIndexHead title="Результат оплаты" /><PaymentResultPage /></>} />
        <Route path="/pools" element={<PoolsPage />} />
        <Route path="/pools/:id" element={<PoolDetailPage />} />
        <Route path="/poker" element={<PokerClubsPage />} />
        <Route path="/poker/:clubId" element={<PokerClubPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Аутентификация — гостевые маршруты */}
      <Route path="/login"    element={<GuestRoute><LoginPage /></GuestRoute>} />
      <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />
      <Route path="/forgot-password" element={<GuestRoute><ForgotPasswordPage /></GuestRoute>} />

      {/* Стать партнёром — доступно всем, отдельная страница-лендинг */}
      <Route path="/partners" element={<PartnersPage />} />

      {/* Кабинет партнёра — защищённые маршруты (вход через /login, таб "Я партнёр") */}
      <Route element={
        <PartnerProtectedRoute>
          <PartnerLayout />
        </PartnerProtectedRoute>
      }>
        <Route path="/partner/dashboard" element={<PartnerDashboardPage />} />
        <Route path="/partner/bookings" element={
          <PartnerCapabilityRoute cap="crm">
            <PartnerCrmPage />
          </PartnerCapabilityRoute>
        } />
        <Route path="/partner/crm" element={<Navigate to={PARTNER_BOOKINGS_PATH} replace />} />
        <Route path="/partner/staff" element={
          <PartnerCapabilityRoute cap="staff">
            <PartnerStaffPage />
          </PartnerCapabilityRoute>
        } />
        <Route path="/partner/venues" element={
          <PartnerCapabilityRoute cap="venues">
            <PartnerVenuesPage />
          </PartnerCapabilityRoute>
        } />
        <Route path="/partner/promotions" element={
          <PartnerCapabilityRoute cap="promotions">
            <PartnerPromotionsPage />
          </PartnerCapabilityRoute>
        } />
        {features.venueReviews && (
          <Route path="/partner/reviews" element={
            <PartnerCapabilityRoute cap="reviews">
              <PartnerReviewsPage />
            </PartnerCapabilityRoute>
          } />
        )}
        <Route path="/partner/settings" element={<PartnerSettingsPage />} />
      </Route>

      {/* Профиль — защищённый маршрут */}
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

      {/* Дашборд — защищённый маршрут */}
      <Route path="/dashboard/*" element={
        <ProtectedRoute>
          <ChunkLoadErrorBoundary>
            <Suspense fallback={<FullPageLoader message="Открываем личный кабинет..." />}>
              <DashboardPage />
            </Suspense>
          </ChunkLoadErrorBoundary>
        </ProtectedRoute>
      } />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <PartnerAuthProvider>
          <PublicVenuesProvider>
            <BookingProvider>
              <AppRoutes />
              <InstallHint />
              <AppUpdatePrompt />
              <CookieConsentBanner />

            </BookingProvider>
          </PublicVenuesProvider>
        </PartnerAuthProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
