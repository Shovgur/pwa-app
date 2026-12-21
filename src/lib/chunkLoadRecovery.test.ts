import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CHUNK_RELOAD_KEY,
  hasAttemptedChunkReload,
  installChunkLoadRecovery,
  isChunkLoadError,
  markChunkLoadSuccess,
  recoverFromChunkLoadError,
  resolveDashboardModule,
  resetChunkLoadRecoveryForTests,
  resetChunkReloadInFlightForTests,
  setChunkReloadForTests,
  tryReloadOnce,
} from './chunkLoadRecovery'

describe('chunkLoadRecovery', () => {
  beforeEach(() => {
    resetChunkLoadRecoveryForTests()
    sessionStorage.clear()
  })

  afterEach(() => {
    resetChunkLoadRecoveryForTests()
    sessionStorage.clear()
  })

  it('распознаёт типичные ошибки загрузки чанка', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/DashboardPage-old.js'))).toBe(true)
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true)
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(Object.assign(new Error('Loading chunk 12 failed'), { name: 'ChunkLoadError' }))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of undefined'))).toBe(false)
  })

  it('перезагружает один раз и дальше возвращает exhausted', () => {
    const reload = vi.fn()
    const error = new TypeError('Failed to fetch dynamically imported module')

    expect(recoverFromChunkLoadError(error, reload)).toBe('reloading')
    expect(reload).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe('1')

    resetChunkReloadInFlightForTests()
    expect(recoverFromChunkLoadError(error, reload)).toBe('exhausted')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('не перезагружает страницу из-за обычной ошибки', () => {
    const reload = vi.fn()
    expect(recoverFromChunkLoadError(new Error('render failed'), reload)).toBe('ignored')
    expect(reload).not.toHaveBeenCalled()
    expect(hasAttemptedChunkReload()).toBe(false)
  })

  it('после успешной загрузки снова разрешает одну перезагрузку', () => {
    const reload = vi.fn()
    tryReloadOnce(reload)
    resetChunkReloadInFlightForTests()
    markChunkLoadSuccess()
    expect(hasAttemptedChunkReload()).toBe(false)
    expect(tryReloadOnce(reload)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('не снимает флаг перезагрузки, пока reload ещё не завершился', () => {
    const reload = vi.fn()
    tryReloadOnce(reload)
    markChunkLoadSuccess()
    expect(hasAttemptedChunkReload()).toBe(true)
  })

  it('считает пустой модуль ошибкой загрузки чанка', () => {
    expect(() => resolveDashboardModule(undefined)).toThrow(/Failed to fetch dynamically imported module/)
    expect(resolveDashboardModule({ DashboardPage: 'ok' })).toEqual({ default: 'ok' })
  })

  it('слушает vite:preloadError и глушит повторный throw Vite', () => {
    const reload = vi.fn()
    setChunkReloadForTests(reload)
    installChunkLoadRecovery()

    const event = new Event('vite:preloadError', { cancelable: true })
    window.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
