import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildRecordBody,
  cancelBasseinyRecord,
  cityFromAddress,
  feedOfferTitle,
  isClosedPool,
  isTestPool,
  lookupFeedPicture,
  partnerPhoto,
  mapComplex,
  mapSession,
  parseYandexFeed,
  photoMatchKey,
  normalizePartnerPhone,
  parseRecordId,
  recordPaidBooking,
  refundPaidBooking,
  sessionAmount,
  sexLabel,
  splitPersonName,
} from './basseiny.js'

describe('basseiny mapping', () => {
  it('нормализует телефон в 7XXXXXXXXXX', () => {
    expect(normalizePartnerPhone('+7 (999) 000-00-28')).toBe('79990000028')
    expect(normalizePartnerPhone('89990000028')).toBe('79990000028')
    expect(normalizePartnerPhone('9990000028')).toBe('79990000028')
    expect(normalizePartnerPhone('123')).toBeNull()
  })

  it('делит ФИО и подставляет Клиент без фамилии', () => {
    expect(splitPersonName('Иванов Савелий')).toEqual({ surname: 'Иванов', name: 'Савелий' })
    expect(splitPersonName('Савелий')).toEqual({ surname: 'Клиент', name: 'Савелий' })
    expect(splitPersonName('')).toEqual({ surname: 'Клиент', name: 'Клиент' })
  })

  it('считает взрослых и детей и подписывает пол', () => {
    const session = { price: '600', price_kid: '300', sex: '1' }
    expect(sessionAmount(session, 2, 1)).toBe(1500)
    expect(sessionAmount({ price: '600', sex: '2' }, 1, 0)).toBe(600)
    expect(sexLabel('0')).toBe('Мужской')
    expect(sexLabel('1')).toBe('Женский')
    expect(sexLabel('2')).toBe('Смешанный')
  })

  it('мапит комплекс и сеанс без секретов', () => {
    const complex = mapComplex({
      name: 'Чайка',
      code: 'abc123abc123abcd',
      adres: 'Турчанинов пер., 3, Москва',
      duration: '45',
      spravka: '0',
    }, 'abc123abc123abcd')
    expect(complex.bookable).toBe(true)
    expect(mapComplex({ name: 'Арбат', code: 'bbbbbbbbbbbbbbbb', adres: 'Москва' }, 'abc123abc123abcd').bookable).toBe(true)
    expect(complex.city).toBe('Москва')
    expect(cityFromAddress('Москва, ул. Остафьевская, дом 21')).toBe('Москва')
    expect(cityFromAddress('Малая Грузинская улица, 24к3, Москва, 123557')).toBe('Москва')
    expect(cityFromAddress('ул. Гагарина, д. 11, Щекино, Тульская область')).toBe('Щекино')
    expect(cityFromAddress('пос. Скуратово, город Тула, Маяковского д.49, Западный 2-й пос')).toBe('Тула')
    expect(cityFromAddress('Инженерная ул., 7, рабочий посёлок Нахабино')).toBe('Нахабино')
    expect(cityFromAddress('Зеленоград, корп. 860')).toBe('Зеленоград')
    expect(complex.medCert).toBe(false)
    const session = mapSession({ start: '2026-12-01 10:00:00', finish: '2026-12-01 11:00:00', places: 4, price: '600', sex: '2' })
    expect(session.priceKid).toBe(0)
    expect(session.places).toBe(4)
  })

  it('берёт фото из яндекс-фида, если имя совпало', () => {
    const xml = `
      <offer id="3"><name>Билет в бассейн «Чайка», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/3-1200x900.jpg</picture><picture>https://basseiny.online/attachments/yandex-feed/3-square.jpg</picture></offer>
      <offer id="64"><name>Билет в бассейн «Косино 50 м», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/64.jpg</picture></offer>
      <offer id="144"><name>Билет в бассейн на Степанова, Тула</name><picture>https://basseiny.online/attachments/yandex-feed/144.jpg</picture></offer>
      <offer id="104"><name>Билет в бассейн «Аграрный-Ветеринарный Университет», Омск</name><picture>https://basseiny.online/attachments/yandex-feed/104.jpg</picture></offer>
      <offer id="89"><name>Билет в бассейн «Центр синхронного плавания», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/89.jpg</picture></offer>
      <offer id="20"><name>Билет в бассейн «Коломенский», Москва</name><picture>https://basseiny.online/attachments/yandex-feed/20.jpg</picture></offer>
      <offer id="21"><name>Билет в бассейн на Дмитровской, Москва, м. Дмитровская</name><picture>https://basseiny.online/attachments/yandex-feed/21.jpg</picture></offer>
      <offer id="117"><name>Билет в бассейн «Малаховка», Малаховка</name><picture>https://basseiny.online/attachments/yandex-feed/117.jpg</picture></offer>
    `
    const index = parseYandexFeed(xml)
    expect(feedOfferTitle('Билет в бассейн на Степанова, Тула')).toBe('Степанова')
    expect(photoMatchKey('Косино 50м')).toBe('косино 50м')
    expect(lookupFeedPicture('Чайка', index)).toBe('https://basseiny.online/attachments/yandex-feed/3-1200x900.jpg')
    expect(lookupFeedPicture('Косино 50м', index)).toBe('https://basseiny.online/attachments/yandex-feed/64.jpg')
    expect(lookupFeedPicture('Степанова г.Тула', index)).toBe('https://basseiny.online/attachments/yandex-feed/144.jpg')
    expect(lookupFeedPicture('Аграрный Университет', index)).toBe('https://basseiny.online/attachments/yandex-feed/104.jpg')
    expect(lookupFeedPicture('Олимп центр синхр плав', index)).toBe('https://basseiny.online/attachments/yandex-feed/89.jpg')
    expect(lookupFeedPicture('СК Коломенский', index)).toBe('https://basseiny.online/attachments/yandex-feed/20.jpg')
    expect(lookupFeedPicture('ФОК бассейн на Дмитровской', index)).toBe('https://basseiny.online/attachments/yandex-feed/21.jpg')
    expect(lookupFeedPicture('Малаховка МГАФК', index)).toBe('https://basseiny.online/attachments/yandex-feed/117.jpg')
    expect(lookupFeedPicture('Тест', index)).toBeNull()
    expect(partnerPhoto('Формула воды — открытый 25 м № 9')).toBe('/pool-photos/formulavody9.jpg')
    expect(partnerPhoto('Формула воды — открытый 50 м № 8')).toBe('/pool-photos/formulavody8.jpg')
    expect(isClosedPool('Лужники 25')).toBe(true)
    expect(isClosedPool('Лужники')).toBe(false)
    expect(isTestPool('Тест')).toBe(true)
    expect(isTestPool('Бассейн тест')).toBe(true)
    expect(isTestPool('Чайка')).toBe(false)
  })

  it('собирает запись и отмену', () => {
    const created = buildRecordBody({
      recordState: 0,
      code: 'abc',
      fullName: 'Савелий',
      phone: '79990000028',
      email: 'a@b.c',
      sessionStart: '2026-12-01 10:00:00',
      adults: 1,
      kids: 0,
    })
    expect(created.surname).toBe('Клиент')
    expect(created.recordId).toBeUndefined()
    expect(parseRecordId('412606')).toBe('412606')
    expect(parseRecordId(412606)).toBe('412606')
    const cancelled = buildRecordBody({ ...created, recordState: 1, recordId: '412606', fullName: 'Савелий', adults: 1, kids: 0, sessionStart: created.time })
    expect(cancelled.recordState).toBe(1)
    expect(cancelled.recordId).toBe('412606')
  })
})

