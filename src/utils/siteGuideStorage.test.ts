import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  SITE_GUIDE_CARD_STEP,
  SITE_GUIDE_CHECKOUT_STEP,
  SITE_GUIDE_KEY,
  SITE_GUIDE_LAST_STEP,
  SITE_GUIDE_SLOTS_STEP,
  SITE_GUIDE_TTL_MS,
  clearSiteProgress,
  consumeSiteProgressOnAuth,
  createSiteProgress,
  findFirstCatalogDetailPath,
  isSiteGuideDetailPath,
  isSiteGuideRunning,
  isSiteProgressExpired,
  readSiteGuideDetailPath,
  readSiteProgress,
  setSiteGuideActive,
  shouldShowSiteWelcome,
  siteGuideFirstDetailStep,
  siteStepForPath,
  siteStepMatchesPath,
  siteStepPath,
  writeSiteGuideDetailPath,
  writeSiteProgress,
} from './siteGuideStorage'

describe('siteGuideStorage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    setSiteGuideActive(false)
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-12T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('гость: dismissed пишет expiresAt и прячет welcome', () => {
    const now = Date.now()
    writeSiteProgress(createSiteProgress('dismissed', 0, { now }))

    expect(shouldShowSiteWelcome(readSiteProgress(now))).toBe(false)
    expect(readSiteProgress(now)?.status).toBe('dismissed')
    expect(readSiteProgress(now)?.expiresAt).toBeTruthy()
  })

  it('гость: через 7 дней ключ считается пустым и welcome снова можно показать', () => {
    const now = Date.now()
    writeSiteProgress(createSiteProgress('dismissed', 0, { now }))

    const after = now + SITE_GUIDE_TTL_MS + 1000
    expect(isSiteProgressExpired(readSiteProgress(now)!, after)).toBe(true)
    expect(readSiteProgress(after)).toBeNull()
    expect(shouldShowSiteWelcome(null, after)).toBe(true)
    expect(localStorage.getItem(SITE_GUIDE_KEY)).toBeNull()
  })

  it('гость in_progress сохраняет step; без active снова предлагаем welcome', () => {
    writeSiteProgress(createSiteProgress('in_progress', 2))
    expect(readSiteProgress()?.step).toBe(2)
    expect(shouldShowSiteWelcome(readSiteProgress())).toBe(true)

    setSiteGuideActive(true)
    expect(shouldShowSiteWelcome(readSiteProgress())).toBe(false)
  })

  it('логин: consumeSiteProgressOnAuth при in_progress чистит гостя и сигналит кабинет', () => {
    writeSiteProgress(createSiteProgress('in_progress', 1))
    const result = consumeSiteProgressOnAuth()

    expect(result.shouldStartCabinet).toBe(true)
    expect(result.siteStatus).toBe('in_progress')
    expect(localStorage.getItem(SITE_GUIDE_KEY)).toBeNull()
  })

  it('логин: dismissed не стартует кабинет, но чистит гостя', () => {
    writeSiteProgress(createSiteProgress('dismissed', 0))
    const result = consumeSiteProgressOnAuth()

    expect(result.shouldStartCabinet).toBe(false)
    expect(localStorage.getItem(SITE_GUIDE_KEY)).toBeNull()
  })

  it('повторный заход с живым completed не открывает welcome', () => {
    writeSiteProgress(createSiteProgress('completed', 2))
    expect(shouldShowSiteWelcome(readSiteProgress())).toBe(false)
  })

  it('clearSiteProgress удаляет ключ', () => {
    writeSiteProgress(createSiteProgress('in_progress', 0))
    clearSiteProgress()
    expect(readSiteProgress()).toBeNull()
  })

  it('тур: 5 шагов', () => {
    expect(SITE_GUIDE_LAST_STEP).toBe(4)
  })

  it('страницей площадки считается любой из /venue, /sport, /loft, /pools', () => {
    for (const path of ['/venue/abc', '/sport/1', '/loft/7', '/pools/12', '/pools/12/']) {
      expect(isSiteGuideDetailPath(path)).toBe(true)
    }
    for (const path of ['/', '/catalog', '/sport', '/sport/', '/partner/venue/1', null]) {
      expect(isSiteGuideDetailPath(path)).toBe(false)
    }
  })

  it('шаги площадки подходят любой странице площадки, шаги каталога — только каталогу', () => {
    expect(siteStepMatchesPath(0, '/')).toBe(true)
    expect(siteStepMatchesPath(1, '/catalog')).toBe(true)
    expect(siteStepMatchesPath(2, '/sport/1')).toBe(false)
    expect(siteStepMatchesPath(SITE_GUIDE_SLOTS_STEP, '/sport/1')).toBe(true)
    expect(siteStepMatchesPath(SITE_GUIDE_CHECKOUT_STEP, '/pools/3')).toBe(true)
    expect(siteStepMatchesPath(SITE_GUIDE_SLOTS_STEP, '/catalog')).toBe(false)
  })

  it('путь шага площадки берётся из выбранной карточки', () => {
    expect(siteStepPath(0)).toBe('/')
    expect(siteStepPath(2)).toBe('/catalog/')
    expect(siteStepMatchesPath(1, '/catalog/')).toBe(true)
    expect(siteStepPath(SITE_GUIDE_SLOTS_STEP)).toBeNull()

    writeSiteGuideDetailPath('/catalog')
    expect(readSiteGuideDetailPath()).toBeNull()

    writeSiteGuideDetailPath('/sport/1')
    expect(siteStepPath(SITE_GUIDE_SLOTS_STEP)).toBe('/sport/1')
    expect(siteStepPath(SITE_GUIDE_CHECKOUT_STEP)).toBe('/sport/1')
  })

  it('у бассейнов нет слотов — первый шаг площадки сразу оплата', () => {
    expect(siteGuideFirstDetailStep('/sport/1')).toBe(SITE_GUIDE_SLOTS_STEP)
    expect(siteGuideFirstDetailStep('/loft/1')).toBe(SITE_GUIDE_SLOTS_STEP)
    expect(siteGuideFirstDetailStep('/venue/abc')).toBe(SITE_GUIDE_SLOTS_STEP)
    expect(siteGuideFirstDetailStep('/pools/1')).toBe(SITE_GUIDE_CHECKOUT_STEP)
  })

  it('шаг следует за страницей, на которой находится пользователь', () => {
    // «Далее» уже записал шаг 1, но роут ещё главная — показываем шаг 0.
    expect(siteStepForPath(1, '/')).toBe(0)
    expect(siteStepForPath(0, '/catalog')).toBe(1)
    expect(siteStepForPath(2, '/catalog')).toBe(2)
    expect(siteStepForPath(4, '/catalog')).toBe(SITE_GUIDE_CARD_STEP)
    // Клик по карточке на шаге 3 → страница площадки → шаг «Дата и время».
    expect(siteStepForPath(SITE_GUIDE_CARD_STEP, '/sport/2')).toBe(SITE_GUIDE_SLOTS_STEP)
    expect(siteStepForPath(SITE_GUIDE_CARD_STEP, '/pools/2')).toBe(SITE_GUIDE_CHECKOUT_STEP)
    expect(siteStepForPath(SITE_GUIDE_CHECKOUT_STEP, '/sport/2')).toBe(SITE_GUIDE_CHECKOUT_STEP)
    // Страница вне тура шаг не меняет.
    expect(siteStepForPath(2, '/about')).toBe(2)
  })

  it('findFirstCatalogDetailPath берёт ссылку подсвеченной карточки любого типа', () => {
    document.body.innerHTML = `
      <div class="site-grid-catalog">
        <div data-guide="site-catalog-first-card"><a href="/sport/1">card</a></div>
        <div><a href="/venue/42">card</a></div>
      </div>
    `
    expect(findFirstCatalogDetailPath()).toBe('/sport/1')

    document.body.innerHTML = `
      <div class="site-grid-catalog">
        <div><a href="/catalog?type=sport">filter</a></div>
        <div><a href="/pools/9?from=catalog">card</a></div>
      </div>
    `
    expect(findFirstCatalogDetailPath()).toBe('/pools/9')

    document.body.innerHTML = ''
    expect(findFirstCatalogDetailPath()).toBeNull()
  })

  it('тур запущен только в памяти вкладки: в хранилищах флага нет', () => {
    writeSiteProgress(createSiteProgress('in_progress', 2))
    expect(isSiteGuideRunning()).toBe(false)

    setSiteGuideActive(true)
    expect(isSiteGuideRunning()).toBe(true)
    expect(sessionStorage.length).toBe(0)
    expect(Object.keys(localStorage)).toEqual([SITE_GUIDE_KEY])
  })

  it('обновление страницы: тур скрыт, снова показываем приветствие', async () => {
    writeSiteProgress(createSiteProgress('in_progress', 2))
    setSiteGuideActive(true)
    writeSiteGuideDetailPath('/sport/1')

    // Перезагрузка = модуль загружается заново, localStorage сохраняется.
    vi.resetModules()
    const reloaded = await import('./siteGuideStorage')

    expect(reloaded.readSiteProgress()?.step).toBe(2)
    expect(reloaded.readSiteGuideActive()).toBe(false)
    expect(reloaded.isSiteGuideRunning()).toBe(false)
    expect(reloaded.readSiteGuideDetailPath()).toBeNull()
    expect(reloaded.shouldShowSiteWelcome(reloaded.readSiteProgress())).toBe(true)
  })

  it('выключение тура забывает выбранную площадку', () => {
    setSiteGuideActive(true)
    writeSiteGuideDetailPath('/loft/3')
    setSiteGuideActive(false)
    expect(readSiteGuideDetailPath()).toBeNull()
  })
})
