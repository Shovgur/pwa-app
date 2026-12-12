import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { BookingSummaryPanel } from './BookingSummaryPanel'

describe('BookingSummaryPanel', () => {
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
})
