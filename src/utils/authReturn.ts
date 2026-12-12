const STORAGE_KEY = 'bookingo:auth_return'
const MAX_LEN = 512

const BLOCKED_PREFIXES = [
  '/login',
  '/register',
  '/forgot-password',
  '/partner',
] as const

/** Только внутренние безопасные пути для возврата после auth. */
export function getSafeReturnPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const path = raw.trim()
  if (!path || path.length > MAX_LEN) return null
  if (!path.startsWith('/')) return null
  if (path.startsWith('//') || path.startsWith('/\\')) return null
  if (path.includes('://')) return null
  const pathname = path.split(/[?#]/)[0] ?? path
  const lower = pathname.toLowerCase()
  for (const blocked of BLOCKED_PREFIXES) {
    if (lower === blocked || lower.startsWith(`${blocked}/`)) return null
  }
  return path
}

export function rememberReturnPath(path: string): void {
  const safe = getSafeReturnPath(path)
  if (!safe) return
  try {
    sessionStorage.setItem(STORAGE_KEY, safe)
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearReturnPath(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

/** state.from имеет приоритет, иначе sessionStorage. */
export function readReturnPath(state: unknown): string | null {
  const fromState =
    state && typeof state === 'object' && 'from' in state
      ? getSafeReturnPath((state as { from?: unknown }).from)
      : null
  if (fromState) return fromState
  try {
    return getSafeReturnPath(sessionStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}