describe('basseiny record and refund', () => {
  const prev = {
    enabled: process.env.BASSEINY_RECORD_ENABLED,
    token: process.env.BASSEINY_API_TOKEN,
    shop: process.env.YOOKASSA_SHOP_ID,
    secret: process.env.YOOKASSA_SECRET_KEY,
  }

  afterEach(() => {
    vi.unstubAllGlobals()
    if (prev.enabled === undefined) delete process.env.BASSEINY_RECORD_ENABLED
    else process.env.BASSEINY_RECORD_ENABLED = prev.enabled
    if (prev.token === undefined) delete process.env.BASSEINY_API_TOKEN
    else process.env.BASSEINY_API_TOKEN = prev.token
    if (prev.shop === undefined) delete process.env.YOOKASSA_SHOP_ID
    else process.env.YOOKASSA_SHOP_ID = prev.shop
    if (prev.secret === undefined) delete process.env.YOOKASSA_SECRET_KEY
    else process.env.YOOKASSA_SECRET_KEY = prev.secret
  })

  function bookingRow(meta) {
    return {
      id: 39,
      user_id: 7,
      payment_status: 'succeeded',
      yookassa_payment_id: 'pay-1',
      price: 650,
      user_name: 'Савелий',
      user_phone: '+79990000028',
      user_email: 'a@b.c',
      partner_meta: meta,
    }
  }

  it('skips partner /record when BASSEINY_RECORD_ENABLED is off', async () => {
    process.env.BASSEINY_RECORD_ENABLED = 'false'
    process.env.BASSEINY_API_TOKEN = 'token'
    const saved = []
    const pool = {
      query: async (sql, params) => {
        if (String(sql).includes('ALTER TABLE')) return { rows: [] }
        if (String(sql).includes('FROM bookings b JOIN users')) {
          return { rows: [bookingRow({ partner: 'basseiny', code: 'abc', sessionStart: '2026-12-22 11:00:00', adults: 1, kids: 0, resId: null })] }
        }
        if (String(sql).includes('UPDATE bookings SET partner_meta')) {
          saved.push(JSON.parse(params[1]))
          return { rows: [] }
        }
        return { rows: [] }
      },
    }
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const result = await recordPaidBooking(pool, 39)
    expect(result).toEqual({ skipped: true, reason: 'record_disabled' })
    expect(saved[0].recordStatus).toBe('test_skipped')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('records and cancels a paid pool booking when the flag is on', async () => {
    process.env.BASSEINY_RECORD_ENABLED = 'true'
    process.env.BASSEINY_API_TOKEN = 'token'
    const meta = { partner: 'basseiny', code: 'abc', sessionStart: '2026-12-22 11:00:00', adults: 1, kids: 0, resId: null }
    const saved = []
    const pool = {
      query: async (sql, params) => {
        if (String(sql).includes('ALTER TABLE')) return { rows: [] }
        if (String(sql).includes('FROM bookings b JOIN users')) return { rows: [bookingRow(meta)] }
        if (String(sql).includes('SELECT status, user_id, partner_meta')) {
          return { rows: [{ status: 'upcoming', user_id: 7, partner_meta: saved.at(-1) || meta }] }
        }
        if (String(sql).includes('SELECT name, phone, email FROM users')) {
          return { rows: [{ name: 'Савелий', phone: '+79990000028', email: 'a@b.c' }] }
        }
        if (String(sql).includes('UPDATE bookings SET partner_meta')) {
          saved.push(JSON.parse(params[1]))
          return { rows: [] }
        }
        return { rows: [] }
      },
    }
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, opts) => {
      const body = JSON.parse(opts.body)
      calls.push({ url: String(url), body })
      if (String(url).endsWith('/record/') && body.recordState === 0) {
        return { ok: true, text: async () => '412606' }
      }
      if (String(url).endsWith('/getstatus/')) {
        return { ok: true, text: async () => JSON.stringify({ state: 0 }) }
      }
      if (String(url).endsWith('/record/') && body.recordState === 1) {
        return { ok: true, text: async () => 'ok' }
      }
      return { ok: false, status: 500, text: async () => 'no' }
    }))

    const recorded = await recordPaidBooking(pool, 39)
    expect(recorded).toEqual({ ok: true, resId: '412606' })
    expect(saved[0].recordStatus).toBe('recorded')
    expect(calls[0].body.recordState).toBe(0)

    const cancelled = await cancelBasseinyRecord(pool, {
      id: 39,
      user_id: 7,
      partner_meta: { ...meta, resId: '412606', recordStatus: 'recorded' },
    })
    expect(cancelled).toEqual({ ok: true })
    expect(calls.some((call) => call.body.recordState === 1 && call.body.recordId === '412606')).toBe(true)
    expect(saved.at(-1).recordStatus).toBe('cancelled')
  })

  it('refunds a paid booking and stores payment_status refunded', async () => {
    process.env.YOOKASSA_SHOP_ID = 'shop'
    process.env.YOOKASSA_SECRET_KEY = 'test_secret'
    const updates = []
    const pool = {
      query: async (sql, params) => {
        updates.push({ sql: String(sql), params })
        return { rows: [] }
      },
    }
    vi.stubGlobal('fetch', vi.fn(async (url, opts) => {
      expect(String(url)).toContain('/v3/refunds')
      expect(opts.headers['Idempotence-Key']).toBe('basseiny-refund-39')
      return { ok: true, json: async () => ({ id: 'refund-1' }) }
    }))
    const result = await refundPaidBooking({
      id: 39,
      price: 650,
      payment_status: 'succeeded',
      yookassa_payment_id: 'pay-1',
      partner_meta: { partner: 'basseiny', resId: null },
    }, pool)
    expect(result).toEqual({ ok: true, refundId: 'refund-1' })
    expect(updates.some((item) => item.sql.includes("payment_status = 'refunded'"))).toBe(true)
  })

  it('marks refunded when YooKassa already refunded the payment', async () => {
    process.env.YOOKASSA_SHOP_ID = 'shop'
    process.env.YOOKASSA_SECRET_KEY = 'test_secret'
    const updates = []
    const pool = {
      query: async (sql, params) => {
        updates.push({ sql: String(sql), params })
        return { rows: [] }
      },
    }
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (String(url).includes('/v3/refunds')) {
        return { ok: false, status: 400, json: async () => ({ description: 'already refunded' }) }
      }
      return { ok: true, json: async () => ({ refunded_amount: { value: '650.00' } }) }
    }))
    const result = await refundPaidBooking({
      id: 39,
      price: 650,
      payment_status: 'succeeded',
      yookassa_payment_id: 'pay-1',
      partner_meta: { partner: 'basseiny' },
    }, pool)
    expect(result.ok).toBe(true)
    expect(updates.some((item) => item.sql.includes("payment_status = 'refunded'"))).toBe(true)
  })

  it('stores refunded when the cancel hook passes the pool first', async () => {
    process.env.YOOKASSA_SHOP_ID = 'shop'
    process.env.YOOKASSA_SECRET_KEY = 'test_secret'
    const updates = []
    const pool = {
      query: async (sql, params) => {
        updates.push({ sql: String(sql), params })
        return { rows: [] }
      },
    }
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ id: 'refund-2', status: 'succeeded' }),
    })))
    const result = await refundPaidBooking(pool, {
      id: 41,
      price: 650,
      payment_status: 'succeeded',
      yookassa_payment_id: 'pay-2',
      partner_meta: { partner: 'basseiny' },
    })
    expect(result).toEqual({ ok: true, refundId: 'refund-2' })
    expect(updates.some((item) => item.sql.includes("payment_status = 'refunded'"))).toBe(true)
  })
})
