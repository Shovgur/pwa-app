import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const PUBLIC_COPY_FILES = [
  'index.html',
  'src/pages/PartnersPage.tsx',
  'src/pages/LandingPage.tsx',
  'src/pages/HowItWorksPage.tsx',
  'src/pages/CatalogPage.tsx',
  'src/pages/PokerClubPage.tsx',
  'src/pages/PokerClubsPage.tsx',
  'src/pages/PoolsPage.tsx',
  'src/pages/PoolDetailPage.tsx',
  'src/components/SeoHead.tsx',
  'src/components/layout/PublicLayout.tsx',
  'src/components/layout/SiteLegalBar.tsx',
  'src/data/venues.ts',
  'src/lib/partnerShowcase.ts',
  'src/lib/catalogChips.ts',
  'scripts/seo-shells.mjs',
]

describe('публичные тексты без коммерческих условий', () => {
  it.each(PUBLIC_COPY_FILES)('%s не упоминает комиссию и проценты', (file) => {
    const text = readFileSync(resolve(process.cwd(), file), 'utf8')
    expect(text).not.toMatch(/комисси|агентск\w* вознагражд|абонплат|80\s*\/\s*20/i)
  })
})
