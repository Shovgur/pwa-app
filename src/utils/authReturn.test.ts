import { afterEach, describe, expect, it } from 'vitest'
import {
  clearReturnPath,
  getSafeReturnPath,
  readReturnPath,
  rememberReturnPath,
} from './authReturn'

describe('getSafeReturnPath', () => {
  it('принимает обычные внутренние пути', () => {
    expect(getSafeReturnPath('/venue/12')).toBe('/venue/12')
    expect(getSafeReturnPath('/sport/1?x=1')).toBe('/sport/1?x=1')
    expect(getSafeReturnPath('/')).toBe('/')
  })

  it('отклоняет опасные и auth/partner пути', () => {
    expect(getSafeReturnPath('//evil.com')).toBeNull()
    expect(getSafeReturnPath('/\\evil')).toBeNull()
    expect(getSafeReturnPath('https://x')).toBeNull()
    expect(getSafeReturnPath('/login')).toBeNull()
    expect(getSafeReturnPath('/register')).toBeNull()
    expect(getSafeReturnPath('/forgot-password')).toBeNull()
    expect(getSafeReturnPath('/partner/dashboard')).toBeNull()
    expect(getSafeReturnPath('/partner')).toBeNull()
    expect(getSafeReturnPath('venue/1')).toBeNull()
    expect(getSafeReturnPath('')).toBeNull()
    expect(getSafeReturnPath(null)).toBeNull()
  })

  it('режет слишком длинные пути', () => {
    expect(getSafeReturnPath(`/${'a'.repeat(600)}`)).toBeNull()
  })
})

describe('remember/read/clearReturnPath', () => {
  afterEach(() => {
    clearReturnPath()
  })

  it('хранит путь в sessionStorage и отдаёт из state в приоритете', () => {
    rememberReturnPath('/venue/7')
    expect(readReturnPath(null)).toBe('/venue/7')
    expect(readReturnPath({ from: '/sport/2' })).toBe('/sport/2')
    clearReturnPath()
    expect(readReturnPath(null)).toBeNull()
  })

  it('не сохраняет blocked пути', () => {
    rememberReturnPath('/login')
    expect(readReturnPath(null)).toBeNull()
  })
})
