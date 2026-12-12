import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { VenueCard } from './VenueCard'

describe('VenueCard rating', () => {
  it('не показывает звезду без рейтинга', () => {
    const { container } = render(
      <MemoryRouter>
        <VenueCard
          to="/venue/1"
          badge="Спорт"
          title="Корт"
          location="Москва"
          price="1 000 ₽/час"
          rating={null}
          reviews={0}
          gradient="linear-gradient(#000,#111)"
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('.venue-card-rating')).toBeNull()
    expect(screen.queryByText(/4,/)).toBeNull()
  })

  it('не показывает плашку рейтинга если отзывов ещё нет', () => {
    const { container } = render(
      <MemoryRouter>
        <VenueCard
          to="/venue/2"
          badge="Спорт"
          title="Новая"
          location="Москва"
          price="1 000 ₽/час"
          rating={4.9}
          reviews={0}
          gradient="linear-gradient(#000,#111)"
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('.venue-card-rating')).toBeNull()
  })

  it('показывает звезду для mock/реальных отзывов', () => {
    render(
      <MemoryRouter>
        <VenueCard
          to="/sport/1"
          badge="Теннис"
          title='Корт "Спарта"'
          location="Москва"
          price="1 500 ₽/час"
          rating={4.9}
          reviews={128}
          gradient="linear-gradient(#000,#111)"
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('4,9')).toBeInTheDocument()
  })

  it('coming soon не ведёт на /loft и не обещает бронь', () => {
    const { container } = render(
      <MemoryRouter>
        <VenueCard
          to="/loft/sunset"
          badge="Лофт"
          title="Лофт"
          location="Скоро на BookinGo"
          price=""
          rating={null}
          reviews={0}
          gradient="linear-gradient(#111,#222)"
          comingSoon
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('.venue-card-location')?.textContent).toBe('Скоро на BookinGo')
    expect(container.querySelector('a')).toBeNull()
    expect(container.textContent).not.toMatch(/забронировать/i)
  })

  it('coming soon показывает тизер, если он передан', () => {
    const { container } = render(
      <MemoryRouter>
        <VenueCard
          to="/catalog"
          badge="Картинг"
          title="Картинг"
          location="Скоро на BookinGo"
          description="Онлайн-запись на заезды. Запуск уже скоро."
          price=""
          rating={null}
          reviews={0}
          gradient="linear-gradient(#111,#222)"
          comingSoon
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('.venue-card-desc')?.textContent).toBe('Онлайн-запись на заезды. Запуск уже скоро.')
  })

  it('для покера пишет Запись без «от» и без «Смотрим цену»', () => {
    render(
      <MemoryRouter>
        <VenueCard
          to="/poker/club-1"
          badge="Покер"
          title="Friendly Green Edition"
          location="Москва"
          price="Запись"
          pricePrefix=""
          rating={null}
          reviews={0}
          gradient="linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)"
        />
      </MemoryRouter>,
    )
    const footer = screen.getByText('Запись').closest('.venue-card-footer')
    expect(footer?.querySelector('.venue-card-price')?.textContent).toBe('Запись')
    expect(footer?.querySelector('.venue-card-price-label')?.textContent).toBe('\u00A0')
    expect(screen.queryByText('Смотрим цену…')).toBeNull()
  })

  it('карточка тянется на высоту ряда и держит место под цену', () => {
    const { container } = render(
      <MemoryRouter>
        <VenueCard
          to="/poker/club-1"
          badge="Покер"
          title="Friendly Green Edition"
          location="Москва"
          price="Запись"
          pricePrefix=""
          rating={null}
          reviews={0}
          gradient="linear-gradient(160deg, #2E5FFF 0%, #1636C8 100%)"
          variant="featured"
          description="Запись и оплата на BookinGo."
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('.venue-card-wrap')).not.toBeNull()
    expect(container.querySelector('.venue-card-link')).not.toBeNull()
    expect(container.querySelector('.venue-card-price-block')).not.toBeNull()
    expect(container.querySelector('.venue-card-desc')?.textContent).toBe('Запись и оплата на BookinGo.')
  })
})
