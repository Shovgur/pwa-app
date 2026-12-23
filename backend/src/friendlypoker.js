/**
 * Friendly Poker: read-only partner catalog. Bookings stay in BookinGo.
 * Never POSTs to my.friendlypoker.ru.
 */

import { geocodeAddress, normalizePartnerPhone } from './basseiny.js'

export const DEFAULT_API_BASE = 'https://my.friendlypoker.ru/api/public/v1'
export const CACHE_MS = 60_000
export const STALE_MS = 6 * 60 * 60 * 1000
export const FAIL_BACKOFF_MS = 10_000
const TIMEOUT_MS = Number(process.env.FRIENDLYPOKER_TIMEOUT_MS) > 0
  ? Number(process.env.FRIENDLYPOKER_TIMEOUT_MS)
  : 8_000

export class PokerError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'PokerError'
    this.status = status
  }
}

const cache = new Map()
const inflight = new Map()
const failures = new Map()

export function clearPokerCache() {
  cache.clear()
  inflight.clear()
  failures.clear()
}

export function apiBase() {
  return String(process.env.FRIENDLYPOKER_API_BASE || DEFAULT_API_BASE).replace(/\/$/, '')
}

/** Paid poker goes through YooKassa unless explicitly disabled (stage test bookings). */
export function pokerPayEnabled() {
  return /^(1|true|yes)$/i.test(String(process.env.POKER_PAY_ENABLED ?? 'true'))
}

