import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEAD_POOL_IDS, STATIC_SITEMAP_PAGES, catalogCardPath, isHiddenTestPool, publicCanonicalPath, publicCatalogPools } from './seo-catalog.mjs'
import { SEO_SHELL_ROUTES, applySeoShell, catalogCardRoutes } from './seo-shells.mjs'

describe('правила каталога для sitemap', () => {
  it('прячет тестовый бассейн так же, как витрина', () => {
    expect(isHiddenTestPool({ name: 'Тест' })).toBe(true)
    expect(isHiddenTestPool({ name: 'Бассейн тест' })).toBe(true)
    expect(isHiddenTestPool({ name: 'На Конева' })).toBe(false)
  })

  it('оставляет живые бассейны Омска и убирает Тест и мёртвый код', () => {
    const rows = publicCatalogPools([
      { code: '9ef99c3c67cdc9409d47ede595004c0a', name: 'На Конева' },
      { code: 'ac8bc4df3b7a9c3f5ca54f3123721b68', name: 'На Дианова' },
      { code: '29b06e3ef5a8cdfa020db5a91b007c1f', name: 'Тест' },
      { code: '5259fd93c4ba14296e8dee721013fec7', name: 'Старый' },
      { code: '2767ce1a4896448d1cd7c8b49bc89957', name: 'Арбат' },
    ])
    expect(rows.map((p) => p.code)).toEqual([
      '9ef99c3c67cdc9409d47ede595004c0a',
      'ac8bc4df3b7a9c3f5ca54f3123721b68',
      '2767ce1a4896448d1cd7c8b49bc89957',
    ])
    expect(DEAD_POOL_IDS.has('5259fd93c4ba14296e8dee721013fec7')).toBe(true)
  })

  it('карточки бассейна и клуба заканчиваются слэшем', () => {
    expect(catalogCardPath('pools', '2767ce1a4896448d1cd7c8b49bc89957')).toBe('/pools/2767ce1a4896448d1cd7c8b49bc89957/')
    expect(catalogCardPath('poker', 'd18ea672-bb7e-44f8-8813-b777ab8183db')).toBe('/poker/d18ea672-bb7e-44f8-8813-b777ab8183db/')
  })

  it('статические страницы sitemap заканчиваются слэшем, главная остаётся /', () => {
    expect(STATIC_SITEMAP_PAGES.map((page) => page.path)).toEqual([
      '/',
      '/catalog/',
      '/pools/',
      '/poker/',
      '/partners/',
      '/how-it-works/',
      '/requisites/',
      '/legal/privacy/',
      '/legal/oferta/',
      '/legal/reviews/',
      '/legal/consent/',
    ])
    expect(publicCanonicalPath('/pools')).toBe('/pools/')
    expect(publicCanonicalPath('/legal/privacy')).toBe('/legal/privacy/')
    expect(publicCanonicalPath('/')).toBe('/')
  })
})

describe('SEO-оболочки', () => {
  it('подставляет уникальные title, canonical и h1', () => {
    const html = `<!doctype html><html><head>
    <!-- seo-shell:start -->
    <!-- seo-shell:end -->
    </head><body><div id="root"><!-- seo-shell-body:start --><!-- seo-shell-body:end --></div></body></html>`
    const pools = SEO_SHELL_ROUTES.find((r) => r.path === '/pools/')
    const out = applySeoShell(html, pools)
    expect(out).toContain('<title data-seo-shell>Бассейны онлайн — расписание и билеты | BookinGo</title>')
    expect(out).toContain('rel="canonical" href="https://bookingo.ru/pools/"')
    expect(SEO_SHELL_ROUTES.every((route) => route.path === '/' || route.path.endsWith('/'))).toBe(true)
    expect(out).toContain('<h1>Бассейны</h1>')
    expect(out).not.toContain('/sport')
    expect(out).not.toContain('/loft')
  })

  it('пишет карточки бассейна и клуба с именем и адресом, без Тест', () => {
    const routes = catalogCardRoutes(
      [
        { code: '2767ce1a4896448d1cd7c8b49bc89957', name: 'Арбат', address: 'Композиторская улица, 17, Москва', city: 'Москва' },
        { code: '29b06e3ef5a8cdfa020db5a91b007c1f', name: 'Тест', address: 'Большая Филёвская ул. 18, Москва', city: 'Москва' },
        { code: '9ef99c3c67cdc9409d47ede595004c0a', name: 'На Конева', address: 'ул. Конева, 85, Омск', city: 'Омск' },
      ],
      [{ id: 'd18ea672-bb7e-44f8-8813-b777ab8183db', name: 'Friendly Green Edition', address: 'ул. Серпуховский Вал, 3 (м. Тульская)', city: 'Москва' }],
    )
    expect(routes.map((r) => r.path)).toEqual([
      '/pools/2767ce1a4896448d1cd7c8b49bc89957/',
      '/pools/9ef99c3c67cdc9409d47ede595004c0a/',
      '/poker/d18ea672-bb7e-44f8-8813-b777ab8183db/',
    ])
    const html = `<!doctype html><html><head>
    <!-- seo-shell:start -->
    <!-- seo-shell:end -->
    </head><body><div id="root"><!-- seo-shell-body:start --><!-- seo-shell-body:end --></div></body></html>`
    const arbat = applySeoShell(html, routes[0])
    expect(arbat).toContain('<title data-seo-shell>Арбат — расписание и билеты онлайн | BookinGo</title>')
    expect(arbat).toContain('rel="canonical" href="https://bookingo.ru/pools/2767ce1a4896448d1cd7c8b49bc89957/"')
    expect(arbat).toContain('<h1>Арбат</h1>')
    expect(arbat).toContain('Композиторская улица, 17, Москва')
    const club = applySeoShell(html, routes[2])
    expect(club).toContain('<title data-seo-shell>Friendly Green Edition — турниры | BookinGo</title>')
    expect(club).toContain('rel="canonical" href="https://bookingo.ru/poker/d18ea672-bb7e-44f8-8813-b777ab8183db/"')
    expect(club).toContain('<h1>Friendly Green Edition</h1>')
    expect(club).toContain('ул. Серпуховский Вал, 3 (м. Тульская), Москва')
    expect(club).not.toContain('комисси')
  })
})

