/** Публичный тур сайта (только гость). */

export type GuideStatus = 'dismissed' | 'in_progress' | 'completed'

export interface GuideProgress {
  status: GuideStatus
  step: number
  updatedAt: string
  expiresAt?: string
}

export const SITE_GUIDE_KEY = 'bookingo:site_guide'
export const SITE_GUIDE_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const SITE_GUIDE_CHANGE_EVENT = 'bookingo:site-guide-change'

/** На какой странице живёт шаг: главная, каталог или страница площадки. */
export type SiteGuidePage = 'home' | 'catalog' | 'detail'

/**
 * Главная → каталог → карточка → дата/время → оплата → регистрация.
 * Шаги 3–4 идут на странице площадки — любой из /venue, /sport, /loft, /pools.
 */
export const SITE_GUIDE_STEPS = [
  {
    step: 0,
    page: 'home',
    title: 'Главная и поиск',
    body: 'Здесь ищут площадку: город, дата и категория. Можно сразу перейти в каталог.',
    target: 'site-hero-search',
  },
  {
    step: 1,
    page: 'catalog',
    title: 'Каталог',
    body: 'Поиск и фильтры сверху — все площадки в одном списке. Дальше откройте карточку.',
    target: 'site-catalog-toolbar',
  },
  {
    step: 2,
    page: 'catalog',
    title: 'Карточка площадки',
    body: 'Откройте карточку — внутри выбирают день, время и оформляют бронь.',
    target: 'site-catalog-first-card',
  },
  {
    step: 3,
    page: 'detail',
    title: 'Дата и время',
    body: 'Выберите день и свободный слот — так бронируют площадку.',
    target: 'site-venue-slots',
  },
  {
    step: 4,
    page: 'detail',
    title: 'Оплата',
    body: 'Здесь подтверждают бронь и оплачивают. Забронировать слот можно после регистрации — создайте аккаунт и вернитесь к площадке.',
    target: 'site-venue-checkout',
    final: true,
  },
] as const satisfies ReadonlyArray<{
  step: number
  page: SiteGuidePage
  title: string
  body: string
  target: string
  final?: boolean
}>

export const SITE_GUIDE_LAST_STEP = SITE_GUIDE_STEPS.length - 1
export const SITE_GUIDE_CARD_STEP = 2
export const SITE_GUIDE_SLOTS_STEP = 3
export const SITE_GUIDE_CHECKOUT_STEP = 4

/**
 * Страницы площадок. Каталог ведёт не только на /venue/:id (партнёрские),
 * но и на /sport, /loft, /pools — тур обязан работать на всех.
 */
const DETAIL_PATH_RE = /^\/(venue|sport|loft|pools)\/[^/?#]+\/?$/

export function isSiteGuideDetailPath(pathname: string | null | undefined): boolean {
  return Boolean(pathname && DETAIL_PATH_RE.test(pathname))
}

/** Путь площадки из href ссылки; null — если ссылка ведёт не на площадку. */
export function siteGuideDetailPathFromHref(href: string | null | undefined): string | null {
  if (!href) return null
  let pathname = href.split(/[?#]/)[0]
  try {
    pathname = new URL(href, window.location.origin).pathname
  } catch { /* относительный href уже разобран выше */ }
  return isSiteGuideDetailPath(pathname) ? pathname : null
}

/** У бассейнов нет выбора слота — сразу шаг оплаты. */
export function siteGuideFirstDetailStep(detailPath: string): number {
  return detailPath.startsWith('/pools/') ? SITE_GUIDE_CHECKOUT_STEP : SITE_GUIDE_SLOTS_STEP
}

/**
 * Состояние «тур запущен» и выбранная площадка живут только в памяти вкладки:
 * после обновления страницы тур не должен всплывать сам.
 */
let guideActive = false
let guideDetailPath: string | null = null

export function readSiteGuideDetailPath(): string | null {
  return guideDetailPath
}

export function writeSiteGuideDetailPath(path: string): void {
  if (isSiteGuideDetailPath(path)) guideDetailPath = path
}

export function clearSiteGuideDetailPath(): void {
  guideDetailPath = null
}

/** Подходит ли текущий роут шагу (на нём есть цель подсветки). */
export function siteStepMatchesPath(step: number, pathname: string): boolean {
  const page = siteStepMeta(step).page
  if (page === 'home') return pathname === '/'
  if (page === 'catalog') return pathname === '/catalog' || pathname === '/catalog/'
  return isSiteGuideDetailPath(pathname)
}

/**
 * Шаг, соответствующий странице, на которую пользователь пришёл сам
 * (клик по карточке, «Найти площадки», «Назад» в браузере). Тур идёт за ним,
 * а не остаётся висеть на шаге, цели которого на этой странице нет.
 */
export function siteStepForPath(step: number, pathname: string): number {
  if (pathname === '/') return 0
  if (pathname === '/catalog' || pathname === '/catalog/') {
    if (step < 1) return 1
    return step > SITE_GUIDE_CARD_STEP ? SITE_GUIDE_CARD_STEP : step
  }
  if (isSiteGuideDetailPath(pathname)) {
    return Math.max(step, siteGuideFirstDetailStep(pathname))
  }
  return step
}

/** Куда вести для шага; null — площадка ещё не выбрана. */
export function siteStepPath(step: number): string | null {
  const page = siteStepMeta(step).page
  if (page === 'home') return '/'
  if (page === 'catalog') return '/catalog/'
  return guideDetailPath
}

/** Площадка, на которую ведёт подсвеченная карточка каталога. */
export function findFirstCatalogDetailPath(): string | null {
  if (typeof document === 'undefined') return null
  const anchors = [
    document.querySelector<HTMLAnchorElement>('[data-guide="site-catalog-first-card"] a[href]'),
    ...Array.from(document.querySelectorAll<HTMLAnchorElement>('.site-grid-catalog a[href]')),
  ]
  for (const anchor of anchors) {
    const path = siteGuideDetailPathFromHref(anchor?.getAttribute('href'))
    if (path) return path
  }
  return null
}

export function emitSiteGuideChange() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(SITE_GUIDE_CHANGE_EVENT))
}

export function createSiteProgress(
  status: GuideStatus,
  step = 0,
  opts?: { now?: number },
): GuideProgress {
  const now = opts?.now ?? Date.now()
  return {
    status,
    step: clampStep(step),
    updatedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + SITE_GUIDE_TTL_MS).toISOString(),
  }
}

