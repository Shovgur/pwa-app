/**
 * Прокси Бассейны.онлайн. Токен только из env, браузер к партнёру не ходит.
 * BASSEINY_API_BASE, BASSEINY_API_TOKEN, BASSEINY_TEST_COMPLEX_CODE
 */

import fs from 'fs'
import path from 'path'

const LIST_TTL_MS = 10 * 60 * 1000
const SCHEDULE_TTL_MS = 10 * 60 * 1000
const SCHEDULE_STALE_MS = 6 * 60 * 60 * 1000
const CACHE_FILE = path.join(process.cwd(), 'data', 'basseiny-cache.json')

const FEED_URL = 'https://basseiny.online/yandex-feed.xml'
const FEED_TTL_MS = 6 * 60 * 60 * 1000
const FEED_ALIASES = {
  'аграрный университет': 'аграрный ветеринарный университет',
  'олимп центр синхр плав': 'центр синхронного плавания',
  'малаховка мгафк': 'малаховка',
}

const listCache = { at: 0, rows: null }
const feedCache = { at: 0, index: new Map() }
let feedInflight = null
const scheduleCache = new Map()
const scheduleInflight = new Map()
const priceFromCache = new Map()
const pointCache = new Map()

function loadDiskCache() {
  try {
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'))
    const prices = raw.prices && typeof raw.prices === 'object' ? raw.prices : {}
    for (const [code, price] of Object.entries(prices)) {
      const value = Number(price)
      if (Number.isFinite(value)) priceFromCache.set(code, value)
    }
    const schedules = raw.schedules && typeof raw.schedules === 'object' ? raw.schedules : {}
    for (const [key, entry] of Object.entries(schedules)) {
      if (!entry || !Array.isArray(entry.rows) || !entry.at) continue
      if (Date.now() - Number(entry.at) > SCHEDULE_STALE_MS) continue
      scheduleCache.set(key, entry)
    }
    const points = raw.points && typeof raw.points === 'object' ? raw.points : {}
    for (const [address, point] of Object.entries(points)) {
      const lat = Number(point?.lat)
      const lon = Number(point?.lon)
      if (Number.isFinite(lat) && Number.isFinite(lon)) pointCache.set(address, { lat, lon })
    }
    const pictures = raw.feed?.pictures
    if (pictures && typeof pictures === 'object') {
      feedCache.index = new Map(Object.entries(pictures).filter(([, url]) => typeof url === 'string'))
      feedCache.at = Number(raw.feed.at) || 0
    }
  } catch {
    // файла ещё нет — расписание прогреется с партнёра
  }
}

let saveTimer = null
function scheduleDiskSave() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true })
      fs.writeFileSync(CACHE_FILE, JSON.stringify({
        prices: Object.fromEntries(priceFromCache),
        schedules: Object.fromEntries(scheduleCache),
        points: Object.fromEntries(pointCache),
        feed: { at: feedCache.at, pictures: Object.fromEntries(feedCache.index) },
      }))
    } catch (err) {
      console.error('basseiny cache', err.message || err)
    }
  }, 1000)
}

loadDiskCache()

export class BasseinyError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function normalizePartnerPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('8')) return `7${digits.slice(1)}`
  if (digits.length === 11 && digits.startsWith('7')) return digits
  if (digits.length === 10) return `7${digits}`
  return null
}

/** Фамилия — первое слово. Если его нет, фамилия «Клиент», имя из профиля. */
export function splitPersonName(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return { surname: parts[0], name: parts.slice(1).join(' ') }
  if (parts.length === 1) return { surname: 'Клиент', name: parts[0] }
  return { surname: 'Клиент', name: 'Клиент' }
}

export function sexLabel(sex) {
  const value = String(sex)
  if (value === '0') return 'Мужской'
  if (value === '1') return 'Женский'
  if (value === '2') return 'Смешанный'
  return 'Сеанс'
}

