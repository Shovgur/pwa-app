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

function bookingBody(venue) {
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
  };
}

async function createPaidBooking() {
  const user = await createUser();
  const { venue } = await createPartnerVenue({ price: 1000 });
  const created = await (await api())
    .post('/api/bookings')
    .set(bearer(user.token))
    .send(bookingBody(venue));
  expect(created.status).toBe(201);
  const pool = await db();
  const paymentId = `pay-${created.body.booking.id}`;
  await pool.query(
    `UPDATE bookings SET payment_status = 'succeeded', yookassa_payment_id = $2 WHERE id = $1`,
    [created.body.booking.id, paymentId],
  );
  return { user, booking: created.body.booking, paymentId };
}

function mockRefundShop({
  paid = '1000.00',
  refundStatus = 'succeeded',
  failRefund = false,
  refundAmount,
} = {}) {
  const state = {
    refundPosts: 0,
    refunded: '0.00',
    refunds: new Map(),
    failRefund,
    refundStatus,
  };
  globalThis.fetch = async (url, opts = {}) => {
    const href = String(url);
    const method = opts.method || 'GET';
    if (href.includes('/v3/payments/')) {
      const id = href.split('/').pop();
      return jsonResponse({
        id,
        status: 'succeeded',
        amount: { value: paid, currency: 'RUB' },
        refunded_amount: { value: state.refunded, currency: 'RUB' },
      });
    }
    if (href.endsWith('/v3/refunds') && method === 'POST') {
      state.refundPosts += 1;
      if (state.failRefund) return jsonResponse({ description: 'refund failed' }, 500);
      const body = JSON.parse(opts.body);
      const id = `rf-${state.refundPosts}`;
      const amount = refundAmount || body.amount.value;
      const refund = {
        id,
        status: state.refundStatus,
        amount: { value: amount, currency: 'RUB' },
        payment_id: body.payment_id,
      };
      state.refunds.set(id, refund);
      if (state.refundStatus === 'succeeded') {
        const next = Number(state.refunded) + Number(amount);
        state.refunded = Math.min(next, Number(paid)).toFixed(2);
      }
      return jsonResponse(refund);
    }
    if (href.includes('/v3/refunds?') || href.endsWith('/v3/refunds')) {
      return jsonResponse({ items: [...state.refunds.values()] });
    }
    if (href.includes('/v3/refunds/')) {
      const id = href.split('/').pop();
      const existing = state.refunds.get(id) || {
        id,
        status: state.refundStatus,
        amount: { value: refundAmount || paid, currency: 'RUB' },
        payment_id: 'pay',
      };
      return jsonResponse(existing);
    }
    throw new Error(`unexpected fetch ${href}`);
  };
  return state;
}

async function bookingRefundRow(bookingId) {
  const pool = await db();
  return (await pool.query(
    `SELECT payment_status, refund_status, refund_id, refunded_kopecks, price
     FROM bookings WHERE id = $1`,
    [bookingId],
  )).rows[0];
}

