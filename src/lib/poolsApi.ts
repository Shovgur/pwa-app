export interface PoolComplex {
  code: string
  name: string
  address: string
  city: string
  durationMinutes: number
  medCert: boolean
  image: string | null
  lat: number | null
  lon: number | null
  bookable: boolean
  priceFrom?: number | null
}

export interface PoolSession {
  start: string
  finish: string
  places: number
  price: number
  priceKid: number
  sex: string
  sexLabel: string
}

export interface PoolDetail {
  pool: PoolComplex
  sessions: PoolSession[]
  dateFrom: string
  dateTo: string
}

let memory: PoolComplex[] = []

export function peekPool(code: string) {
  return memory.find((pool) => pool.code === code) ?? null
}

async function readJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = (data as { error?: string }).error || `Ошибка ${res.status}`
    throw new Error(message)
  }
  return data as T
}

function isHiddenTestPool(pool: PoolComplex) {
  const key = pool.name.trim().toLowerCase().replace(/ё/g, 'е').replace(/^бассейн\s+/, '')
  return key === 'тест'
}

export async function fetchPools() {
  const data = await readJson<{ pools: PoolComplex[] }>(await fetch('/api/pools'))
  memory = (data.pools ?? []).filter((pool) => !isHiddenTestPool(pool))
  return memory
}

/** Цены появляются после фоновой загрузки расписаний. Обновляет список, пока они не заполнены. */
export function watchPoolPrices(onUpdate: (rows: PoolComplex[]) => void) {
  let stopped = false
  let attempts = 0
  let timer = 0
  const tick = () => {
    if (stopped || attempts >= 18) return
    attempts += 1
    fetchPools()
      .then((rows) => {
        if (stopped) return
        onUpdate(rows)
        if (rows.some((row) => row.priceFrom == null)) {
          timer = window.setTimeout(tick, 8000)
        }
      })
      .catch(() => {
        if (!stopped) timer = window.setTimeout(tick, 8000)
      })
  }
  timer = window.setTimeout(tick, 8000)
  return () => {
    stopped = true
    window.clearTimeout(timer)
  }
}

const detailInflight = new Map<string, Promise<PoolDetail>>()

export function prefetchPool(code: string) {
  if (!code) return
  void fetchPoolDetail(code).catch(() => {})
}

export async function fetchPoolDetail(code: string, range?: { dateFrom?: string; dateTo?: string }) {
  const q = new URLSearchParams()
  if (range?.dateFrom) q.set('dateFrom', range.dateFrom)
  if (range?.dateTo) q.set('dateTo', range.dateTo)
  const suffix = q.toString() ? `?${q.toString()}` : ''
  const key = `${code}${suffix}`
  const existing = detailInflight.get(key)
  if (existing) return existing
  const pending = fetch(`/api/pools/${encodeURIComponent(code)}${suffix}`)
    .then((res) => readJson<PoolDetail>(res))
    .finally(() => {
      if (detailInflight.get(key) === pending) detailInflight.delete(key)
    })
  detailInflight.set(key, pending)
  return pending
}

export function sessionDay(start: string) {
  return start.slice(0, 10)
}

export function sessionClock(start: string) {
  return start.slice(11, 16)
}

export function quotePool(session: PoolSession, adults: number, kids: number) {
  return session.price * adults + session.priceKid * kids
}