export function sessionPriceKid(session) {
  const raw = session?.price_kid ?? session?.priceKid ?? 0
  const n = Number(raw)
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function sessionAmount(session, adults, kids) {
  const adultPrice = Number(session?.price) || 0
  return adultPrice * adults + sessionPriceKid(session) * kids
}

export function parseRecordId(body) {
  if (typeof body === 'number' && Number.isFinite(body)) return String(body)
  if (typeof body === 'string') {
    const trimmed = body.trim().replace(/^"|"$/g, '')
    return /^\d+$/.test(trimmed) ? trimmed : null
  }
  if (body && typeof body === 'object') {
    const id = body.resId ?? body.recordId ?? body.id
    if (id == null || id === '') return null
    return String(id)
  }
  return null
}

function isAddressJunk(part) {
  if (/^\d{5,6}$/.test(part)) return true
  if (/^(д\.?|дом|корп\.?|корпус|стр\.?|строение)(\s|$)/i.test(part)) return true
  if (/^(ул\.|улица|пер\.|переулок|ш\.|шоссе|пр-т|проспект|наб\.|бульвар|площадь|пл\.)(\s|$)/i.test(part)) return true
  if (/(ул\.|улица|переулок|шоссе|проспект)/i.test(part)) return true
  if (/^д\.?\s*\d/i.test(part) || /^дом\s+\d/i.test(part)) return true
  if (/микрорайон/i.test(part)) return true
  return false
}

function isRegion(part) {
  return /область|обл\.|край|республика|район|р-н/i.test(part)
}

function placeName(part) {
  return part
    .replace(/^(г\.|город)\s*/i, '')
    .replace(/^(рабочий посёлок|рабочий поселок|посёлок|поселок|п\.|пос\.)\s*/i, '')
    .trim()
}

/** Город или посёлок из адреса, без дома, индекса и улицы. */
export function cityFromAddress(address) {
  const parts = String(address || '').split(',').map((part) => part.trim()).filter(Boolean)
  const labeled = parts
    .map((part) => part.match(/^(?:г\.|город)\s*(.+)$/i))
    .filter(Boolean)
    .map((match) => match[1].trim())
  if (labeled.length) return labeled[labeled.length - 1]
  const useful = parts.filter((part) => !isAddressJunk(part))
  const regionAt = useful.findIndex(isRegion)
  if (regionAt > 0) return placeName(useful[regionAt - 1])
  if (useful.length) return placeName(useful[useful.length - 1])
  return parts[parts.length - 1] || ''
}

export function mapComplex(row, _testCode) {
  const address = String(row?.adres || row?.address || '').trim()
  const city = cityFromAddress(address)
  const code = String(row?.code || '')
  return {
    code,
    name: String(row?.name || 'Бассейн'),
    address,
    city,
    durationMinutes: Number(row?.duration) || 0,
    medCert: String(row?.spravka) === '1',
    image: row?.image || row?.photo || null,
    lat: row?.lat != null ? Number(row.lat) : null,
    lon: row?.lon != null ? Number(row.lon) : null,
    bookable: true,
  }
}

function decodeXml(value) {
  return String(value || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

/** «Арбат» из названия оффера. «на Степанова, Тула» — без кавычек. */
export function feedOfferTitle(name) {
  const text = decodeXml(name).trim()
  const quoted = text.match(/«([^»]+)»/)
  if (quoted) return quoted[1].trim()
  return text
    .replace(/^билет в бассейн\s+(?:на\s+)?/i, '')
    .split(',')[0]
    .trim()
}

export function photoMatchKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'`]/g, '')
    .replace(/[—–-]/g, ' ')
    .replace(/(^|\s)г\.\s*/g, '$1')
    .replace(/(\d)\s+м/g, '$1м')
    .replace(/^(ск|фок)\s+/, '')
    .replace(/^бассейн\s+(?:на\s+)?/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseYandexFeed(xml) {
  const index = new Map()
  const offers = String(xml || '').match(/<offer\b[\s\S]*?<\/offer>/g) || []
  for (const block of offers) {
    const name = /<name>([\s\S]*?)<\/name>/.exec(block)?.[1] || ''
    const picture = /<picture>([\s\S]*?)<\/picture>/.exec(block)?.[1] || ''
    const url = decodeXml(picture).trim()
    const key = photoMatchKey(feedOfferTitle(name))
    if (!key || !url.startsWith('https://') || index.has(key)) continue
    index.set(key, url)
  }
  return index
}

const MANUAL_PHOTOS = {
  'формула воды открытый 25м № 9': '/pool-photos/formulavody9.jpg',
  'формула воды открытый 50м № 8': '/pool-photos/formulavody8.jpg',
}

export function partnerPhoto(name) {
  return MANUAL_PHOTOS[photoMatchKey(name)] || null
}

export function isClosedPool(name) {
  return photoMatchKey(name) === 'лужники 25'
}

export function isTestPool(name) {
  return photoMatchKey(name) === 'тест'
}

export function lookupFeedPicture(poolName, index) {
  if (!index || typeof index.get !== 'function') return null
  const key = photoMatchKey(poolName)
  if (!key) return null
  if (index.get(key)) return index.get(key)
  const stripped = key.replace(/\s+(тула|москва|омск|зеленоград|красноярск|новосибирск)$/, '')
  if (stripped !== key && index.get(stripped)) return index.get(stripped)
  const alias = FEED_ALIASES[key] || FEED_ALIASES[stripped]
  return alias ? index.get(alias) || null : null
}

async function ensureFeed() {
  if (feedCache.index.size && Date.now() - feedCache.at < FEED_TTL_MS) return
  if (!feedInflight) {
    feedInflight = (async () => {
      try {
        const res = await fetch(FEED_URL, {
          headers: {
            Accept: 'application/xml,text/xml,*/*',
            'User-Agent': 'BookinGo/1.0 (bookingo.ru)',
          },
          signal: AbortSignal.timeout(15000),
        })
        if (!res.ok) throw new Error(`feed ${res.status}`)
        const index = parseYandexFeed(await res.text())
        if (index.size) {
          feedCache.index = index
          feedCache.at = Date.now()
          scheduleDiskSave()
        }
      } catch (err) {
        console.error('basseiny feed', err.message || err)
      } finally {
        feedInflight = null
      }
    })()
  }
  if (!feedCache.index.size) await feedInflight
}

export function mapSession(row) {
  return {
    start: String(row.start),
    finish: String(row.finish || ''),
    places: Number(row.places) || 0,
    price: Number(row.price) || 0,
    priceKid: sessionPriceKid(row),
    sex: String(row.sex ?? ''),
    sexLabel: sexLabel(row.sex),
  }
}

export function buildRecordBody({ code, fullName, phone, email, sessionStart, adults, kids, recordState, recordId }) {
  const person = splitPersonName(fullName)
  const body = {
    recordState,
    code,
    surname: person.surname,
    name: person.name,
    adult: adults,
    kid: kids,
    phone,
    email,
    time: sessionStart,
  }
  if (recordId) body.recordId = String(recordId)
  return body
}

function testComplexCode() {
  return String(process.env.BASSEINY_TEST_COMPLEX_CODE || '').trim()
}

function apiBase() {
  return String(process.env.BASSEINY_API_BASE || 'https://api.basseiny.online').replace(/\/$/, '')
}

function assertConfigured() {
  if (!process.env.BASSEINY_API_TOKEN) {
    throw new BasseinyError(503, 'Интеграция бассейнов не настроена')
  }
}

async function partnerPost(path, body) {
  assertConfigured()
  const res = await fetch(`${apiBase()}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.BASSEINY_API_TOKEN}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  const text = await res.text()
  let data = null
  if (text) {
    try { data = JSON.parse(text) } catch { data = text }
  }
  if (!res.ok) {
    const err = new BasseinyError(res.status === 400 ? 400 : 502, 'Партнёр не принял запрос')
    err.partnerStatus = res.status
    err.partnerBody = data
    throw err
  }
  return data
}

async function alertOps(text) {
  console.error('BASSEINY_ALERT', text)
  const chat = process.env.BASSEINY_ALERT_CHAT_ID
  const token = process.env.TELEGRAM_BOT_TOKEN
  if (!chat || !token) return
  const base = String(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '')
  try {
    await fetch(`${base}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 3500) }),
      signal: AbortSignal.timeout(8000),
    })
  } catch (err) {
    console.error('BASSEINY_ALERT telegram', err.message || err)
  }
}

