import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BookingSummaryPanel } from './BookingSummaryPanel'

describe('BookingSummaryPanel', () => {
  afterEach(cleanup)

  it('на мобильной полосе показывает название и оплату', () => {
    render(
      <BookingSummaryPanel
        venueName="Friendly - Самара"
        venueMeta="Самара"
        venueImage="linear-gradient(#2E5FFF,#1636C8)"
        metaChips={[]}
        lines={[]}
        emptyMessage="Турнир не выбран"
        total={0}
        buttonLabel="Оплатить"
        onConfirm={vi.fn()}
      />,
    )
    expect(screen.getAllByText('Friendly - Самара').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Оплатить' }).length).toBeGreaterThan(0)
    expect(document.querySelector('.booking-summary-dock')).not.toBeNull()
  })

  it('при payBlockedMessage выключает оплату и показывает причину', () => {
    render(
      <BookingSummaryPanel
        venueName="Клуб"
        venueMeta="Самара"
        venueImage="linear-gradient(#2E5FFF,#1636C8)"
        metaChips={[]}
        lines={[]}
        total={0}
        buttonLabel="Оплатить"
        payBlockedMessage="Стоимость не указана, оплата недоступна"
        onConfirm={vi.fn()}
      />,
    )
    for (const btn of screen.getAllByRole('button', { name: 'Оплатить' })) {
      expect(btn).toBeDisabled()
    }
    expect(screen.getAllByText('Стоимость не указана, оплата недоступна').length).toBeGreaterThan(0)
  })

  it('без payBlockedMessage кнопка активна', () => {
    render(
      <BookingSummaryPanel
        venueName="Клуб"
        venueMeta="Самара"
        venueImage="linear-gradient(#2E5FFF,#1636C8)"
        metaChips={[]}
        lines={[]}
        total={500}
        buttonLabel="Оплатить"
        onConfirm={vi.fn()}
      />,
    )
    for (const btn of screen.getAllByRole('button', { name: 'Оплатить' })) {
      expect(btn).toBeEnabled()
    }
  })
})
