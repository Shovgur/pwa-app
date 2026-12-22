import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { NoIndexHead, SeoHead } from './SeoHead'
import { NotFoundPage } from '../pages/NotFoundPage'
import { releaseSeoShell } from '../lib/seoShell'

const indexHtml = readFileSync(resolve(__dirname, '../../index.html'), 'utf8')
const headHtml = /<head>([\s\S]*?)<\/head>/.exec(indexHtml)![1].replace(/<script[\s\S]*?<\/script>/g, '')
const bodyHtml = /<body>([\s\S]*?)<\/body>/.exec(indexHtml)![1]
// Браузер с включённым JS не разбирает содержимое noscript в head, поэтому для проверки выкидываем блок.
const staticHead = headHtml.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')

function count(selector: string) {
  return document.head.querySelectorAll(selector).length
}

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50))
  })
}

describe('мета-теги: статическая оболочка + react-helmet-async', () => {
  beforeEach(() => {
    document.head.innerHTML = staticHead
    document.body.innerHTML = bodyHtml.replace(/<script[\s\S]*?<\/script>/g, '')
  })
  afterEach(() => {
    document.head.innerHTML = ''
    document.body.innerHTML = ''
  })

  it('в сыром index.html есть title, description, canonical и h1 главной, JSON-LD с брендом BookinGo', () => {
    expect(indexHtml).toContain('<title data-seo-shell>BookinGo — бронируй площадки за одну минуту</title>')
    expect(indexHtml).toContain('name="description"')
    expect(indexHtml).toContain('rel="canonical" href="https://bookingo.ru/"')
    expect(indexHtml).toContain('<h1>Бронируй площадки за одну минуту</h1>')
    expect(indexHtml).toContain('"name": "BookinGo"')
    expect(indexHtml).toContain('"legalName": "Индивидуальный предприниматель Новожилов Антон"')
    expect(indexHtml).not.toMatch(/комисси|80\s*\/\s*20/i)
  })

  it('после снятия оболочки и SeoHead остаётся один title, description, canonical и og-набор маршрута', async () => {
    releaseSeoShell()
    render(
      <HelmetProvider>
        <SeoHead title="Арбат — расписание" description="Сеансы Арбат" path="/pools/abc/" />
      </HelmetProvider>,
    )
    await flush()
    expect(document.title).toBe('Арбат — расписание | BookinGo')
    expect(count('title')).toBe(1)
    expect(count('meta[name="description"]')).toBe(1)
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toBe('Сеансы Арбат')
    const canonicals = document.head.querySelectorAll('link[rel="canonical"]')
    expect(canonicals).toHaveLength(1)
    expect(canonicals[0].getAttribute('href')).toBe('https://bookingo.ru/pools/abc/')
    for (const p of ['og:url', 'og:title', 'og:description', 'og:image', 'og:type']) {
      expect(count(`meta[property="${p}"]`)).toBe(1)
    }
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://bookingo.ru/pools/abc/')
    expect(document.head.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe('Арбат — расписание | BookinGo')
    for (const n of ['twitter:title', 'twitter:description', 'twitter:image']) {
      expect(count(`meta[name="${n}"]`)).toBe(1)
    }
    expect(count('meta[name="robots"]')).toBe(0)
  })

  it('ставит canonical статической страницы со слэшем, даже если path пришёл без него', async () => {
    releaseSeoShell()
    render(
      <HelmetProvider>
        <SeoHead title="Бассейны онлайн" description="Сеансы" path="/pools" />
      </HelmetProvider>,
    )
    await flush()
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://bookingo.ru/pools/')
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://bookingo.ru/pools/')
  })

  it('ставит canonical карточки со слэшем, даже если path пришёл без него', async () => {
    releaseSeoShell()
    render(
      <HelmetProvider>
        <SeoHead title="Friendly Poker Club — турниры" description="Турниры Friendly Poker Club" path="/poker/club-1" />
      </HelmetProvider>,
    )
    await flush()
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://bookingo.ru/poker/club-1/')
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://bookingo.ru/poker/club-1/')
  })

  it('NoIndexHead: noindex, без canonical и статических description/og', async () => {
    releaseSeoShell()
    render(
      <HelmetProvider>
        <NoIndexHead title="Вход" />
      </HelmetProvider>,
    )
    await flush()
    expect(count('title')).toBe(1)
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
    expect(count('link[rel="canonical"]')).toBe(0)
    expect(count('meta[name="description"]')).toBe(0)
    expect(count('meta[property="og:url"]')).toBe(0)
  })

  it('неизвестный маршрут: страница 404 с noindex', async () => {
    releaseSeoShell()
    const { getByText } = render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/nope']}>
          <Routes>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>,
    )
    await flush()
    expect(getByText('Страница не найдена', { selector: 'h1' })).toBeTruthy()
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toContain('noindex')
    expect(count('link[rel="canonical"]')).toBe(0)
  })
})
