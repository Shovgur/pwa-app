import { useEffect, useMemo, useState } from 'react'
import { usePublicVenues } from '../contexts/PublicVenuesContext'
import {
  buildCabinetItems,
  cabinetChips,
  type CabinetItem,
} from '../lib/cabinetCatalog'
import { fetchPokerClubs, type PokerClub } from '../lib/pokerApi'
import { fetchPools, watchPoolPrices, type PoolComplex } from '../lib/poolsApi'

export function useCabinetCatalog() {
  const { courts } = usePublicVenues()
  const [pools, setPools] = useState<PoolComplex[] | null>(null)
  const [clubs, setClubs] = useState<PokerClub[] | null>(null)

  useEffect(() => {
    let alive = true
    fetchPools()
      .then((rows) => {
        if (alive) setPools(rows)
      })
      .catch(() => {
        if (alive) setPools([])
      })
    const stopPrices = watchPoolPrices((rows) => {
      if (alive) setPools(rows)
    })
    return () => {
      alive = false
      stopPrices()
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetchPokerClubs()
      .then((rows) => {
        if (alive) setClubs(rows)
      })
      .catch(() => {
        if (alive) setClubs([])
      })
    return () => {
      alive = false
    }
  }, [])

  const items = useMemo<CabinetItem[]>(
    () => buildCabinetItems({
      pools: pools ?? [],
      clubs: clubs ?? [],
      partnerCourts: courts,
    }),
    [pools, clubs, courts],
  )

  return {
    items,
    chips: cabinetChips(items),
    loading: pools === null || clubs === null,
  }
}