describe('public/sitemap.xml', () => {
  const xml = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8')

  it('совпадает с живой витриной: Омск есть, Тест и мёртвый код нет, partners и legal есть', () => {
    expect(xml).toContain('<loc>https://bookingo.ru/pools/9ef99c3c67cdc9409d47ede595004c0a/</loc>')
    expect(xml).toContain('<loc>https://bookingo.ru/pools/ac8bc4df3b7a9c3f5ca54f3123721b68/</loc>')
    expect(xml).toContain('<loc>https://bookingo.ru/poker/d18ea672-bb7e-44f8-8813-b777ab8183db/</loc>')
    expect(xml).not.toMatch(/https:\/\/bookingo\.ru\/(?:pools|poker)\/[^/<]+<\/loc>/)
    expect(xml).not.toContain('5259fd93c4ba14296e8dee721013fec7')
    expect(xml).not.toContain('29b06e3ef5a8cdfa020db5a91b007c1f')
    expect(xml).toContain('<loc>https://bookingo.ru/partners/</loc>')
    expect(xml).toContain('<loc>https://bookingo.ru/legal/privacy/</loc>')
    expect(xml).toContain('<loc>https://bookingo.ru/legal/oferta/</loc>')
    expect(xml).toContain('<loc>https://bookingo.ru/legal/reviews/</loc>')
    expect(xml).toContain('<loc>https://bookingo.ru/legal/consent/</loc>')
    expect(xml).not.toContain('/sport/')
    expect(xml).not.toContain('/loft/')
  })

  it('каждый loc — финальный URL со слэшем, без редиректа', () => {
    const locs = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
    expect(locs).toHaveLength(110)
    expect(locs[0]).toBe('https://bookingo.ru/')
    for (const loc of locs) {
      expect(loc.endsWith('/')).toBe(true)
    }
    for (const path of [
      '/catalog/',
      '/pools/',
      '/poker/',
      '/partners/',
      '/how-it-works/',
      '/requisites/',
      '/legal/privacy/',
      '/legal/oferta/',
      '/legal/reviews/',
      '/legal/consent/',
    ]) {
      expect(locs).toContain(`https://bookingo.ru${path}`)
    }
    expect(xml).not.toMatch(/<loc>https:\/\/bookingo\.ru\/(?:catalog|pools|poker|partners|how-it-works|requisites|legal\/(?:privacy|oferta|reviews|consent))<\/loc>/)
  })
})

describe('снимок каталога для оболочек карточек', () => {
  it('содержит живые бассейны Омска и клубы, без мёртвого кода', () => {
    const snap = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/seo-catalog-snapshot.json'), 'utf8'))
    const codes = (snap.pools ?? []).map((p) => p.code)
    expect(codes).toContain('9ef99c3c67cdc9409d47ede595004c0a')
    expect(codes).toContain('ac8bc4df3b7a9c3f5ca54f3123721b68')
    expect(codes).not.toContain('5259fd93c4ba14296e8dee721013fec7')
    expect((snap.clubs ?? []).map((c) => c.id)).toContain('d18ea672-bb7e-44f8-8813-b777ab8183db')
    const routes = catalogCardRoutes(snap.pools, snap.clubs)
    expect(routes.filter((r) => r.path.startsWith('/pools/'))).toHaveLength(95)
    expect(routes.filter((r) => r.path.startsWith('/poker/'))).toHaveLength(4)
    expect(routes.some((r) => r.path.includes('29b06e3ef5a8cdfa020db5a91b007c1f'))).toBe(false)
  })
})
