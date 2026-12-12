import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { VenueGridLoader, VenueScheduleLoader } from './VenueLoaders'

afterEach(cleanup)

describe('VenueGridLoader', () => {
  it('рисует 6 скелетов карточек и подпись, не полноэкранный лоадер', () => {
    const { container } = render(<VenueGridLoader />)
    expect(screen.getByRole('status', { name: /Ищем площадки/ })).toBeInTheDocument()
    expect(container.querySelectorAll('.venue-card-skeleton')).toHaveLength(6)
    expect(container.querySelector('.site-grid-catalog')).toBeTruthy()
    expect(container.querySelector('.page-loader')).toBeNull()
    expect(screen.queryByText('Загружаем лучшие площадки для вас...')).toBeNull()
  })
})

describe('VenueScheduleLoader', () => {
  it('бассейн: подпись про сеансы, чипы дат и сетка слотов', () => {
    const { container } = render(<VenueScheduleLoader variant="pool" />)
    expect(screen.getByRole('status', { name: /Собираем сеансы/ })).toBeInTheDocument()
    expect(screen.queryByText('Загружаем расписание…')).toBeNull()
    expect(container.querySelectorAll('.venue-schedule-chip')).toHaveLength(5)
    expect(container.querySelectorAll('.venue-schedule-session')).toHaveLength(6)
  })

  it('покер: подпись про турниры', () => {
    const { container } = render(<VenueScheduleLoader variant="poker" />)
    expect(screen.getByRole('status', { name: /Собираем турниры/ })).toBeInTheDocument()
    expect(screen.queryByText('Загружаем турниры…')).toBeNull()
    expect(container.querySelectorAll('.venue-schedule-poker-card')).toHaveLength(3)
  })

  it('аренда стола: свободное время', () => {
    render(<VenueScheduleLoader variant="table" />)
    expect(screen.getByRole('status', { name: /Смотрим свободное время/ })).toBeInTheDocument()
  })
})
