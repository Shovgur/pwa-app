import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FOOTER_LEGAL_LINKS, LEGAL_PAGES } from './legalDocs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')

describe('публичные юридические ссылки', () => {
  it('ведут на страницы /legal, без архивных PDF', () => {
    for (const page of LEGAL_PAGES) {
      expect(page.href.startsWith('/legal/')).toBe(true)
    }
    const hrefs = FOOTER_LEGAL_LINKS.map((link) => link.href)
    expect(hrefs).toContain('/legal/oferta/')
    expect(hrefs).toContain('/legal/privacy/')
    expect(hrefs).toContain('/requisites/')
    expect(hrefs.some((href) => href.endsWith('.pdf'))).toBe(false)
  })

  it('бронирование не открывает PDF с плейсхолдерами', () => {
    const files = [
      'src/components/court-sheet/PaymentStep.tsx',
      'src/components/CourtDetailSheet.tsx',
    ]
    for (const file of files) {
      const text = readFileSync(join(root, file), 'utf8')
      expect(text).not.toContain('/docs/oferta-bookingo.pdf')
      expect(text).not.toContain('/docs/politika-bookingo.pdf')
    }
    expect(readFileSync(join(root, 'src/components/court-sheet/PaymentStep.tsx'), 'utf8')).toContain(
      'href="/legal/oferta/"',
    )
    expect(readFileSync(join(root, 'src/components/CourtDetailSheet.tsx'), 'utf8')).toContain(
      'href="/legal/privacy/"',
    )
  })

  it('не публикует старые шаблоны PDF в public/docs', () => {
    const names = readdirSync(join(root, 'public/docs'))
    expect(names).not.toContain('oferta-bookingo.pdf')
    expect(names).not.toContain('politika-bookingo.pdf')
    expect(names).not.toContain('pravila-otzyvov-bookingo.pdf')
  })
})