export function mapSearchQuery(address, city) {
  const cleaned = String(address || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  const cityName = String(city || '').trim()
  if (cityName && cleaned && !cleaned.toLowerCase().includes(cityName.toLowerCase())) {
    return `${cleaned}, ${cityName}`
  }
  return cleaned || cityName
}

function plainText(value) {
  return String(value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

export function mapClub(raw) {
  return {
    id: String(raw?.id || ''),
    name: String(raw?.name || ''),
    city: String(raw?.city || ''),
    address: String(raw?.address || ''),
    timezone: String(raw?.timezone || 'Europe/Moscow'),
    phone: raw?.phone ? String(raw.phone) : null,
    logoUrl: raw?.logo_url ? String(raw.logo_url) : null,
    description: raw?.working_hours_description ? String(raw.working_hours_description) : '',
  }
}

export function mapTournament(raw) {
  const fee = Number(raw?.entry_fee)
  const reentry = Number(raw?.reentry_fee)
  const stack = Number(raw?.starting_stack)
  return {
    id: String(raw?.id || ''),
    clubId: String(raw?.club_id || ''),
    name: String(raw?.name || ''),
    startTime: String(raw?.start_time || ''),
    registrationEnd: String(raw?.registration_end || ''),
    timezone: String(raw?.timezone || 'Europe/Moscow'),
    status: String(raw?.status || ''),
    entryFee: Number.isFinite(fee) ? fee : 0,
    reentryFee: Number.isFinite(reentry) ? reentry : 0,
    startingStack: Number.isFinite(stack) ? stack : 0,
    maxParticipants: Number(raw?.max_participants) || 0,
    registeredOnSite: Number(raw?.registered) || 0,
    description: plainText(raw?.description),
  }
}

export function clockParts(iso) {
  const match = String(iso || '').match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/)
  if (!match) return { date: '', time: '' }
  return { date: match[1], time: match[2] }
}

/** Limit is their `registered`, not our bookings. */
export function evaluateTournament(tournament, now = new Date()) {
  const taken = Number(tournament.registeredOnSite) || 0
  const max = Number(tournament.maxParticipants) || 0
  const end = Date.parse(tournament.registrationEnd)
  const freeroll = tournament.entryFee <= 0
  let reason = ''
  if (tournament.status !== 'registration_open') reason = 'Запись закрыта'
  else if (Number.isFinite(end) && now.getTime() >= end) reason = 'Запись закончилась'
  else if (max > 0 && taken >= max) reason = 'Мест нет'
  return {
    occupied: taken,
    seatsLeft: max > 0 ? Math.max(0, max - taken) : null,
    freeroll,
    payRequired: !freeroll && pokerPayEnabled(),
    bookable: reason === '',
    reason,
  }
}

export function occupiedSql() {
  return `SELECT COUNT(*)::int AS taken
     FROM bookings
     WHERE venue_ref = $1
       AND status <> 'cancelled'
       AND (
         payment_status = 'succeeded'
         OR (
           payment_method = 'online'
           AND payment_status = 'pending'
           AND payment_expires_at > NOW()
         )
         OR (
           payment_method <> 'online'
           AND COALESCE(partner_meta->>'partner', '') = 'friendlypoker'
         )
       )`
}

export async function occupiedCount(pool, tournamentId) {
  const result = await pool.query(occupiedSql(), [`poker:${tournamentId}`])
  return Number(result.rows[0]?.taken || 0)
}

const PARTNER_GAP_MS = 1200
let partnerTail = Promise.resolve()

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function enqueuePartner(work) {
  const job = partnerTail.then(work, work)
  partnerTail = job.then(() => sleep(PARTNER_GAP_MS), () => sleep(PARTNER_GAP_MS))
  return job
}

async function partnerGetOnce(path, fetchImpl) {
  const headers = { Accept: 'application/json' }
  const token = process.env.FRIENDLYPOKER_API_TOKEN
  if (token) headers.Authorization = `Bearer ${token}`
  let res
  try {
    res = await fetchImpl(`${apiBase()}${path}`, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (err) {
    console.error('friendlypoker fetch', err?.message || err)
    throw new PokerError(502, 'Сервис клубов временно недоступен')
  }
  if (res.status === 429) {
    const limited = new PokerError(502, 'Сервис клубов временно недоступен')
    limited.retry = true
    throw limited
  }
  if (!res.ok) {
    console.error('friendlypoker status', res.status, path)
    throw new PokerError(502, 'Сервис клубов временно недоступен')
  }
  try {
    return await res.json()
  } catch (err) {
    console.error('friendlypoker json', err?.message || err)
    throw new PokerError(502, 'Сервис клубов временно недоступен')
  }
}

async function partnerGet(path, fetchImpl) {
  const attempts = fetchImpl === fetch ? 4 : 1
  let last
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const run = () => partnerGetOnce(path, fetchImpl)
      return await (fetchImpl === fetch ? enqueuePartner(run) : run())
    } catch (err) {
      last = err
      if (!err?.retry || attempt === attempts - 1) throw err
    }
  }
  throw last
}

async function cached(key, loader) {
  const hit = cache.get(key)
  const now = Date.now()
  if (hit && now - hit.at < CACHE_MS) return hit.value

  const failure = failures.get(key)
  if (failure && now - failure.at < FAIL_BACKOFF_MS) {
    if (hit && now - hit.at < STALE_MS) return hit.value
    throw failure.error
  }

  if (!inflight.has(key)) {
    const run = (async () => {
      try {
        const value = await loader()
        cache.set(key, { at: Date.now(), value })
        failures.delete(key)
        return value
      } catch (error) {
        failures.set(key, { at: Date.now(), error })
        throw error
      } finally {
        inflight.delete(key)
      }
    })()
    run.catch(() => {})
    inflight.set(key, run)
  }

  try {
    return await inflight.get(key)
  } catch (error) {
    if (hit && Date.now() - hit.at < STALE_MS) {
      console.warn(`friendlypoker ${key}: upstream failed, serving stale cache (${Math.round((Date.now() - hit.at) / 1000)}s old): ${error?.message || error}`)
      return hit.value
    }
    throw error
  }
}

export async function loadClubs(fetchImpl = fetch) {
  return cached('clubs', async () => {
    const data = await partnerGet('/clubs', fetchImpl)
    const rows = Array.isArray(data?.clubs) ? data.clubs : []
    return rows.map(mapClub).filter((club) => club.id)
  })
}

export async function loadTournaments(fetchImpl = fetch) {
  return cached('tournaments', async () => {
    const data = await partnerGet('/tournaments', fetchImpl)
    const rows = Array.isArray(data?.tournaments) ? data.tournaments : []
    return rows.map(mapTournament).filter((row) => row.id && row.clubId)
  })
}

export function withSeats(tournament, now) {
  return { ...tournament, ...evaluateTournament(tournament, now) }
}

async function findVenue(pool, clubId) {
  const result = await pool.query(
    `SELECT id, partner_id FROM partner_venues WHERE external_ref = $1 AND is_active = true`,
    [clubId],
  )
  return result.rows[0] || null
}

export async function preparePokerBooking(pool, body, user, deps = {}) {
  const tournamentId = String(body.venueRef || '').startsWith('poker:')
    ? String(body.venueRef).slice('poker:'.length)
    : String(body.tournamentId || '')
  if (!/^[0-9a-f-]{32,40}$/i.test(tournamentId)) {
    throw new PokerError(400, 'Выберите турнир')
  }
  if (!normalizePartnerPhone(user?.phone)) {
    throw new PokerError(400, 'Укажите телефон в профиле в формате +7')
  }
  const fetchImpl = deps.fetchImpl || fetch
  const now = deps.now || new Date()
  const tournaments = await loadTournaments(fetchImpl)
  const clubs = await loadClubs(fetchImpl)
  const tournament = tournaments.find((item) => item.id === tournamentId)
  if (!tournament) throw new PokerError(404, 'Турнир не найден')
  const club = clubs.find((item) => item.id === tournament.clubId)
  if (!club) throw new PokerError(404, 'Клуб не найден')
  const seat = evaluateTournament(tournament, now)
  if (!seat.bookable) throw new PokerError(409, seat.reason)
  const venue = await findVenue(pool, club.id)
  if (!venue) throw new PokerError(409, 'Клуб ещё не подключён')
  const when = clockParts(tournament.startTime)
  return {
    venueRef: `poker:${tournament.id}`,
    venueName: club.name,
    venueKind: 'poker',
    venueSport: tournament.name,
    venueAddress: club.address,
    venueEmoji: '♠',
    venueColor: '#14532d',
    date: when.date,
    time: when.time,
    durationMinutes: 60,
    price: seat.freeroll ? 0 : tournament.entryFee,
    paymentMethod: seat.payRequired ? 'online' : 'cash',
    guests: 1,
    comment: `Турнир: ${tournament.name}`,
    partnerId: venue.partner_id,
    partnerVenueId: venue.id,
    partnerStatus: seat.freeroll ? 'confirmed' : 'pending',
    meta: {
      partner: 'friendlypoker',
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      start_time: tournament.startTime,
      club_id: club.id,
      clubName: club.name,
      entryFee: tournament.entryFee,
      freeroll: seat.freeroll,
      maxParticipants: tournament.maxParticipants,
      clubSynced: false,
      recordStatus: pokerPayEnabled() ? 'manual' : 'test_skipped',
    },
  }
}


function parseMeta(value) {
  if (!value) return null
  if (typeof value === 'string') {
    try { return JSON.parse(value) } catch { return null }
  }
  return value
}

/** Poker stays in BookinGo. The club has no write API. */
export function pokerMetaForClient(row) {
  const meta = parseMeta(row?.partner_meta)
  if (!meta || meta.partner !== 'friendlypoker') return null
  return {
    tournamentId: meta.tournamentId || null,
    tournamentName: meta.tournamentName || null,
    recordStatus: meta.recordStatus || 'manual',
    clubSynced: false,
  }
}

/** Re-check inside the booking transaction so two clicks cannot pass the same last seat. */
export async function reservePokerSeat(client, meta) {
  if (!meta || meta.partner !== 'friendlypoker') return
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`poker:${meta.tournamentId}`])
}

