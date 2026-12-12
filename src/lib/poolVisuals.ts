import { POOLS } from '../data/pools'
import type { PoolComplex } from './poolsApi'

function norm(value: string) {
  return value
    .toLowerCase()
    .replace(/[«»"'`]/g, '')
    .replace(/\b(бассейн|ск|фок)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function knownPool(name: string) {
  const key = norm(name)
  if (!key) return null
  return POOLS.find((pool) => {
    const title = norm(pool.name)
    return title.includes(key) || key.includes(title)
  }) ?? null
}

function hostedPhoto(remote: string | null | undefined) {
  if (!remote) return null
  try {
    const file = new URL(remote).pathname.split('/').pop()
    if (!file) return remote
    return `/pool-photos/${file.replace(/\.(gif|png|jpe?g)$/i, '.jpg')}`
  } catch {
    return remote
  }
}

export function poolImage(pool: Pick<PoolComplex, 'name' | 'image'>) {
  return pool.image || hostedPhoto(knownPool(pool.name)?.image) || null
}

export function poolPriceLabel(pool: Pick<PoolComplex, 'name' | 'priceFrom'>) {
  if (pool.priceFrom && pool.priceFrom > 0) return `${pool.priceFrom.toLocaleString('ru-RU')} ₽`
  return knownPool(pool.name)?.price || ''
}
