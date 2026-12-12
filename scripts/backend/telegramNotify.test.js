import { describe, expect, it } from 'vitest'
import { extractStartCode } from './telegramStartCode.js'

describe('extractStartCode', () => {
  it('берёт код после /start', () => {
    expect(extractStartCode('/start E30D406C')).toBe('E30D406C')
  })

  it('берёт код в группе с упоминанием бота', () => {
    expect(extractStartCode('/start@bookingo_alertsbot E30D406C')).toBe('E30D406C')
  })

  it('без кода — пусто', () => {
    expect(extractStartCode('/start@bookingo_alertsbot')).toBe('')
    expect(extractStartCode('/start')).toBe('')
  })
})
