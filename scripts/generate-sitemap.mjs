#!/usr/bin/env node
// Генерация public/sitemap.xml из публичного API каталога.
// Запуск: node scripts/generate-sitemap.mjs  (API: SITEMAP_API_BASE, по умолчанию https://bookingo.ru)
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SITE = 'https://bookingo.ru'
const API = (process.env.SITEMAP_API_BASE || SITE).replace(/\/$/, '')
const OUT = fileURLToPath(new URL('../public/sitemap.xml', import.meta.url))
const today = new Date().toISOString().slice(0, 10)

function gitDate(file) {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { encoding: 'utf8' }).trim() || today
  } catch {
    return today
  }
}

async function getJson(path) {
  const res = await fetch(`${API}${path}`)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return res.json()
}

const staticPages = [
  { path: '/', file: 'src/pages/LandingPage.tsx', changefreq: 'weekly', priority: '1.0' },
  { path: '/catalog', file: 'src/pages/CatalogPage.tsx', changefreq: 'daily', priority: '0.9' },
  { path: '/pools', file: 'src/pages/PoolsPage.tsx', changefreq: 'daily', priority: '0.9' },
  { path: '/poker', file: 'src/pages/PokerClubsPage.tsx', changefreq: 'daily', priority: '0.9' },
  { path: '/how-it-works', file: 'src/pages/HowItWorksPage.tsx', changefreq: 'monthly', priority: '0.7' },
  { path: '/requisites', file: 'src/pages/RequisitesPage.tsx', changefreq: 'yearly', priority: '0.3' },
]

const [{ pools }, { clubs }] = await Promise.all([getJson('/api/pools'), getJson('/api/poker/clubs')])
if (!pools?.length || !clubs?.length) throw new Error('API вернул пустой каталог, sitemap не перезаписан')

const urls = [
  ...staticPages.map((p) => ({ loc: p.path, lastmod: gitDate(p.file), changefreq: p.changefreq, priority: p.priority })),
  ...pools.map((p) => ({ loc: `/pools/${p.code}`, lastmod: today, changefreq: 'daily', priority: '0.8' })),
  ...clubs.map((c) => ({ loc: `/poker/${c.id}`, lastmod: today, changefreq: 'daily', priority: '0.8' })),
]

const body = urls
  .map(
    (u) => `  <url>
    <loc>${SITE}${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join('\n')

writeFileSync(OUT, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`)
console.log(`sitemap.xml: ${urls.length} URL (${pools.length} бассейнов, ${clubs.length} клубов)`)