export async function ensureBasseinyColumns(pool) {
  await pool.query(`ALTER TABLE bookings ADD COLUMN IF NOT EXISTS partner_meta JSONB`)
}

function parseMeta(value) {
  if (!value) return null
  if (typeof value === 'string') {
    try { return JSON.parse(value) } catch { return null }
  }
  return value
}

function moscowDate(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86400000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function nextIsoDate(iso) {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day + 1))
  return date.toISOString().slice(0, 10)
}

/** Партнёр на dateFrom = dateTo отвечает пустым телом. Берём уже загруженный диапазон или день и следующий. */
function cachedSessionsForDay(code, day) {
  let best = null
  for (const [key, entry] of scheduleCache) {
    if (!key.startsWith(`${code}|`) || !entry?.rows) continue
    if (Date.now() - Number(entry.at) > SCHEDULE_STALE_MS) continue
    const rows = entry.rows.filter((item) => String(item.start).slice(0, 10) === day)
    if (!rows.length) continue
    if (!best || Number(entry.at) > best.at) best = { at: Number(entry.at), rows }
  }
  return best?.rows ?? null
}

export async function listComplexes() {
  await ensureFeed()
  if (listCache.rows && Date.now() - listCache.at < LIST_TTL_MS) {
    warmPrices(listCache.rows)
    warmPoints(listCache.rows)
    return withPrices(listCache.rows)
  }
  const data = await partnerPost('/sport-complexes/', {})
  if (!Array.isArray(data)) throw new BasseinyError(502, 'Партнёр вернул пустой список')
  const testCode = testComplexCode()
  const rows = data.map((row) => mapComplex(row, testCode)).filter((row) => row.code)
  listCache.at = Date.now()
  listCache.rows = rows
  warmPrices(rows)
  warmPoints(rows)
  return withPrices(rows)
}

