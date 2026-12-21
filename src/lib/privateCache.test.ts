import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearPrivateApiCaches, isPrivateCachedRequest } from './privateCache'

describe('isPrivateCachedRequest', () => {
  it('считает /api и Authorization приватными', () => {
    expect(isPrivateCachedRequest(new Request('https://bookingo.ru/api/bookings'))).toBe(true)
    expect(isPrivateCachedRequest(new Request('https://bookingo.ru/api/user/profile'))).toBe(true)
    expect(isPrivateCachedRequest(new Request('https://bookingo.ru/assets/app.js'))).toBe(false)
    expect(
      isPrivateCachedRequest(
        new Request('https://bookingo.ru/partner-data', {
          headers: { Authorization: 'Bearer tok' },
        }),
      ),
    ).toBe(true)
  })
})

describe('clearPrivateApiCaches', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('удаляет только API-записи и оставляет статику', async () => {
    const store = new Map<string, Response>([
      ['https://bookingo.ru/api/bookings', new Response('[{"id":1}]')],
      ['https://bookingo.ru/api/user/profile', new Response('{"email":"a@b.c"}')],
      ['https://bookingo.ru/assets/app.js', new Response('console.log(1)')],
      ['https://bookingo.ru/', new Response('<html></html>')],
    ])

    const cache = {
      keys: async () => [...store.keys()].map((url) => new Request(url)),
      delete: async (request: Request) => store.delete(request.url),
    }

    vi.stubGlobal('caches', {
      keys: async () => ['bookingo-v5'],
      open: async () => cache,
    })

    await clearPrivateApiCaches()

    expect([...store.keys()].sort()).toEqual([
      'https://bookingo.ru/',
      'https://bookingo.ru/assets/app.js',
    ])
  })
})
