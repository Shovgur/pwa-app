/** Правила публичного каталога для sitemap и SEO-оболочек. Совпадают с витриной приложения. */

export const SITE = 'https://bookingo.ru'

/** Мёртвый код из старой карты: `/api/pools/:id` отвечает 404. */
export const DEAD_POOL_IDS = new Set(['5259fd93c4ba14296e8dee721013fec7'])

export const LEGAL_SLUGS = ['privacy', 'oferta', 'reviews', 'consent']

/** Та же нормализация, что `isHiddenTestPool` в `src/lib/poolsApi.ts`. */
export function isHiddenTestPool(pool) {
  const key = String(pool?.name ?? '')
    .trim()
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/^бассейн\s+/, '')
  return key === 'тест'
}

export function isPublicCatalogPool(pool) {
  const code = String(pool?.code ?? '')
  if (!code || DEAD_POOL_IDS.has(code)) return false
  if (isHiddenTestPool(pool)) return false
  return true
}

export function publicCatalogPools(pools) {
  return (pools ?? []).filter(isPublicCatalogPool)
}

export function isSafeCatalogId(id) {
  return /^[a-zA-Z0-9_-]+$/.test(String(id ?? ''))
}

/** Карточки бассейнов и клубов: nginx 301 с URL без слэша на вариант со слэшем. */
export function catalogCardPath(kind, id) {
  return `/${kind}/${id}/`
}

const STATIC_PUBLIC_PATHS = new Set([
  '/catalog',
  '/pools',
  '/poker',
  '/partners',
  '/how-it-works',
  '/requisites',
  '/legal/privacy',
  '/legal/oferta',
  '/legal/reviews',
  '/legal/consent',
])

/** Публичный путь: главная `/`, остальные индексируемые страницы со слэшем. */
export function publicCanonicalPath(path) {
  if (!path || path === '/') return '/'
  const bare = path.endsWith('/') ? path.slice(0, -1) : path
  if (STATIC_PUBLIC_PATHS.has(bare) || /^\/(?:pools|poker)\/[^/]+$/.test(bare)) return `${bare}/`
  return path
}

export const STATIC_SITEMAP_PAGES = [
  { path: '/', file: 'src/pages/LandingPage.tsx', changefreq: 'weekly', priority: '1.0' },
  { path: '/catalog/', file: 'src/pages/CatalogPage.tsx', changefreq: 'daily', priority: '0.9' },
  { path: '/pools/', file: 'src/pages/PoolsPage.tsx', changefreq: 'daily', priority: '0.9' },
  { path: '/poker/', file: 'src/pages/PokerClubsPage.tsx', changefreq: 'daily', priority: '0.9' },
  { path: '/partners/', file: 'src/pages/PartnersPage.tsx', changefreq: 'monthly', priority: '0.6' },
  { path: '/how-it-works/', file: 'src/pages/HowItWorksPage.tsx', changefreq: 'monthly', priority: '0.7' },
  { path: '/requisites/', file: 'src/pages/RequisitesPage.tsx', changefreq: 'yearly', priority: '0.3' },
  { path: '/legal/privacy/', file: 'src/content/legal/privacy.ts', changefreq: 'yearly', priority: '0.3' },
  { path: '/legal/oferta/', file: 'src/content/legal/oferta.ts', changefreq: 'yearly', priority: '0.3' },
  { path: '/legal/reviews/', file: 'src/content/legal/reviews.ts', changefreq: 'yearly', priority: '0.3' },
  { path: '/legal/consent/', file: 'src/content/legal/consent.ts', changefreq: 'yearly', priority: '0.3' },
]