function withPrices(rows) {
  return rows.filter((row) => !isClosedPool(row.name) && !isTestPool(row.name)).map((row) => {
    const point = pointCache.get(pointKey(row.address))
    return {
      ...row,
      image: partnerPhoto(row.name) || lookupFeedPicture(row.name, feedCache.index) || row.image,
      lat: point?.lat ?? row.lat,
      lon: point?.lon ?? row.lon,
      priceFrom: priceFromCache.get(row.code) ?? null,
    }
  })
}

function pointKey(address) {
  return String(address || '').trim().toLowerCase()
}

function parseStreetHouse(address) {
  const stripped = String(address || '').replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  const parts = stripped.split(',').map((part) => part.trim()).filter(Boolean)
  const street = parts.find((part) => /^(ул\.?|пер\.?|пр-т|проспект|пр\.|шоссе|ш\.|б-р|бульвар|наб\.?|набережная)\s/i.test(part))
  const house = parts.find((part) => /^(д\.?|дом)\s*\d/i.test(part))
    || parts.find((part) => /^\d+[а-яa-z]?(\/\d+)?$/i.test(part))
  const city = [...parts].reverse().find((part) => !/^(ул\.?|пер\.?|пр-т|проспект|пр\.|шоссе|ш\.|б-р|бульвар|наб\.?|набережная|д\.?|дом|стр\.?|корп\.?)\b/i.test(part) && !/^\d/.test(part))
  if (!street || !house) return null
  const kind = streetKind(street)
  return {
    street: street.replace(/^(ул\.?|пер\.?|пр-т|проспект|пр\.|шоссе|ш\.|б-р|бульвар|наб\.?|набережная)\s*/i, ''),
    kind,
    house: house.replace(/^(д\.?|дом)\s*/i, ''),
    city: String(city || '').replace(/^г\.?\s*/i, ''),
  }
}

function streetKind(part) {
  const key = String(part || '').toLowerCase()
  if (/^пер\b/.test(key)) return 'переулок'
  if (/^(пр-т|проспект|пр\.)\b/.test(key)) return 'проспект'
  if (/^(шоссе|ш\.)\b/.test(key)) return 'шоссе'
  if (/^(б-р|бульвар)\b/.test(key)) return 'бульвар'
  if (/^наб/.test(key)) return 'набережная'
  return 'улица'
}

function geocodeQueries(address) {
  const raw = String(address || '').trim()
  const stripped = raw.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  const parsed = parseStreetHouse(raw)
  const queries = []
  if (parsed) {
    queries.push(`${parsed.street} ${parsed.kind}, ${parsed.house}${parsed.city ? `, ${parsed.city}` : ''}`)
  }
  queries.push(stripped, raw)
  return [...new Set(queries.filter(Boolean))]
}

function pointFromHits(data) {
  const rows = Array.isArray(data) ? data : []
  const hit = rows.find((row) => row.class === 'building' || row.addresstype === 'building' || row.addresstype === 'house' || row.addresstype === 'place')
    || rows[0]
  const lat = Number(hit?.lat)
  const lon = Number(hit?.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}

async function nominatimRequest(url) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'BookinGo/1.0 (stage.bookingo.ru)',
    },
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) return null
  return pointFromHits(await res.json())
}

