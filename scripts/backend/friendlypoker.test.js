import { describe, expect, it, vi } from 'vitest'

vi.mock('./basseiny.js', async () => {
  const actual = await vi.importActual('./basseiny.js')
  return {
    ...actual,
    geocodeAddress: vi.fn(async () => {
      throw new Error('geocode should not run when partner_venues has a point')
    }),
  }
})
import {
  CACHE_MS,
  clearPokerCache,
  evaluateTournament,
  loadClubs,
  loadTournaments,
  pokerMetaForClient,
  STALE_MS,
  clubPoint,
  mapClub,
  mapSearchQuery,
  mapTournament,
  pokerPayEnabled,
  preparePokerBooking,
  PokerError,
} from './friendlypoker.js'

const open = {
  id: '80a9c3bf-6001-4957-a68f-d143990baa84',
  club_id: 'd18ea672-bb7e-44f8-8813-b777ab8183db',
  name: 'Classic Knockout',
  start_time: '2026-12-07T14:10:00+03:00',
  registration_end: '2026-12-07T16:10:00+03:00',
  status: 'registration_open',
  entry_fee: '500.00',
  reentry_fee: '1000.00',
  addon_fee: '0.00',
  starting_stack: 30000,
  description: '<p>Идеальный формат для тех, кто любит динамику.</p>',
  max_participants: 2,
  registered: 100,
}

const now = new Date('2026-12-07T12:00:00+03:00')
const plenty = { ...open, id: '80a9c3bf-6001-4957-a68f-d143990baa85', max_participants: 45, registered: 11 }

