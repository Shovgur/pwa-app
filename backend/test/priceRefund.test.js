import { beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  bearer,
  createPartnerVenue,
  createUser,
  db,
  futureDate,
  jsonResponse,
  resetDb,
} from './helpers.js';

function bookingBody(venue, extra = {}) {
  return {
    venueRef: `partner:${venue.id}`,
    venueName: venue.name,
    venueKind: 'sport',
    date: futureDate(),
    time: '10:00',
    durationMinutes: 60,
    price: 1000,
    paymentMethod: 'online',
    guests: 1,
    ...extra,
  };
}

async function markPaid(bookingId, paymentId = `pay-${bookingId}`) {
  const pool = await db();
  await pool.query(
    `UPDATE bookings
     SET payment_status = 'succeeded', yookassa_payment_id = $2
     WHERE id = $1`,
    [bookingId, paymentId],
  );
  return paymentId;
}

function mockYookassa({ refundStatus = 'succeeded', failRefund = false, paid = '1000.00' } = {}) {
  const calls = { refundPosts: 0, paymentGets: 0 };
  globalThis.fetch = async (url, opts = {}) => {
    const href = String(url);
    if (href.includes('/v3/payments/')) {
      calls.paymentGets += 1;
      return jsonResponse({
        id: href.split('/').pop(),
        status: 'succeeded',
        amount: { value: paid, currency: 'RUB' },
        refunded_amount: { value: '0.00', currency: 'RUB' },
      });
    }
    if (href.endsWith('/v3/refunds') && (opts.method || 'GET') === 'POST') {
      calls.refundPosts += 1;
      if (failRefund) return jsonResponse({ description: 'refund failed' }, 500);
      const body = JSON.parse(opts.body);
      return jsonResponse({
        id: `rf-${calls.refundPosts}`,
        status: refundStatus,
        amount: body.amount,
        payment_id: body.payment_id,
      });
    }
    if (href.includes('/v3/refunds/')) {
      return jsonResponse({
        id: href.split('/').pop(),
        status: refundStatus,
        amount: { value: paid, currency: 'RUB' },
        payment_id: 'pay',
      });
    }
    throw new Error(`unexpected fetch ${href}`);
  };
  return calls;
}

describe('server booking price', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('stores the tariff for one tennis slot and ignores a matching client price', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1000 });
    const res = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue, { price: 1000, durationMinutes: 60 }));
    expect(res.status).toBe(201);
    expect(res.body.booking.price).toBe(1000);
    expect(res.body.booking.durationMinutes).toBe(60);
  });

  it('prices several consecutive slots from the venue tariff', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1000 });
    const res = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue, {
        price: 2000,
        durationMinutes: 120,
        slots: ['10:00', '11:00'],
      }));
    expect(res.status).toBe(201);
    expect(res.body.booking.price).toBe(2000);
    expect(res.body.booking.durationMinutes).toBe(120);
  });

  it('uses different interval prices across the selected slots', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1000 });
    const pool = await db();
    await pool.query(
      `INSERT INTO partner_venue_time_prices (venue_id, label, time_from, time_to, price_per_hour)
       VALUES ($1, 'утро', '08:00', '12:00', 1000), ($1, 'день', '12:00', '18:00', 2000)`,
      [venue.id],
    );
    const res = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue, {
        time: '11:00',
        durationMinutes: 120,
        slots: ['11:00', '12:00'],
        price: 3000,
      }));
    expect(res.status).toBe(201);
    expect(res.body.booking.price).toBe(3000);
  });

  it('rejects a client-changed price until the client confirms the server amount', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1500 });
    const first = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue, { price: 100 }));
    expect(first.status).toBe(409);
    expect(first.body.code).toBe('PRICE_CHANGED');
    expect(first.body.price).toBe(1500);

    const confirmed = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue, { price: 1500, priceConfirmed: true }));
    expect(confirmed.status).toBe(201);
    expect(confirmed.body.booking.price).toBe(1500);
  });

  it('uses the confirmed pool session price from the partner API', async () => {
    process.env.BASSEINY_API_TOKEN = 'test-token';
    const user = await createUser();
    const code = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const day = futureDate();
    const start = `${day} 10:00:00`;
    globalThis.fetch = async (url, opts = {}) => {
      const href = String(url);
      if (href.includes('yandex-feed.xml')) {
        return { ok: true, status: 200, text: async () => '<xml></xml>', json: async () => ({}) };
      }
      if (href.includes('/sport-complexes/')) {
        return jsonResponse([{ code, name: 'Арбат', adres: 'Москва', duration: 45 }]);
      }
      if (href.includes('/schedule/')) {
        return jsonResponse([{ start, finish: `${day} 10:45:00`, places: 8, price: 650, price_kid: 400, sex: '2' }]);
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    const mismatch = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send({
        venueRef: `basseiny:${code}`,
        venueName: 'Бассейн',
        venueKind: 'pool',
        date: day,
        time: '10:00',
        durationMinutes: 45,
        price: 1,
        paymentMethod: 'online',
        adults: 2,
        kids: 1,
        sessionStart: start,
      });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.price).toBe(1700);

    const created = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send({
        venueRef: `basseiny:${code}`,
        venueName: 'Бассейн',
        venueKind: 'pool',
        date: day,
        time: '10:00',
        durationMinutes: 45,
        price: 1700,
        priceConfirmed: true,
        paymentMethod: 'online',
        adults: 2,
        kids: 1,
        sessionStart: start,
      });
    expect(created.status).toBe(201);
    expect(created.body.booking.price).toBe(1700);
    expect(created.body.booking.durationMinutes).toBe(45);
  });

  it('does not store a client price when the venue tariff cannot be calculated', async () => {
    const user = await createUser();
    const res = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send({
        venueRef: 'mock:loft:loft-sunset',
        venueName: 'Loft Sunset',
        venueKind: 'loft',
        date: futureDate(),
        time: '20:00',
        durationMinutes: 120,
        price: 1,
        paymentMethod: 'online',
      });
    expect(res.status).toBe(400);
  });

  it('uses the confirmed poker entry fee from the partner API', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ kind: 'poker', sportType: null, price: 0, name: 'Club' });
    const pool = await db();
    const clubId = '11111111-1111-1111-1111-111111111111';
    const tournamentId = '22222222-2222-2222-2222-222222222222';
    await pool.query('UPDATE partner_venues SET external_ref = $2 WHERE id = $1', [venue.id, clubId]);
    globalThis.fetch = async (url) => {
      const href = String(url);
      if (href.includes('/clubs')) {
        return jsonResponse({ clubs: [{ id: clubId, name: 'Club', address: 'Москва' }] });
      }
      if (href.includes('/tournaments')) {
        return jsonResponse({
          tournaments: [{
            id: tournamentId,
            club_id: clubId,
            name: 'Sunday',
            start_time: `${futureDate()}T18:00:00+03:00`,
            registration_end: `${futureDate(10)}T18:00:00+03:00`,
            status: 'registration_open',
            entry_fee: 2500,
            max_participants: 20,
            registered: 1,
          }],
        });
      }
      throw new Error(`unexpected fetch ${href}`);
    };
    const res = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send({
        venueRef: `poker:${tournamentId}`,
        venueName: 'Club',
        venueKind: 'poker',
        date: futureDate(),
        time: '18:00',
        durationMinutes: 60,
        price: 2500,
        paymentMethod: 'online',
      });
    expect(res.status).toBe(201);
    expect(res.body.booking.price).toBe(2500);
  });
});