async function nominatimHouse(parsed) {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('street', `${parsed.house} ${parsed.kind || 'улица'} ${parsed.street}`)
  if (parsed.city) url.searchParams.set('city', parsed.city)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '3')
  url.searchParams.set('countrycodes', 'ru')
  return nominatimRequest(url)
}

async function nominatimPoint(query) {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '3')
  url.searchParams.set('countrycodes', 'ru')
  return nominatimRequest(url)
}

const geocodeInflight = new Map()

export async function geocodeAddress(address) {
  const key = pointKey(address)
  if (!key) return null
  if (pointCache.has(key)) return pointCache.get(key)
  if (geocodeInflight.has(key)) return geocodeInflight.get(key)
  const pending = resolveGeocode(key, address).finally(() => geocodeInflight.delete(key))
  geocodeInflight.set(key, pending)
  return pending
}

async function resolveGeocode(key, address) {
  const parsed = parseStreetHouse(address)
  if (parsed) {
    try {
      const point = await nominatimHouse(parsed)
      if (point) {
        pointCache.set(key, point)
        scheduleDiskSave()
        return point
      }
    } catch (err) {
      console.error('basseiny geocode house', err.message || err)
    }
  }
  const queries = geocodeQueries(address)
  for (let i = 0; i < queries.length; i += 1) {
    if (i > 0) await new Promise((resolve) => setTimeout(resolve, 1100))
    try {
      const point = await nominatimPoint(queries[i])
      if (point) {
        pointCache.set(key, point)
        scheduleDiskSave()
        return point
      }
    } catch (err) {
      console.error('basseiny geocode', err.message || err)
    }
  }
  pointCache.set(key, null)
  scheduleDiskSave()
  return null
}

let pointWarm = null
function warmPoints(rows) {
  if (pointWarm) return
  const queue = rows
    .filter((row) => !isTestPool(row.name) && !isClosedPool(row.name))
    .map((row) => row.address)
    .filter((address) => address && !pointCache.has(pointKey(address)))
  if (!queue.length) return
  pointWarm = (async () => {
    for (const address of queue) {
      try {
        await geocodeAddress(address)
      } catch (err) {
        console.error('basseiny point', err.message || err)
      }
      await new Promise((resolve) => setTimeout(resolve, 1100))
    }
  })().finally(() => { pointWarm = null })
}

function rememberPrice(code, sessions) {
  const prices = sessions.map((item) => Number(item.price)).filter((price) => price > 0)
  priceFromCache.set(code, prices.length ? Math.min(...prices) : 0)
  scheduleDiskSave()
}

let priceWarm = null
let priceWarmPasses = 0

function warmPrices(rows) {
  if (priceWarm || priceWarmPasses >= 2) return
  const queue = rows
    .map((row) => row.code)
    .filter((code) => code && !priceFromCache.has(code))
  if (!queue.length) return
  priceWarmPasses += 1
  const dateFrom = moscowDate(0)
  const dateTo = moscowDate(6)
  priceWarm = (async () => {
    const workers = Array.from({ length: 6 }, async () => {
      while (queue.length) {
        const code = queue.shift()
        if (!code || priceFromCache.has(code)) continue
        try {
          await loadSchedule(code, dateFrom, dateTo)
        } catch (err) {
          console.error('basseiny price', code, err.message || err)
        }
      }
    })
    await Promise.all(workers)
  })().finally(() => { priceWarm = null })
}

export async function loadSchedule(code, dateFrom, dateTo) {
  const key = `${code}|${dateFrom}|${dateTo}`
  const cached = scheduleCache.get(key)
  const age = cached ? Date.now() - Number(cached.at) : Infinity
  if (cached && age < SCHEDULE_TTL_MS) return cached.rows
  if (scheduleInflight.has(key)) {
    if (cached && age < SCHEDULE_STALE_MS) return cached.rows
    return scheduleInflight.get(key)
  }
  const pending = partnerPost('/schedule/', { code, dateFrom, dateTo })
    .then((data) => {
      const rows = Array.isArray(data) ? data.map(mapSession) : []
      scheduleCache.set(key, { at: Date.now(), rows })
      rememberPrice(code, rows)
      return rows
    })
    .finally(() => scheduleInflight.delete(key))
  scheduleInflight.set(key, pending)
  if (cached && age < SCHEDULE_STALE_MS) {
    pending.catch((err) => console.error('basseiny schedule refresh', err.message || err))
    return cached.rows
  }
  return pending
}