describe('friendly poker catalog', () => {
  it('limits seats by their registered, not our bookings', () => {
    expect(CACHE_MS).toBe(60_000)
    const club = mapClub({
      id: 'd18ea672-bb7e-44f8-8813-b777ab8183db',
      name: 'Friendly Green Edition',
      city: 'Москва',
      address: 'ул. Серпуховский Вал, 3',
      logo_url: 'https://example.test/logo.png',
    })
    expect(club.name).toBe('Friendly Green Edition')
    const packed = mapTournament(open)
    expect(packed.entryFee).toBe(500)
    expect(packed.reentryFee).toBe(1000)
    expect(packed.startingStack).toBe(30000)
    expect(packed.description).toBe('Идеальный формат для тех, кто любит динамику.')
    expect(packed.registeredOnSite).toBe(100)
    const full = evaluateTournament(packed, now)
    expect(full.bookable).toBe(false)
    expect(full.reason).toBe('Мест нет')
    expect(full.seatsLeft).toBe(0)
    expect(full.occupied).toBe(100)

    const openSeats = evaluateTournament(mapTournament(plenty), now)
    expect(openSeats.bookable).toBe(true)
    expect(openSeats.occupied).toBe(11)
    expect(openSeats.seatsLeft).toBe(34)
  })

  it('rejects closed, ended and full from their registered count', () => {
    const tournament = mapTournament(plenty)
    expect(evaluateTournament({ ...tournament, status: 'registration_closed' }, now).reason).toBe('Запись закрыта')
    expect(evaluateTournament(tournament, new Date('2026-12-07T16:10:00+03:00')).reason).toBe('Запись закончилась')
    expect(evaluateTournament(mapTournament(open), now).reason).toBe('Мест нет')
    expect(evaluateTournament({ ...tournament, entryFee: 0 }, now).freeroll).toBe(true)
  })

  it('берёт координаты клуба из partner_venues и не геокодит повторно', async () => {
    const pool = {
      query: async (sql, params) => {
        expect(String(sql)).toMatch(/partner_venues/)
        expect(params).toEqual(['club-1'])
        return { rows: [{ lat: '55.70', lng: '37.60' }] }
      },
    }
    await expect(clubPoint(pool, {
      id: 'club-1',
      address: 'ул. Серпуховский Вал, 3',
      city: 'Москва',
    })).resolves.toEqual({ lat: 55.7, lon: 37.6 })
  })

  it('builds a house-level map query without the metro note', () => {
    expect(mapSearchQuery('ул. Серпуховский Вал, 3 (м. Тульская)', 'Москва')).toBe(
      'ул. Серпуховский Вал, 3, Москва',
    )
    expect(mapSearchQuery('ул. Ульяновская, д.8', 'Самара')).toBe('ул. Ульяновская, д.8, Самара')
  })

  it('loads only GET payloads', async () => {
    clearPokerCache()
    const calls = []
    const fetchImpl = async (url, opts) => {
      calls.push({ url, method: opts.method })
      if (String(url).endsWith('/clubs')) {
        return { ok: true, json: async () => ({ clubs: [{ id: 'club-1', name: 'Club', city: 'Москва', address: 'ул. 1' }] }) }
      }
      return { ok: true, json: async () => ({ tournaments: [] }) }
    }
    const clubs = await loadClubs(fetchImpl)
    expect(clubs).toHaveLength(1)
    expect(calls.every((call) => call.method === 'GET')).toBe(true)
    expect(calls[0].url).toContain('/clubs')
    clearPokerCache()
    await expect(loadTournaments(async () => ({ ok: false, status: 500, json: async () => ({}) }))).rejects.toMatchObject({
      status: 502,
    })
  })

  it('prepare refuses a tournament that is full on the club site', async () => {
    clearPokerCache()
    process.env.FRIENDLYPOKER_API_BASE = 'https://example.test/v1'
    const fetchImpl = async (url) => {
      if (String(url).endsWith('/clubs')) {
        return {
          ok: true,
          json: async () => ({
            clubs: [{ id: open.club_id, name: 'Friendly Green Edition', city: 'Москва', address: 'ул. 1' }],
          }),
        }
      }
      return { ok: true, json: async () => ({ tournaments: [open, plenty] }) }
    }
    const pool = {
      query: async (sql) => {
        if (String(sql).includes('COUNT')) throw new Error('occupiedCount must not limit storefront seats')
        if (String(sql).includes('partner_venues')) return { rows: [{ id: 9, partner_id: 4 }] }
        return { rows: [] }
      },
    }
    await expect(preparePokerBooking(
      pool,
      { venueRef: `poker:${open.id}` },
      { phone: '+79990001122' },
      { fetchImpl, now },
    )).rejects.toMatchObject({ status: 409, message: 'Мест нет' })
    clearPokerCache()
    const draft = await preparePokerBooking(
      pool,
      { venueRef: `poker:${plenty.id}` },
      { phone: '+79990001122' },
      { fetchImpl, now },
    )
    expect(draft.venueKind).toBe('poker')
    expect(draft.partnerVenueId).toBe(9)
    expect(draft.meta.tournamentName).toBe('Classic Knockout')
    expect(draft.price).toBe(500)
    expect(draft.paymentMethod).toBe('online')
    expect(draft.partnerStatus).toBe('pending')
    expect(draft.meta.recordStatus).toBe('manual')
    expect(draft.meta.clubSynced).toBe(false)
    expect(pokerMetaForClient({ partner_meta: draft.meta })).toMatchObject({
      recordStatus: 'manual',
      clubSynced: false,
      tournamentName: 'Classic Knockout',
    })
    clearPokerCache()
  })

  it('serves the last club catalog when the partner API cannot confirm', async () => {
    clearPokerCache()
    const fetchImpl = async (url) => {
      if (String(url).endsWith('/clubs')) {
        return { ok: true, json: async () => ({ clubs: [{ id: 'club-1', name: 'Club', city: 'Москва', address: 'ул. 1' }] }) }
      }
      return { ok: true, json: async () => ({ tournaments: [plenty] }) }
    }
    await loadTournaments(fetchImpl)
    const realNow = Date.now
    Date.now = () => realNow() + CACHE_MS + 1
    let stale
    try {
      stale = await loadTournaments(async () => ({ ok: false, status: 503, json: async () => ({}) }))
    } finally {
      Date.now = realNow
    }
    expect(stale).toHaveLength(1)
    expect(stale[0].id).toBe(plenty.id)
    expect(STALE_MS).toBe(6 * 60 * 60 * 1000)
    clearPokerCache()
  })

  it('without POKER_PAY_ENABLED keeps a local заявка and never POSTs to the club', async () => {
    const prev = process.env.POKER_PAY_ENABLED
    process.env.POKER_PAY_ENABLED = 'false'
    try {
      expect(pokerPayEnabled()).toBe(false)
      const paid = evaluateTournament(mapTournament(plenty), now)
      expect(paid.freeroll).toBe(false)
      expect(paid.payRequired).toBe(false)
      expect(paid.bookable).toBe(true)

      clearPokerCache()
      process.env.FRIENDLYPOKER_API_BASE = 'https://example.test/v1'
      const methods = []
      const fetchImpl = async (url, opts) => {
        methods.push(opts?.method || 'GET')
        if (String(url).endsWith('/clubs')) {
          return {
            ok: true,
            json: async () => ({
              clubs: [{ id: plenty.club_id, name: 'Friendly Green Edition', city: 'Москва', address: 'ул. 1' }],
            }),
          }
        }
        return { ok: true, json: async () => ({ tournaments: [plenty] }) }
      }
      const pool = {
        query: async (sql) => {
          if (String(sql).includes('partner_venues')) return { rows: [{ id: 17, partner_id: 2 }] }
          return { rows: [] }
        },
      }
      const draft = await preparePokerBooking(
        pool,
        { venueRef: `poker:${plenty.id}` },
        { phone: '+79990001122' },
        { fetchImpl, now },
      )
      expect(draft.paymentMethod).toBe('cash')
      expect(draft.partnerStatus).toBe('pending')
      expect(draft.price).toBe(500)
      expect(draft.partnerVenueId).toBe(17)
      expect(draft.meta.recordStatus).toBe('test_skipped')
      expect(methods.every((method) => method === 'GET')).toBe(true)
    } finally {
      clearPokerCache()
      if (prev === undefined) delete process.env.POKER_PAY_ENABLED
      else process.env.POKER_PAY_ENABLED = prev
    }
  })
})