async function widenKind(pool, table) {
  const found = await pool.query(
    `SELECT c.conname
     FROM pg_constraint c
     JOIN pg_class t ON t.oid = c.conrelid
     WHERE t.relname = $1
       AND pg_get_constraintdef(c.oid) ILIKE '%venue_kind%'`,
    [table],
  )
  for (const row of found.rows) {
    await pool.query(`ALTER TABLE ${table} DROP CONSTRAINT "${String(row.conname).replace(/"/g, '')}"`)
  }
  await pool.query(
    `ALTER TABLE ${table}
     ADD CONSTRAINT ${table}_venue_kind_check
     CHECK (venue_kind IN ('sport','pool','loft','meeting','poker'))`,
  )
}

export async function ensurePokerSchema(pool) {
  try {
    await pool.query(`ALTER TABLE partner_venues ADD COLUMN IF NOT EXISTS external_ref VARCHAR(80)`)
    await pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS partner_venues_external_ref_uidx
       ON partner_venues (external_ref) WHERE external_ref IS NOT NULL`,
    )
    await widenKind(pool, 'partner_venues')
    await widenKind(pool, 'bookings')
  } catch (err) {
    if (err.code !== '42501') throw err
    console.error('friendlypoker schema skipped, table owner is required')
  }
}

function publicTournament(row) {
  return {
    id: row.id,
    name: row.name,
    startTime: row.startTime,
    registrationEnd: row.registrationEnd,
    entryFee: row.entryFee,
    reentryFee: row.reentryFee,
    startingStack: row.startingStack,
    description: row.description,
    maxParticipants: row.maxParticipants,
    occupied: row.occupied,
    seatsLeft: row.seatsLeft,
    freeroll: row.freeroll,
    payRequired: row.payRequired,
    bookable: row.bookable,
    reason: row.reason,
    registeredOnSite: row.registeredOnSite,
  }
}

function venuePoint(row) {
  if (!row) return null
  const lat = Number(row.lat)
  const lon = Number(row.lng)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}

export async function clubPoint(pool, club) {
  const saved = await pool.query(
    `SELECT lat, lng FROM partner_venues
     WHERE external_ref = $1 AND lat IS NOT NULL AND lng IS NOT NULL
     LIMIT 1`,
    [club.id],
  )
  const known = venuePoint(saved.rows[0])
  if (known) return known
  const query = mapSearchQuery(club.address, club.city)
  if (!query) return null
  const fresh = await geocodeAddress(query).catch((err) => {
    console.error('friendlypoker geocode', err.message || err)
    return null
  })
  const point = venuePoint(fresh ? { lat: fresh.lat, lng: fresh.lon } : null)
  if (!point) return null
  await pool.query(
    `UPDATE partner_venues SET lat = $2, lng = $3
     WHERE external_ref = $1 AND lat IS NULL AND lng IS NULL`,
    [club.id, point.lat, point.lon],
  ).catch((err) => console.error('friendlypoker save point', err.message || err))
  return point
}

async function withClubPoint(pool, club) {
  const point = await clubPoint(pool, club)
  return { ...club, lat: point?.lat ?? null, lon: point?.lon ?? null }
}

export function registerFriendlyPokerRoutes(app, pool) {
  if (!process.env.VITEST && process.env.NODE_ENV !== 'test') {
    loadClubs().catch((err) => console.warn('friendlypoker warm-up clubs', err?.message || err))
    loadTournaments().catch((err) => console.warn('friendlypoker warm-up tournaments', err?.message || err))
  }
  ensurePokerSchema(pool).catch((err) => console.error('friendlypoker schema', err))

  app.get('/api/poker/clubs', async (_req, res) => {
    try {
      const clubs = await loadClubs()
      const tournaments = await loadTournaments()
      const placed = await Promise.all(clubs.map((club) => withClubPoint(pool, club)))
      res.json({
        clubs: placed.map((club) => ({
          ...club,
          tournamentCount: tournaments.filter((item) => item.clubId === club.id).length,
        })),
      })
    } catch (err) {
      console.error('GET /api/poker/clubs', err.message || err)
      res.status(err.status || 502).json({ error: err.message || 'Сервис клубов временно недоступен' })
    }
  })

  app.get('/api/poker/tournaments', async (_req, res) => {
    try {
      const tournaments = await loadTournaments()
      res.json({ tournaments })
    } catch (err) {
      console.error('GET /api/poker/tournaments', err.message || err)
      res.status(err.status || 502).json({ error: err.message || 'Сервис клубов временно недоступен' })
    }
  })

  app.get('/api/poker/clubs/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '')
      const clubs = await loadClubs()
      const tournaments = await loadTournaments()
      const club = clubs.find((item) => item.id === id)
      if (!club) return res.status(404).json({ error: 'Клуб не найден' })
      const placed = await withClubPoint(pool, club)
      const seated = tournaments
        .filter((item) => item.clubId === id)
        .map((tournament) => withSeats(tournament))
        .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
      res.json({
        club: placed,
        tournaments: seated.map(publicTournament),
      })
    } catch (err) {
      console.error('GET /api/poker/clubs/:id', err.message || err)
      res.status(err.status || 502).json({ error: err.message || 'Сервис клубов временно недоступен' })
    }
  })
}