describe('refunds', () => {
  beforeEach(async () => {
    await resetDb();
  });

  async function createPaidSportBooking() {
    const user = await createUser();
    const { venue, token } = await createPartnerVenue({ price: 1000 });
    const created = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue));
    expect(created.status).toBe(201);
    const paymentId = await markPaid(created.body.booking.id);
    return { user, venue, partnerToken: token, booking: created.body.booking, paymentId };
  }

  it('refunds a paid ordinary booking that has no partner_meta', async () => {
    const { user, booking } = await createPaidSportBooking();
    const calls = mockYookassa({ paid: '1000.00' });
    const res = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    expect(calls.paymentGets).toBeGreaterThan(0);
    expect(calls.refundPosts).toBe(1);
    const pool = await db();
    const row = (await pool.query('SELECT payment_status, refund_status, partner_meta FROM bookings WHERE id = $1', [booking.id])).rows[0];
    expect(row.partner_meta).toBeNull();
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
    const crm = (await pool.query('SELECT refund_status, paid_amount, status FROM partner_bookings WHERE code = $1', [booking.code])).rows[0];
    expect(crm.status).toBe('cancelled');
    expect(crm.refund_status).toBe('confirmed');
    expect(Number(crm.paid_amount)).toBe(0);
  });

  it('does not call YooKassa for a cash booking paid at the venue', async () => {
    const user = await createUser();
    const pool = await db();
    const inserted = await pool.query(
      `INSERT INTO bookings (user_id, venue_ref, venue_name, venue_kind, booking_date, booking_time, duration_minutes, price, status, payment_method, code, payment_status)
       VALUES ($1, 'partner:cash', 'Корт', 'sport', $2, '10:00', 60, 1000, 'upcoming', 'cash', 'BG-CASH1', 'none')
       RETURNING *`,
      [user.id, futureDate()],
    );
    let refundPosts = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('yookassa')) refundPosts += 1;
      throw new Error(`unexpected fetch ${url}`);
    };
    const res = await (await api())
      .patch(`/api/bookings/${inserted.rows[0].id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    expect(refundPosts).toBe(0);
    const row = (await pool.query('SELECT payment_status, refund_status FROM bookings WHERE id = $1', [inserted.rows[0].id])).rows[0];
    expect(row.payment_status).not.toBe('refunded');
    expect(row.refund_status).toBeNull();
  });

  it('does not call YooKassa for an unpaid booking', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1000 });
    const created = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue));
    let refundPosts = 0;
    globalThis.fetch = async (url) => {
      if (String(url).includes('/v3/refunds')) refundPosts += 1;
      throw new Error(`unexpected fetch ${url}`);
    };
    const res = await (await api())
      .patch(`/api/bookings/${created.body.booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    expect(refundPosts).toBe(0);
    const pool = await db();
    const row = (await pool.query('SELECT payment_status, refund_status FROM bookings WHERE id = $1', [created.body.booking.id])).rows[0];
    expect(row.payment_status).not.toBe('refunded');
    expect(row.refund_status).toBeNull();
  });

  it('refunds a paid pool booking', async () => {
    const user = await createUser();
    const pool = await db();
    const inserted = await pool.query(
      `INSERT INTO bookings (user_id, venue_ref, venue_name, venue_kind, booking_date, booking_time, duration_minutes, price, status, payment_method, code, payment_status, yookassa_payment_id, partner_meta)
       VALUES ($1, 'basseiny:pool', 'Бассейн', 'pool', $2, '10:00', 45, 650, 'upcoming', 'online', 'BG-POOL1', 'succeeded', 'pay-pool', '{"partner":"basseiny"}')
       RETURNING *`,
      [user.id, futureDate()],
    );
    mockYookassa({ paid: '650.00' });
    const res = await (await api())
      .patch(`/api/bookings/${inserted.rows[0].id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    const row = (await pool.query('SELECT payment_status, refund_status FROM bookings WHERE id = $1', [inserted.rows[0].id])).rows[0];
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
  });

  it('refunds a paid poker booking on client cancel', async () => {
    const user = await createUser();
    const pool = await db();
    const inserted = await pool.query(
      `INSERT INTO bookings (user_id, venue_ref, venue_name, venue_kind, booking_date, booking_time, duration_minutes, price, status, payment_method, code, payment_status, yookassa_payment_id, partner_meta)
       VALUES ($1, 'poker:t1', 'Клуб', 'poker', $2, '18:00', 60, 2500, 'upcoming', 'online', 'BG-POKER1', 'succeeded', 'pay-poker', '{"partner":"friendlypoker"}')
       RETURNING *`,
      [user.id, futureDate()],
    );
    mockYookassa({ paid: '2500.00' });
    const res = await (await api())
      .patch(`/api/bookings/${inserted.rows[0].id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    const row = (await pool.query('SELECT refund_status, payment_status FROM bookings WHERE id = $1', [inserted.rows[0].id])).rows[0];
    expect(row.refund_status).toBe('confirmed');
  });

  it('refunds when the partner cancels a paid booking', async () => {
    const { partnerToken, booking } = await createPaidSportBooking();
    const pool = await db();
    const crm = (await pool.query('SELECT id FROM partner_bookings WHERE code = $1', [booking.code])).rows[0];
    await pool.query(`UPDATE partner_bookings SET status = 'paid' WHERE id = $1`, [crm.id]);
    mockYookassa({ paid: '1000.00' });
    const res = await (await api())
      .patch(`/api/partner/bookings/${crm.id}/status`)
      .set(bearer(partnerToken))
      .send({ status: 'cancelled' });
    expect(res.status).toBe(200);
    const row = (await pool.query('SELECT refund_status, payment_status, status FROM bookings WHERE id = $1', [booking.id])).rows[0];
    expect(row.status).toBe('cancelled');
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
  });

  it('does not double-refund on a repeated cancel', async () => {
    const { user, booking } = await createPaidSportBooking();
    const calls = mockYookassa({ paid: '1000.00' });
    const first = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(first.status).toBe(200);
    const second = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(second.status).toBe(200);
    expect(calls.refundPosts).toBe(1);
  });

  it('refunds a late payment after the hold expired', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1000 });
    const created = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue));
    const pool = await db();
    await pool.query(
      `UPDATE bookings SET status = 'cancelled', payment_status = 'pending', yookassa_payment_id = 'pay-late' WHERE id = $1`,
      [created.body.booking.id],
    );
    mockYookassa({ paid: '1000.00' });
    const webhook = await (await api())
      .post('/api/payments/yookassa/webhook')
      .send({ event: 'payment.succeeded', object: { id: 'pay-late' } });
    expect(webhook.status).toBe(200);
    const row = (await pool.query('SELECT status, refund_status, payment_status FROM bookings WHERE id = $1', [created.body.booking.id])).rows[0];
    expect(row.status).toBe('cancelled');
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
  });

  it('keeps refund_status error and does not mark money refunded when YooKassa fails', async () => {
    const { user, booking } = await createPaidSportBooking();
    mockYookassa({ failRefund: true, paid: '1000.00' });
    const res = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    const pool = await db();
    const row = (await pool.query('SELECT payment_status, refund_status FROM bookings WHERE id = $1', [booking.id])).rows[0];
    expect(row.refund_status).toBe('error');
    expect(row.payment_status).toBe('succeeded');
  });

  it('keeps an unfinished YooKassa refund in processing', async () => {
    const { user, booking } = await createPaidSportBooking();
    mockYookassa({ refundStatus: 'pending', paid: '1000.00' });
    const res = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    const pool = await db();
    const row = (await pool.query('SELECT payment_status, refund_status FROM bookings WHERE id = $1', [booking.id])).rows[0];
    expect(row.refund_status).toBe('processing');
    expect(row.payment_status).toBe('succeeded');
  });
});
