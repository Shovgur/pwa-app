import { describe, expect, it } from 'vitest'
import { placesLabel, ruPlural } from './ruPlural'

describe('ruPlural', () => {
  it('склоняет «место»', () => {
    expect(placesLabel(1)).toBe('1 место')
    expect(placesLabel(4)).toBe('4 места')
    expect(placesLabel(5)).toBe('5 мест')
    expect(placesLabel(11)).toBe('11 мест')
    expect(placesLabel(21)).toBe('21 место')
    expect(placesLabel(0)).toBe('0 мест')
  })

  it('склоняет «партнёр»', () => {
    expect(ruPlural(2, 'партнёр', 'партнёра', 'партнёров')).toBe('партнёра')
  })
})
