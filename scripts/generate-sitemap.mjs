#!/usr/bin/env node
// Генерация public/sitemap.xml из публичного API каталога.
// Запуск: node scripts/generate-sitemap.mjs  (API: SITEMAP_API_BASE, по умолчанию https://bookingo.ru)
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  SITE,
  STATIC_SITEMAP_PAGES,
  catalogCardPath,
  publicCatalogPools,
} from './seo-catalog.mjs'

const API = (process.env.SITEMAP_API_BASE || SITE).replace(/\/$/, '')
const OUT = fileURLToPath(new URL('../public/sitemap.xml', import.meta.url))
const SNAPSHOT = fileURLToPath(new URL('./seo-catalog-snapshot.json', import.meta.url))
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

const [{ pools }, { clubs }] = await Promise.all([getJson('/api/pools'), getJson('/api/poker/clubs')])
writeFileSync(SNAPSHOT, `${JSON.stringify({ generatedFrom: API, pools, clubs }, null, 2)}\n`)
const publicPools = publicCatalogPools(pools)
if (!publicPools.length || !clubs?.length) throw new Error('API вернул пустой каталог, sitemap не перезаписан')

const urls = [
  ...STATIC_SITEMAP_PAGES.map((p) => ({ loc: p.path, lastmod: gitDate(p.file), changefreq: p.changefreq, priority: p.priority })),
  ...publicPools.map((p) => ({ loc: catalogCardPath('pools', p.code), lastmod: today, changefreq: 'daily', priority: '0.8' })),
  ...clubs.map((c) => ({ loc: catalogCardPath('poker', c.id), lastmod: today, changefreq: 'daily', priority: '0.8' })),
]

const body = urls
  .map(
    (u) => `  <url>
    <loc>${SITE}${u.loc === '/' ? '/' : u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  )
  .join('\n')

writeFileSync(OUT, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`)
console.log(`sitemap.xml: ${urls.length} URL (${publicPools.length} бассейнов, ${clubs.length} клубов)`)
