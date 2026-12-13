import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { HowItWorksPage } from './HowItWorksPage'

describe('Как это работает', () => {
  it('без выдуманных площадок и услуг, примеры про бассейны и покер', async () => {
    const { container } = render(
      <HelmetProvider>
        <MemoryRouter>
          <HowItWorksPage />
        </MemoryRouter>
      </HelmetProvider>,
    )
    await userEvent.setup().click(screen.getByRole('button', { name: /отменить бронь/ }))
    const text = container.textContent ?? ''
    for (const fake of ['AquaSport', 'Sunset', 'СПб', '15%', 'Кейтеринг', 'кейтеринг', 'Теннисный', 'Проектор', 'Фотограф']) {
      expect(text).not.toContain(fake)
    }
    expect(text).toContain('бассейн')
    expect(text).toContain('покер')
    expect(screen.getByText('Записаться и оплатить')).toBeInTheDocument()
    expect(text).toContain('contact.bookingo@mail.ru')
  })
})
