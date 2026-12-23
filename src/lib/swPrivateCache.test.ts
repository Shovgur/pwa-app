import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

type Listener = (event: {
  request?: Request
  data?: unknown
  respondWith?: (value: Promise<Response> | Response) => void
  waitUntil?: (value: Promise<unknown>) => void
}) => void

async function flushWaitUntil(pending: Promise<unknown>[]) {
  await Promise.all(pending)
}

function createMemoryCaches() {
  const buckets = new Map<string, Map<string, Response>>()

  const open = async (name: string) => {
    if (!buckets.has(name)) buckets.set(name, new Map())
    const store = buckets.get(name)!
    return {
      addAll: async (urls: string[]) => {
        for (const url of urls) store.set(url, new Response('shell'))
      },
      put: async (request: Request, response: Response) => {
        store.set(request.url, response)
      },
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      delete: async (request: Request) => store.delete(request.url),
      match: async (request: Request) => store.get(request.url),
    }
  }

  return {
    buckets,
    api: {
      open,
      keys: async () => [...buckets.keys()],
      delete: async (name: string) => buckets.delete(name),
      match: async (request: Request) => {
        for (const store of buckets.values()) {
          const hit = store.get(request.url)
          if (hit) return hit
        }
        return undefined
      },
    },
  }
}

function loadServiceWorker(fetchImpl: typeof fetch) {
  const listeners = new Map<string, Listener>()
  const memory = createMemoryCaches()
  const source = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8')
  const context = {
    self: {
      addEventListener: (type: string, listener: Listener) => {
        listeners.set(type, listener)
      },
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn() },
    },
    caches: memory.api,
    fetch: fetchImpl,
    URL,
    Request,
    Response,
    Promise,
  }
  vm.runInNewContext(source, context)
  return { listeners, memory }
}

async function dispatchFetch(
  listeners: Map<string, Listener>,
  request: Request,
): Promise<{ intercepted: boolean; response?: Response }> {
  const listener = listeners.get('fetch')
  if (!listener) throw new Error('fetch listener missing')

  let intercepted = false
  let pending: Promise<Response> | Response | undefined
  const waits: Promise<unknown>[] = []
  listener({
    request,
    respondWith: (value) => {
      intercepted = true
      pending = value
    },
    waitUntil: (value) => {
      waits.push(value)
    },
  })

  if (!intercepted) return { intercepted: false }
  const response = await pending
  await flushWaitUntil(waits)
  return { intercepted: true, response }
}

describe('public/sw.js private cache policy', () => {
  it('не перехватывает и не кэширует GET /api', async () => {
    const fetchImpl = vi.fn(async () => new Response('[{"id":1}]', { status: 200 }))
    const { listeners, memory } = loadServiceWorker(fetchImpl as unknown as typeof fetch)

    const result = await dispatchFetch(
      listeners,
      new Request('https://bookingo.ru/api/bookings', {
        headers: { Authorization: 'Bearer secret' },
      }),
    )

    expect(result.intercepted).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(memory.buckets.size).toBe(0)
  })

  it('кэширует статику и отдаёт её офлайн', async () => {
    const fetchImpl = vi.fn(async () => new Response('console.log(1)', { status: 200 }))
    const { listeners, memory } = loadServiceWorker(fetchImpl as unknown as typeof fetch)
    const request = new Request('https://bookingo.ru/assets/app.js')

    const online = await dispatchFetch(listeners, request)
    expect(online.intercepted).toBe(true)
    expect(await online.response?.text()).toBe('console.log(1)')
    expect(memory.buckets.get('bookingo-v6')?.has(request.url)).toBe(true)

    fetchImpl.mockRejectedValueOnce(new Error('offline'))
    const offline = await dispatchFetch(listeners, request)
    expect(await offline.response?.text()).toBe('console.log(1)')
  })

  it('не кладёт в кэш ответ с Cache-Control: private', async () => {
    const fetchImpl = vi.fn(async () => new Response('secret', {
      status: 200,
      headers: { 'Cache-Control': 'private, max-age=60' },
    }))
    const { listeners, memory } = loadServiceWorker(fetchImpl as unknown as typeof fetch)
    const request = new Request('https://bookingo.ru/account-export')

    const result = await dispatchFetch(listeners, request)
    expect(result.intercepted).toBe(true)
    expect(memory.buckets.get('bookingo-v6')?.has(request.url) ?? false).toBe(false)
  })

  it('на activate удаляет старый кэш с API и чистит API в текущем', async () => {
    const fetchImpl = vi.fn()
    const { listeners, memory } = loadServiceWorker(fetchImpl as unknown as typeof fetch)

    const oldCache = await memory.api.open('bookingo-v5')
    await oldCache.put(new Request('https://bookingo.ru/api/bookings'), new Response('old'))
    const current = await memory.api.open('bookingo-v6')
    await current.put(new Request('https://bookingo.ru/api/user/profile'), new Response('me'))
    await current.put(new Request('https://bookingo.ru/assets/app.js'), new Response('js'))

    const activate = listeners.get('activate')
    if (!activate) throw new Error('activate listener missing')
    let pending: Promise<unknown> | undefined
    activate({ waitUntil: (value) => { pending = value } })
    await pending

    expect(memory.buckets.has('bookingo-v5')).toBe(false)
    const kept = memory.buckets.get('bookingo-v6')
    expect(kept?.has('https://bookingo.ru/api/user/profile')).toBe(false)
    expect(kept?.has('https://bookingo.ru/assets/app.js')).toBe(true)
  })
})