function durationMinutes(start, finish, fallback) {
  const a = Date.parse(String(start).replace(' ', 'T'))
  const b = Date.parse(String(finish).replace(' ', 'T'))
  if (Number.isFinite(a) && Number.isFinite(b) && b > a) return Math.round((b - a) / 60000)
  return fallback || 60
}

export async function prepareBasseinyBooking(pool, body, user) {
  await ensureBasseinyColumns(pool)
  const code = String(body.venueRef || '').startsWith('basseiny:')
    ? String(body.venueRef).slice('basseiny:'.length)
    : ''
  if (!/^[a-f0-9]{16,64}$/i.test(code)) {
    throw new BasseinyError(400, 'Неверный бассейн')
  }
  const adults = Number(body.adults)
  const kids = Number(body.kids ?? 0)
  if (!Number.isInteger(adults) || adults < 0 || adults > 10) {
    throw new BasseinyError(400, 'Укажите число взрослых')
  }
  if (!Number.isInteger(kids) || kids < 0 || kids > 10 || adults + kids < 1) {
    throw new BasseinyError(400, 'Укажите число гостей')
  }
  const sessionStart = String(body.sessionStart || '')
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(sessionStart)) {
    throw new BasseinyError(400, 'Выберите сеанс')
  }
  const phone = normalizePartnerPhone(user?.phone)
  if (!phone) throw new BasseinyError(400, 'Укажите телефон в профиле в формате +7')

  const complexes = await listComplexes()
  const complex = complexes.find((item) => item.code === code)
  if (!complex) throw new BasseinyError(404, 'Бассейн не найден')
  if (!complex.bookable) throw new BasseinyError(403, 'Оплата этого бассейна пока не открыта')

  const day = sessionStart.slice(0, 10)
  const sessions = cachedSessionsForDay(code, day)
    ?? (await loadSchedule(code, day, nextIsoDate(day)))
      .filter((item) => String(item.start).slice(0, 10) === day)
  const session = sessions.find((item) => item.start === sessionStart)
  if (!session || session.places <= 0) {
    throw new BasseinyError(409, 'Этот сеанс уже недоступен')
  }
  if (kids > 0 && session.priceKid <= 0) {
    throw new BasseinyError(400, 'На этот сеанс нет детского билета')
  }
  const held = await pool.query(
    `SELECT COALESCE(SUM(
        COALESCE((partner_meta->>'adults')::int, 0) + COALESCE((partner_meta->>'kids')::int, 0)
      ), 0)::int AS held
     FROM bookings
     WHERE venue_ref = $1
       AND booking_date = $2::date
       AND to_char(booking_time, 'HH24:MI:SS') = $3
       AND status <> 'cancelled'
       AND (
         payment_status = 'succeeded'
         OR (payment_status = 'pending' AND payment_expires_at > NOW())
       )`,
    [`basseiny:${code}`, day, sessionStart.slice(11)],
  )
  const free = session.places - Number(held.rows[0]?.held || 0)
  if (adults + kids > free) {
    throw new BasseinyError(409, 'На сеансе не хватает свободных мест')
  }

  const price = sessionAmount(session, adults, kids)
  if (price <= 0) throw new BasseinyError(400, 'Некорректная цена сеанса')

  return {
    venueRef: `basseiny:${code}`,
    venueName: complex.name,
    venueKind: 'pool',
    venueSport: 'Бассейн',
    venueAddress: complex.address,
    venueEmoji: '🏊',
    venueColor: '#0e7490',
    date: day,
    time: sessionStart.slice(11, 16),
    durationMinutes: durationMinutes(session.start, session.finish, complex.durationMinutes),
    price,
    meta: {
      partner: 'basseiny',
      code,
      sessionStart,
      sessionFinish: session.finish,
      adults,
      kids,
      sex: session.sex,
      sexLabel: session.sexLabel,
      price: session.price,
      priceKid: session.priceKid,
      spravka: complex.medCert,
      resId: null,
      recordStatus: 'awaiting_payment',
    },
  }
}

async function saveMeta(pool, bookingId, meta) {
  await pool.query('UPDATE bookings SET partner_meta = $2::jsonb WHERE id = $1', [
    bookingId,
    JSON.stringify(meta),
  ])
}