describe('refund idempotency', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('records a full refund once and marks the booking refunded', async () => {
    const { user, booking } = await createPaidBooking();
    const shop = mockRefundShop();
    const res = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    expect(shop.refundPosts).toBe(1);
    const row = await bookingRefundRow(booking.id);
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
    expect(Number(row.refunded_kopecks)).toBe(100000);
  });

  it('does not add the same succeeded refund twice on a repeat webhook', async () => {
    const { user, booking, paymentId } = await createPaidBooking();
    mockRefundShop();
    await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    const before = await bookingRefundRow(booking.id);
    const webhook = await (await api())
      .post('/api/payments/yookassa/webhook')
      .send({ event: 'refund.succeeded', object: { id: before.refund_id, payment_id: paymentId } });
    expect(webhook.status).toBe(200);
    const again = await (await api())
      .post('/api/payments/yookassa/webhook')
      .send({ event: 'refund.succeeded', object: { id: before.refund_id, payment_id: paymentId } });
    expect(again.status).toBe(200);
    const after = await bookingRefundRow(booking.id);
    expect(Number(after.refunded_kopecks)).toBe(100000);
    expect(after.payment_status).toBe('refunded');
    expect(after.refund_status).toBe('confirmed');
    const pool = await db();
    const ops = await pool.query(
      'SELECT refund_id, amount_kopecks FROM booking_refund_ops WHERE booking_id = $1',
      [booking.id],
    );
    expect(ops.rows).toHaveLength(1);
    expect(Number(ops.rows[0].amount_kopecks)).toBe(100000);
  });

  it('keeps one refund total when two webhooks arrive together', async () => {
    const { user, booking, paymentId } = await createPaidBooking();
    mockRefundShop();
    await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    const row = await bookingRefundRow(booking.id);
    const payload = { event: 'refund.succeeded', object: { id: row.refund_id, payment_id: paymentId } };
    const [first, second] = await Promise.all([
      (await api()).post('/api/payments/yookassa/webhook').send(payload),
      (await api()).post('/api/payments/yookassa/webhook').send(payload),
    ]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const after = await bookingRefundRow(booking.id);
    expect(Number(after.refunded_kopecks)).toBe(100000);
    const pool = await db();
    const ops = await pool.query('SELECT refund_id FROM booking_refund_ops WHERE booking_id = $1', [booking.id]);
    expect(ops.rows).toHaveLength(1);
  });

  it('does not create a second refund operation on repeat cancel', async () => {
    const { user, booking } = await createPaidBooking();
    const shop = mockRefundShop();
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
    expect(shop.refundPosts).toBe(1);
    const after = await bookingRefundRow(booking.id);
    expect(Number(after.refunded_kopecks)).toBe(100000);
  });

  it('keeps payment succeeded when YooKassa refund fails, then retries once', async () => {
    const { user, booking } = await createPaidBooking();
    const shop = mockRefundShop({ failRefund: true });
    const failed = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(failed.status).toBe(200);
    let row = await bookingRefundRow(booking.id);
    expect(row.refund_status).toBe('error');
    expect(row.payment_status).toBe('succeeded');
    expect(Number(row.refunded_kopecks) || 0).toBe(0);

    shop.failRefund = false;
    const pool = await db();
    await pool.query(`UPDATE bookings SET refund_retry_at = NOW() - INTERVAL '1 second' WHERE id = $1`, [booking.id]);
    const { retryPendingRefunds } = await import('../src/bookingRefunds.js');
    await retryPendingRefunds(pool);
    row = await bookingRefundRow(booking.id);
    expect(shop.refundPosts).toBe(2);
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
    expect(Number(row.refunded_kopecks)).toBe(100000);
  });

  it('accounts for a partial refund without marking the payment fully refunded', async () => {
    const { booking, paymentId } = await createPaidBooking();
    const shop = mockRefundShop({ refundAmount: '400.00' });
    shop.refunds.set('rf-partial', {
      id: 'rf-partial',
      status: 'succeeded',
      amount: { value: '400.00', currency: 'RUB' },
      payment_id: paymentId,
    });
    shop.refunded = '400.00';
    const webhook = await (await api())
      .post('/api/payments/yookassa/webhook')
      .send({ event: 'refund.succeeded', object: { id: 'rf-partial', payment_id: paymentId } });
    expect(webhook.status).toBe(200);
    const row = await bookingRefundRow(booking.id);
    expect(Number(row.refunded_kopecks)).toBe(40000);
    expect(row.payment_status).toBe('succeeded');
    expect(row.refund_status).not.toBe('confirmed');
  });

  it('does not let the stored refunded sum exceed the paid amount', async () => {
    const { user, booking, paymentId } = await createPaidBooking();
    mockRefundShop();
    await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    const pool = await db();
    await pool.query('UPDATE bookings SET refunded_kopecks = 100000 WHERE id = $1', [booking.id]);
    await (await api())
      .post('/api/payments/yookassa/webhook')
      .send({ event: 'refund.succeeded', object: { id: (await bookingRefundRow(booking.id)).refund_id, payment_id: paymentId } });
    const row = await bookingRefundRow(booking.id);
    expect(Number(row.refunded_kopecks)).toBeLessThanOrEqual(100000);
  });

  it('records an already completed YooKassa refund by unique refund id', async () => {
    const { user, booking, paymentId } = await createPaidBooking();
    const shop = mockRefundShop();
    shop.refunded = '1000.00';
    shop.refunds.set('rf-existing', {
      id: 'rf-existing',
      status: 'succeeded',
      amount: { value: '1000.00', currency: 'RUB' },
      payment_id: paymentId,
    });
    const res = await (await api())
      .patch(`/api/bookings/${booking.id}/cancel`)
      .set(bearer(user.token))
      .send({ reason: 'Планы изменились', reasonCode: 'plans_changed' });
    expect(res.status).toBe(200);
    expect(shop.refundPosts).toBe(0);
    const row = await bookingRefundRow(booking.id);
    expect(row.refund_status).toBe('confirmed');
    expect(row.payment_status).toBe('refunded');
    expect(Number(row.refunded_kopecks)).toBe(100000);
    const pool = await db();
    const ops = await pool.query(
      'SELECT refund_id, amount_kopecks FROM booking_refund_ops WHERE booking_id = $1',
      [booking.id],
    );
    expect(ops.rows).toHaveLength(1);
    expect(ops.rows[0].refund_id).toBe('rf-existing');
  });

  it('creates a booking_id index for refund operations', async () => {
    const pool = await db();
    const { ensureRefundColumns } = await import('../src/bookingRefunds.js');
    await ensureRefundColumns(pool);
    const found = await pool.query(
      `SELECT 1 FROM pg_indexes
       WHERE schemaname = 'public' AND indexname = 'idx_refund_ops_booking'`,
    );
    expect(found.rows.length).toBe(1);
  });

  it('refunds a late payment on status check after the booking was cancelled', async () => {
    const user = await createUser();
    const { venue } = await createPartnerVenue({ price: 1000 });
    const created = await (await api())
      .post('/api/bookings')
      .set(bearer(user.token))
      .send(bookingBody(venue));
    expect(created.status).toBe(201);
    const pool = await db();
    const paymentId = `pay-late-${created.body.booking.id}`;
    await pool.query(
      `UPDATE bookings
       SET status = 'cancelled', payment_status = 'pending', yookassa_payment_id = $2
       WHERE id = $1`,
      [created.body.booking.id, paymentId],
    );
    mockRefundShop();
    const status = await (await api())
      .get(`/api/payments/yookassa/status?bookingId=${created.body.booking.id}`)
      .set(bearer(user.token));
    expect(status.status).toBe(200);
    const row = await bookingRefundRow(created.body.booking.id);
    expect(row.payment_status).toBe('refunded');
    expect(row.refund_status).toBe('confirmed');
    expect(Number(row.refunded_kopecks)).toBe(100000);
  });
});