function clampStep(step: number): number {
  return Math.max(0, Math.min(SITE_GUIDE_LAST_STEP, Math.floor(Number(step) || 0)))
}

export function isSiteProgressExpired(
  progress: GuideProgress | null | undefined,
  now = Date.now(),
): boolean {
  if (!progress?.expiresAt) return !progress
  const exp = Date.parse(progress.expiresAt)
  if (!Number.isFinite(exp)) return true
  return exp <= now
}

export function isSiteProgressAlive(
  progress: GuideProgress | null | undefined,
  now = Date.now(),
): boolean {
  if (!progress) return false
  if (isSiteProgressExpired(progress, now)) return false
  return (
    progress.status === 'dismissed'
    || progress.status === 'in_progress'
    || progress.status === 'completed'
  )
}

export function shouldShowSiteWelcome(
  progress: GuideProgress | null | undefined,
  now = Date.now(),
): boolean {
  if (!progress || isSiteProgressExpired(progress, now)) return true
  // После refresh тур скрыт (active только в памяти) — снова предложить приветствие.
  if (progress.status === 'in_progress' && !guideActive) return true
  return false
}

function parseProgress(raw: string | null): GuideProgress | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<GuideProgress>
    if (
      data.status !== 'dismissed'
      && data.status !== 'in_progress'
      && data.status !== 'completed'
    ) return null
    return {
      status: data.status,
      step: clampStep(Number(data.step)),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : undefined,
    }
  } catch {
    return null
  }
}

export function readSiteProgress(now = Date.now()): GuideProgress | null {
  const progress = parseProgress(localStorage.getItem(SITE_GUIDE_KEY))
  if (!progress) return null
  if (isSiteProgressExpired(progress, now)) {
    localStorage.removeItem(SITE_GUIDE_KEY)
    return null
  }
  return progress
}

export function writeSiteProgress(progress: GuideProgress): void {
  const current = readSiteProgress()
  const next: GuideProgress = {
    ...progress,
    step: clampStep(progress.step),
    expiresAt: progress.expiresAt ?? current?.expiresAt ?? createSiteProgress(progress.status, progress.step).expiresAt,
  }
  localStorage.setItem(SITE_GUIDE_KEY, JSON.stringify(next))
  emitSiteGuideChange()
}

export function clearSiteProgress(): void {
  localStorage.removeItem(SITE_GUIDE_KEY)
  clearSiteGuideDetailPath()
  emitSiteGuideChange()
}

export function readSiteGuideActive(): boolean {
  return guideActive
}

export function setSiteGuideActive(active: boolean): void {
  guideActive = active
  if (!active) clearSiteGuideDetailPath()
  emitSiteGuideChange()
}

/** Тур сейчас на экране: он сам управляет скроллом, остальные сбросы скролла молчат. */
export function isSiteGuideRunning(): boolean {
  return guideActive && readSiteProgress()?.status === 'in_progress'
}

export function siteStepMeta(step: number) {
  return SITE_GUIDE_STEPS[clampStep(step)]
}

/**
 * После логина/регистрации: если гостевой тур жив и in_progress|completed —
 * вернуть флаг «нужен кабинетный тур» и удалить гостевой ключ.
 */
export function consumeSiteProgressOnAuth(now = Date.now()): {
  shouldStartCabinet: boolean
  siteStatus: GuideStatus | null
} {
  const guest = readSiteProgress(now)
  if (!guest) return { shouldStartCabinet: false, siteStatus: null }
  const shouldStartCabinet = guest.status === 'in_progress' || guest.status === 'completed'
  clearSiteProgress()
  setSiteGuideActive(false)
  return { shouldStartCabinet, siteStatus: guest.status }
}