export async function recordPaidBooking(pool, bookingId) {
  await ensureBasseinyColumns(pool)
  const result = await pool.query(
    `SELECT b.*, u.name AS user_name, u.phone AS user_phone, u.email AS user_email
     FROM bookings b JOIN users u ON u.id = b.user_id
     WHERE b.id = $1`,
    [bookingId],
  )
  const row = result.rows[0]
  const meta = parseMeta(row?.partner_meta)
  if (!row || !meta || meta.partner !== 'basseiny') return { skipped: true }
  if (meta.resId) return { skipped: true, resId: meta.resId }
  if (row.payment_status !== 'succeeded') return { skipped: true }
  if (!/^(1|true|yes)$/i.test(String(process.env.BASSEINY_RECORD_ENABLED || ''))) {
    meta.recordStatus = 'test_skipped'
    delete meta.recordError
    await saveMeta(pool, bookingId, meta)
    return { skipped: true, reason: 'record_disabled' }
  }

  const phone = normalizePartnerPhone(row.user_phone)
  try {
    const body = buildRecordBody({
      recordState: 0,
      code: meta.code,
      fullName: row.user_name,
      phone,
      email: row.user_email,
      sessionStart: meta.sessionStart,
      adults: meta.adults,
      kids: meta.kids,
    })
    if (!phone) throw new Error('phone missing')
    const created = await partnerPost('/record/', body)
    const resId = parseRecordId(created)
    if (!resId) throw new Error('partner record id missing')
    meta.resId = resId
    meta.recordStatus = 'recorded'
    delete meta.recordError
    try {
      const status = await partnerPost('/getstatus/', { resId })
      meta.partnerStatus = status
    } catch (err) {
      meta.partnerStatusError = err.message
    }
    await saveMeta(pool, bookingId, meta)
    const fresh = await pool.query('SELECT status, user_id, partner_meta FROM bookings WHERE id = $1', [bookingId])
    if (fresh.rows[0]?.status === 'cancelled') {
      await cancelBasseinyRecord(pool, fresh.rows[0])
      meta.recordStatus = 'cancelled'
      await saveMeta(pool, bookingId, meta)
    }
    return { ok: true, resId }
  } catch (err) {
    meta.recordStatus = 'record_failed'
    meta.recordError = err.message || 'record_failed'
    await saveMeta(pool, bookingId, meta)
    await alertOps(`Бассейн: оплата #${bookingId} прошла, запись у партнёра не создана. ${meta.recordError}`)
    return { ok: false, reason: 'record_failed' }
  }
}

export async function cancelBasseinyRecord(pool, row) {
  const meta = parseMeta(row?.partner_meta)
  if (!meta || meta.partner !== 'basseiny' || !meta.resId) return { skipped: true }
  if (meta.recordStatus === 'cancelled') return { skipped: true, already: true }
  const userResult = await pool.query('SELECT name, phone, email FROM users WHERE id = $1', [row.user_id])
  const user = userResult.rows[0] || { name: 'Клиент', phone: '', email: '' }
  const body = buildRecordBody({
    recordState: 1,
    recordId: meta.resId,
    code: meta.code,
    fullName: user.name,
    phone: normalizePartnerPhone(user.phone),
    email: user.email,
    sessionStart: meta.sessionStart,
    adults: meta.adults,
    kids: meta.kids,
  })
  await partnerPost('/record/', body)
  meta.recordStatus = 'cancelled'
  delete meta.recordError
  if (row?.id) await saveMeta(pool, row.id, meta)
  return { ok: true }
}

function yookassaAuth() {
  const raw = `${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`
  return `Basic ${Buffer.from(raw).toString('base64')}`
}

async function markBookingRefunded(pool, row, refundId) {
  if (!pool || !row?.id) return
  await pool.query(
    `UPDATE bookings SET payment_status = 'refunded' WHERE id = $1 AND payment_status = 'succeeded'`,
    [row.id],
  )
  const meta = parseMeta(row.partner_meta)
  if (!meta) return
  meta.refundId = refundId || meta.refundId || null
  meta.refundStatus = 'refunded'
  await saveMeta(pool, row.id, meta)
}

