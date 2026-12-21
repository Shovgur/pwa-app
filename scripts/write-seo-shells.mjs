#!/usr/bin/env node
// После vite build пишет HTML-оболочки публичных маршрутов: title, description, canonical, h1.
// Nginx с try_files $uri $uri/ отдаёт pools/index.html для /pools без отдельной правки, если каталог уже так устроен.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SEO_SHELL_ROUTES, applySeoShell } from './seo-shells.mjs'

const distDir = resolve(process.env.SEO_SHELL_DIST || fileURLToPath(new URL('../dist', import.meta.url)))
const template = readFileSync(resolve(distDir, 'index.html'), 'utf8')

for (const route of SEO_SHELL_ROUTES) {
  const out = route.path === '/' ? join(distDir, 'index.html') : join(distDir, route.path.slice(1), 'index.html')
  mkdirSync(dirname(out), { recursive: true })
  writeFileSync(out, applySeoShell(template, route))
}

console.log(`seo shells: ${SEO_SHELL_ROUTES.length} HTML (${SEO_SHELL_ROUTES.map((r) => r.path).join(', ')})`)
