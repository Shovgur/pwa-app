export const CHUNK_RELOAD_KEY = 'bookingo:chunk_reload'

const CHUNK_LOAD_ERROR_RE =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Failed to load module script|Loading chunk [\w-]+ failed|ChunkLoadError/i

let reloadInFlight = false
let reloadPage = () => {
  window.location.reload()
}

function errorText(error: unknown): string {
  if (error instanceof Error) return `${error.name} ${error.message}`
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return String(error ?? '')
}

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false
  if (error instanceof Error && error.name === 'ChunkLoadError') return true
  return CHUNK_LOAD_ERROR_RE.test(errorText(error))
}

export function hasAttemptedChunkReload(): boolean {
  try {
    return sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1'
  } catch {
    // Без sessionStorage нельзя безопасно отличить первую попытку от цикла.
    return true
  }
}

export function isChunkReloadInFlight(): boolean {
  return reloadInFlight
}

export function markChunkLoadSuccess(): void {
  // Пока идёт reload после preloadError, успешный соседний импорт не должен
  // снимать флаг: иначе следующая загрузка снова перезагрузит страницу.
  if (reloadInFlight) return
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // ignore
  }
}

function missingDashboardChunkError(): TypeError {
  return new TypeError('Failed to fetch dynamically imported module')
}

export function resolveDashboardModule<T>(mod: { DashboardPage?: T } | null | undefined): { default: T } {
  if (!mod?.DashboardPage) {
    throw missingDashboardChunkError()
  }
  markChunkLoadSuccess()
  return { default: mod.DashboardPage }
}

export function tryReloadOnce(reload: () => void = reloadPage): boolean {
  if (reloadInFlight) return true
  if (hasAttemptedChunkReload()) return false
  try {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
  } catch {
    return false
  }
  reloadInFlight = true
  reload()
  return true
}

export function recoverFromChunkLoadError(
  error: unknown,
  reload?: () => void,
): 'reloading' | 'exhausted' | 'ignored' {
  if (!isChunkLoadError(error)) return 'ignored'
  return tryReloadOnce(reload) ? 'reloading' : 'exhausted'
}

export function installChunkLoadRecovery(target: Window = window): void {
  target.addEventListener('vite:preloadError', (event) => {
    event.preventDefault()
    tryReloadOnce()
  })
}

export function loadDashboardPage() {
  return import('../pages/DashboardPage')
    .then((mod) => resolveDashboardModule(mod))
    .catch((error: unknown) => {
      if (recoverFromChunkLoadError(error) === 'reloading') {
        return new Promise<never>(() => {})
      }
      throw error
    })
}

export function setChunkReloadForTests(reload: () => void): void {
  reloadPage = reload
}

export function resetChunkReloadInFlightForTests(): void {
  reloadInFlight = false
}

export function resetChunkLoadRecoveryForTests(): void {
  reloadInFlight = false
  reloadPage = () => {
    window.location.reload()
  }
  try {
    sessionStorage.removeItem(CHUNK_RELOAD_KEY)
  } catch {
    // ignore
  }
}
