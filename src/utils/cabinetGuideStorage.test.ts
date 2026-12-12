import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  cabinetGuideKey,
  createCabinetProgress,
  readCabinetProgress,
  shouldAutostartCabinet,
  writeCabinetProgress,
} from './cabinetGuideStorage'

describe('cabinetGuideStorage', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('пишет прогресс без expiresAt', () => {
    writeCabinetProgress(7, createCabinetProgress('in_progress', 3))
    const p = readCabinetProgress(7)
    expect(p?.step).toBe(3)
    expect(p?.expiresAt).toBeUndefined()
    expect(localStorage.getItem(cabinetGuideKey(7))).toBeTruthy()
  })

  it('shouldAutostartCabinet только без записи', () => {
    expect(shouldAutostartCabinet(1)).toBe(true)
    writeCabinetProgress(1, createCabinetProgress('completed', 6))
    expect(shouldAutostartCabinet(1)).toBe(false)
  })
})
