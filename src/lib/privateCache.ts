const API_PREFIX = '/api'

export function isPrivateCachedRequest(request: Request): boolean {
  try {
    const url = new URL(request.url, typeof window === 'undefined' ? 'https://bookingo.local' : window.location.origin)
    if (url.pathname === API_PREFIX || url.pathname.startsWith(`${API_PREFIX}/`)) return true
  } catch {
    // ignore malformed URLs
  }
  return request.headers.has('Authorization')
}

/** Удаляет из Cache Storage ответы /api и запросы с Authorization. Статику не трогает. */
export async function clearPrivateApiCaches(): Promise<void> {
  if (typeof caches === 'undefined') return

  try {
    const names = await caches.keys()
    await Promise.all(names.map(async (name) => {
      const cache = await caches.open(name)
      const requests = await cache.keys()
      await Promise.all(
        requests
          .filter((request) => isPrivateCachedRequest(request))
          .map((request) => cache.delete(request)),
      )
    }))
  } catch {
    // Cache Storage может быть недоступен (приватный режим, старый браузер)
  }

  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_PRIVATE_CACHES' })
  } catch {
    // SW не зарегистрирован
  }
}
