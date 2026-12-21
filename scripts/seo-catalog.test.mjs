import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEAD_POOL_IDS, isHiddenTestPool, publicCatalogPools } from './seo-catalog.mjs'
import { SEO_SHELL_ROUTES, applySeoShell } from './seo-shells.mjs'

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
})

describe('SEO-оболочки', () => {
  it('подставляет уникальные title, canonical и h1', () => {
    const html = `<!doctype html><html><head>
    <!-- seo-shell:start -->
    <!-- seo-shell:end -->
    </head><body><div id="root"><!-- seo-shell-body:start --><!-- seo-shell-body:end --></div></body></html>`
    const pools = SEO_SHELL_ROUTES.find((r) => r.path === '/pools')
    const out = applySeoShell(html, pools)
    expect(out).toContain('<title data-seo-shell>Бассейны онлайн — расписание и билеты | BookinGo</title>')
    expect(out).toContain('rel="canonical" href="https://bookingo.ru/pools"')
    expect(out).toContain('<h1>Бассейны</h1>')
    expect(out).not.toContain('/sport')
    expect(out).not.toContain('/loft')
  })
})

describe('public/sitemap.xml', () => {
  const xml = readFileSync(resolve(process.cwd(), 'public/sitemap.xml'), 'utf8')

  it('совпадает с живой витриной: Омск есть, Тест и мёртвый код нет, partners и legal есть', () => {
    expect(xml).toContain('https://bookingo.ru/pools/9ef99c3c67cdc9409d47ede595004c0a')
    expect(xml).toContain('https://bookingo.ru/pools/ac8bc4df3b7a9c3f5ca54f3123721b68')
    expect(xml).not.toContain('5259fd93c4ba14296e8dee721013fec7')
    expect(xml).not.toContain('29b06e3ef5a8cdfa020db5a91b007c1f')
    expect(xml).toContain('https://bookingo.ru/partners')
    expect(xml).toContain('https://bookingo.ru/legal/privacy')
    expect(xml).toContain('https://bookingo.ru/legal/oferta')
    expect(xml).toContain('https://bookingo.ru/legal/reviews')
    expect(xml).toContain('https://bookingo.ru/legal/consent')
    expect(xml).not.toContain('/sport/')
    expect(xml).not.toContain('/loft/')
  })
})
