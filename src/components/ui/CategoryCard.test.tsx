import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { CategoryCard } from './CategoryCard'

describe('CategoryCard', () => {
  it('coming soon не ведёт в каталог и показывает Скоро', () => {
    render(
      <MemoryRouter>
        <CategoryCard id="loft" emoji="🏢" label="Лофты" color="#F97316" desc="Появятся позже" comingSoon />
      </MemoryRouter>,
    )
    expect(screen.getByText('Скоро')).toBeInTheDocument()
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.querySelector('a[href*="/catalog"]')).toBeNull()
    expect(document.querySelector('[aria-disabled="true"]')).not.toBeNull()
  })

  it('живая категория бассейнов ведёт в каталог бассейнов', () => {
    render(
      <MemoryRouter>
        <CategoryCard id="pool" emoji="🏊" label="Бассейны" color="#3B82F6" desc="Сеансы" to="/catalog/?type=pool" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link')).toHaveAttribute('href', '/catalog/?type=pool')
  })
})
