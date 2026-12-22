#!/usr/bin/env node
// После vite build пишет HTML-оболочки публичных маршрутов: title, description, canonical, h1.
// Карточки бассейнов и клубов берутся из живого публичного API на момент сборки.
// Nginx с try_files $uri $uri/ отдаёт pools/<code>/index.html. Канонические URL карточек заканчиваются слэшем.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SITE } from './seo-catalog.mjs'
import { SEO_SHELL_ROUTES, applySeoShell, catalogCardRoutes } from './seo-shells.mjs'

const distDir = resolve(process.env.SEO_SHELL_DIST || fileURLToPath(new URL('../dist', import.meta.url)))
const apiBase = (process.env.SEO_SHELL_API_BASE || process.env.SITEMAP_API_BASE || SITE).replace(/\/$/, '')
const template = readFileSync(resolve(distDir, 'index.html'), 'utf8')

const SNAPSHOT = fileURLToPath(new URL('./seo-catalog-snapshot.json', import.meta.url))

async function getJson(path) {
  let lastError
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const res = await fetch(`${apiBase}${path}`, { signal: AbortSignal.timeout(25000) })
      if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
      return await res.json()
    } catch (err) {
      lastError = err
      await new Promise((resolveWait) => setTimeout(resolveWait, attempt * 1500))
    }
  }
  throw lastError
}

async function loadCatalog() {
  if (process.env.SEO_SHELL_CATALOG) {
    return JSON.parse(readFileSync(process.env.SEO_SHELL_CATALOG, 'utf8'))
  }
  try {
    const [{ pools }, { clubs }] = await Promise.all([getJson('/api/pools'), getJson('/api/poker/clubs')])
    console.log(`seo catalog: live API ${apiBase}`)
    return { pools, clubs }
  } catch (err) {
    const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8'))
    console.warn(`seo catalog: live API недоступен (${err.cause?.code || err.message}), взят снимок scripts/seo-catalog-snapshot.json`)
    return snapshot
  }
}

function writeRoute(route) {
  const rel = route.path.replace(/^\/+|\/+$/g, '')
  const out = rel ? join(distDir, rel, 'index.html') : join(distDir, 'index.html')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, applySeoShell(template, route))
}

const catalog = await loadCatalog()
const cardRoutes = catalogCardRoutes(catalog.pools, catalog.clubs)
if (!cardRoutes.some((route) => route.path.startsWith('/pools/')) || !cardRoutes.some((route) => route.path.startsWith('/poker/'))) {
  throw new Error('API вернул пустой каталог карточек, SEO-оболочки не записаны')
}

const routes = [...SEO_SHELL_ROUTES, ...cardRoutes]
for (const route of routes) writeRoute(route)

const poolCards = cardRoutes.filter((route) => route.path.startsWith('/pools/')).length
const clubCards = cardRoutes.filter((route) => route.path.startsWith('/poker/')).length
console.log(`seo shells: ${routes.length} HTML (${SEO_SHELL_ROUTES.length} static, ${poolCards} pools, ${clubCards} clubs)`)
