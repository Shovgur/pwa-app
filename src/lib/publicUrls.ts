/** Публичные URL, которые nginx отдаёт со слэшем. Главная остаётся `/`. */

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

const CARD_PATH = /^\/(?:pools|poker)\/[^/]+$/

function splitPath(path: string) {
  const cut = path.search(/[?#]/)
  if (cut === -1) return { pathname: path, suffix: '' }
  return { pathname: path.slice(0, cut), suffix: path.slice(cut) }
}

function barePath(pathname: string) {
  if (pathname.length > 1 && pathname.endsWith('/')) return pathname.slice(0, -1)
  return pathname
}

/** Канонический путь публичной страницы: статика и карточки со слэшем, остальное без изменений. */
export function publicCanonicalPath(path: string): string {
  if (!path) return '/'
  const { pathname, suffix } = splitPath(path)
  if (!pathname || pathname === '/') return `/${suffix}`
  const bare = barePath(pathname)
  if (!STATIC_PUBLIC_PATHS.has(bare) && !CARD_PATH.test(bare)) return path
  return `${bare}/${suffix}`
}

export function isCatalogPath(pathname: string): boolean {
  return barePath(pathname) === '/catalog'
}
