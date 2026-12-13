import { render } from '@testing-library/react'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PartnersPage } from './PartnersPage'

vi.mock('../components/ParticleField', () => ({ ParticleField: () => null }))

describe('/partners', () => {
  it('подвал вынесен в поток через partners-shell и без коммерческих условий', () => {
    const { container } = render(
      <HelmetProvider>
        <MemoryRouter>
          <PartnersPage />
        </MemoryRouter>
      </HelmetProvider>,
    )
    const shell = container.querySelector('.partners-shell')
    expect(shell).toBeTruthy()
    expect(shell?.querySelector(':scope > .partners-content')).toBeTruthy()
    expect(shell?.querySelector(':scope > .site-legal--anchored')).toBeTruthy()
    const text = container.textContent ?? ''
    expect(text).not.toMatch(/комисси|процент|80\s*\/\s*20|80\s?%|20\s?%|абонплат|вознагражд|без затрат|платите/i)
  })
})