async function paymentAlreadyRefunded(paymentId, price) {
  const res = await fetch(`https://api.yookassa.ru/v3/payments/${paymentId}`, {
    headers: { Authorization: yookassaAuth() },
    signal: AbortSignal.timeout(20000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) return false
  const refunded = Number(data?.refunded_amount?.value || 0)
  return Number.isFinite(refunded) && refunded + 0.001 >= Number(price)
}

export async function refundPaidBooking(rowOrPool, poolOrRow) {
  // Live cancel hooks call this as (row, pool) or (pool, row).
  const poolFirst = Boolean(rowOrPool && typeof rowOrPool.query === 'function')
  const pool = poolFirst ? rowOrPool : poolOrRow
  const row = poolFirst ? poolOrRow : rowOrPool
  if (!row?.id) return { skipped: true }
  if (row.payment_status === 'refunded') return { skipped: true, already: true }
  if (!row?.yookassa_payment_id || row.payment_status !== 'succeeded') return { skipped: true }
  if (!process.env.YOOKASSA_SHOP_ID || !process.env.YOOKASSA_SECRET_KEY) {
    await alertOps(`Бронь #${row.id} отменена, возврат ЮKassa не настроен`)
    return { ok: false }
  }
  const amount = Number(row.price).toFixed(2)
  const res = await fetch('https://api.yookassa.ru/v3/refunds', {
    method: 'POST',
    headers: {
      Authorization: yookassaAuth(),
      'Content-Type': 'application/json',
      'Idempotence-Key': `basseiny-refund-${row.id}`,
    },
    body: JSON.stringify({
      payment_id: row.yookassa_payment_id,
      amount: { value: amount, currency: 'RUB' },
    }),
    signal: AbortSignal.timeout(20000),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const already = await paymentAlreadyRefunded(row.yookassa_payment_id, row.price).catch(() => false)
    if (!already) {
      await alertOps(`Бронь #${row.id} отменена, возврат не прошёл (${res.status})`)
      return { ok: false, status: res.status }
    }
  } else if (data?.status === 'canceled') {
    await alertOps(`Бронь #${row.id} отменена, возврат ЮKassa отклонён`)
    return { ok: false, refundId: data.id || null }
  }
  const refundId = data.id || null
  try {
    await markBookingRefunded(pool, row, refundId)
  } catch (err) {
    console.error('refund status save', err.message || err)
  }
  return { ok: true, refundId }
}

export function registerBasseinyRoutes(app, pool) {
  ensureBasseinyColumns(pool).catch((err) => console.error('basseiny columns', err))

  app.get('/api/pools', async (_req, res) => {
    try {
      const pools = await listComplexes()
      res.json({ pools })
    } catch (err) {
      console.error('GET /api/pools', err.message || err)
      res.status(err.status || 502).json({ error: err.message || 'Не удалось загрузить бассейны' })
    }
  })

  app.get('/api/pools/:code', async (req, res) => {
    try {
      const code = String(req.params.code || '')
      if (!/^[a-f0-9]{16,64}$/i.test(code)) {
        return res.status(400).json({ error: 'Неверный код комплекса' })
      }
      const dateFrom = isIsoDate(req.query.dateFrom) ? req.query.dateFrom : moscowDate(0)
      const dateTo = isIsoDate(req.query.dateTo) ? req.query.dateTo : moscowDate(6)
      const [complexes, sessions] = await Promise.all([
        listComplexes(),
        loadSchedule(code, dateFrom, dateTo),
      ])
      const poolRow = complexes.find((item) => item.code === code)
      if (!poolRow) return res.status(404).json({ error: 'Бассейн не найден' })
      const point = await geocodeAddress(poolRow.address).catch((err) => {
        console.error('basseiny geocode', err.message || err)
        return null
      })
      res.json({
        pool: {
          ...poolRow,
          lat: point?.lat ?? poolRow.lat,
          lon: point?.lon ?? poolRow.lon,
          priceFrom: priceFromCache.get(code) ?? poolRow.priceFrom ?? null,
        },
        sessions,
        dateFrom,
        dateTo,
      })
    } catch (err) {
      console.error('GET /api/pools/:code', err.message || err)
      res.status(err.status || 502).json({ error: err.message || 'Не удалось загрузить расписание' })
    }
  })
}

export function poolMetaForClient(row) {
  const meta = parseMeta(row?.partner_meta)
  if (!meta || meta.partner !== 'basseiny') return null
  return {
    adults: meta.adults,
    kids: meta.kids,
    sexLabel: meta.sexLabel,
    medCert: Boolean(meta.spravka),
    recordStatus: meta.recordStatus || null,
    resId: meta.resId || null,
  }
}
