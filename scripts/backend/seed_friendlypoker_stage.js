/**
 * Stage-only seed: Friendly Poker partner, 4 clubs, owner login.
 * Refuses any database other than bookingo_stage.
 * Prints the password once. Do not commit it.
 */
import crypto from 'crypto'
import fs from 'fs'
import pg from 'pg'
import bcrypt from 'bcrypt'
import { geocodeAddress } from './basseiny.js'
import { ensurePokerSchema, loadClubs, mapSearchQuery } from './friendlypoker.js'

const STAGE_DB = 'bookingo_stage'
const LOGIN = 'friendly-poker'

function readEnvFile(file) {
  const vals = {}
  if (!fs.existsSync(file)) return vals
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue
    const idx = trimmed.indexOf('=')
    vals[trimmed.slice(0, idx)] = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '')
  }
  return vals
}

const env = {
  ...readEnvFile('/opt/bookingo-api-stage/.env'),
  ...process.env,
}

if (env.DB_NAME && env.DB_NAME !== STAGE_DB && !env.DATABASE_URL) {
  console.error('refusing: not stage database')
  process.exit(1)
}
if (!env.DATABASE_URL && !env.DB_NAME) {
  console.error('database config missing')
  process.exit(1)
}

const pool = new pg.Pool(env.DATABASE_URL
  ? { connectionString: env.DATABASE_URL }
  : {
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      host: env.DB_HOST,
      port: Number(env.DB_PORT) || 5432,
      database: env.DB_NAME,
    })

async function geocodeSafe(address) {
  try {
    return await geocodeAddress(address)
  } catch {
    return null
  }
}

async function columns(table) {
  const result = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = $1`,
    [table],
  )
  return new Set(result.rows.map((row) => row.column_name))
}

async function main() {
  const db = await pool.query('SELECT current_database() AS name')
  if (db.rows[0].name !== STAGE_DB) {
    throw new Error(`refusing database ${db.rows[0].name}`)
  }
  await ensurePokerSchema(pool)
  const clubs = await loadClubs()
  if (clubs.length < 4) throw new Error(`expected 4 clubs, got ${clubs.length}`)

  const partnerCols = await columns('partners')
  let partner = await pool.query('SELECT id FROM partners WHERE login = $1', [LOGIN])
  let createdPassword = null
  if (!partner.rows.length) {
    createdPassword = crypto.randomBytes(9).toString('base64url')
    const hash = await bcrypt.hash(createdPassword, 10)
    const data = {
      company_name: 'Friendly Poker',
      login: LOGIN,
      email: 'poker-stage@bookingo.ru',
      phone: '+79691200050',
      city: 'Москва',
      password_hash: hash,
      password: hash,
      status: 'active',
      commission_percent: 0,
    }
    const keys = Object.keys(data).filter((key) => partnerCols.has(key))
    if (!keys.includes('login') || (!keys.includes('password_hash') && !keys.includes('password'))) {
      throw new Error(`partners columns missing login/password: ${[...partnerCols].join(',')}`)
    }
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ')
    const inserted = await pool.query(
      `INSERT INTO partners (${keys.join(', ')}) VALUES (${placeholders}) RETURNING id`,
      keys.map((key) => data[key]),
    )
    partner = inserted
  }
  const partnerId = partner.rows[0].id

  for (const club of clubs) {
    const existing = await pool.query(
      `SELECT id FROM partner_venues
       WHERE external_ref = $1
          OR (partner_id = $2 AND name = $3 AND venue_kind = 'poker')
       ORDER BY CASE WHEN external_ref = $1 THEN 0 ELSE 1 END, id
       LIMIT 1`,
      [club.id, partnerId, club.name],
    )
    const point = await geocodeSafe(mapSearchQuery(club.address, club.city))
    if (existing.rows.length) {
      await pool.query(
        `UPDATE partner_venues
         SET partner_id = $2, name = $3, venue_kind = 'poker', city = $4, address = $5,
             description = COALESCE(NULLIF($6, ''), description),
             lat = COALESCE($7, lat), lng = COALESCE($8, lng),
             is_active = true, external_ref = $9
         WHERE id = $1`,
        [
          existing.rows[0].id,
          partnerId,
          club.name,
          club.city || 'Москва',
          club.address,
          club.description || '',
          point?.lat ?? null,
          point?.lon ?? null,
          club.id,
        ],
      )
      if (club.logoUrl) {
        await pool.query(
          `INSERT INTO partner_venue_photos (venue_id, url, is_cover, sort_order)
           SELECT $1, $2, true, 0
           WHERE NOT EXISTS (SELECT 1 FROM partner_venue_photos WHERE venue_id = $1 AND url = $2)`,
          [existing.rows[0].id, club.logoUrl],
        )
      }
      continue
    }
    const venue = await pool.query(
      `INSERT INTO partner_venues
        (partner_id, name, venue_kind, city, address, description, base_price_per_hour, is_active, external_ref, lat, lng)
       VALUES ($1, $2, 'poker', $3, $4, $5, 0, true, $6, $7, $8)
       RETURNING id`,
      [partnerId, club.name, club.city || 'Москва', club.address, club.description || '', club.id, point?.lat ?? null, point?.lon ?? null],
    )
    if (club.logoUrl) {
      await pool.query(
        `INSERT INTO partner_venue_photos (venue_id, url, is_cover, sort_order) VALUES ($1, $2, true, 0)`,
        [venue.rows[0].id, club.logoUrl],
      )
    }
  }

  const counted = await pool.query(
    `SELECT COUNT(*)::int AS n FROM partner_venues WHERE partner_id = $1 AND venue_kind = 'poker'`,
    [partnerId],
  )
  console.log('CRM_LOGIN', LOGIN)
  console.log('CRM_PARTNER_ID', partnerId)
  console.log('CRM_PASSWORD', createdPassword || 'UNCHANGED')
  console.log('CLUBS', clubs.length)
  console.log('PARTNER_VENUES_POKER', counted.rows[0].n)
}

main()
  .catch((err) => {
    console.error(err.message || err)
    process.exit(1)
  })
  .finally(() => pool.end())
