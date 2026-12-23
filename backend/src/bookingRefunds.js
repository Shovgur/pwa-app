import fs from 'fs';
import path from 'path';
import { kopecksToYooAmount, toKopecks } from './money.js';

export const REFUND_REQUESTED = 'requested';
export const REFUND_PROCESSING = 'processing';
export const REFUND_CONFIRMED = 'confirmed';
export const REFUND_ERROR = 'error';

const RETRY_MS = 60_000;

function yookassaConfigured() {
  return Boolean(process.env.YOOKASSA_SHOP_ID && process.env.YOOKASSA_SECRET_KEY);
}

function authHeader() {
  const raw = `${process.env.YOOKASSA_SHOP_ID}:${process.env.YOOKASSA_SECRET_KEY}`;
  return `Basic ${Buffer.from(raw).toString('base64')}`;
}

async function yookassaRequest(pathname, { method = 'GET', body, idempotenceKey } = {}) {
  const headers = {
    Authorization: authHeader(),
    'Content-Type': 'application/json',
  };
  if (idempotenceKey) headers['Idempotence-Key'] = idempotenceKey;
  const res = await fetch(`https://api.yookassa.ru/v3${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.description || data?.message || `YooKassa ${res.status}`);
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data;
}

async function columnExists(pool, table, column) {
  const found = await pool.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column],
  );
  return found.rows.length > 0;
}

async function addColumnIfMissing(pool, table, column, definition) {
  if (await columnExists(pool, table, column)) return;
  try {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${definition}`);
  } catch (err) {
    if (await columnExists(pool, table, column)) return;
    throw err;
  }
}

export async function ensureRefundColumns(pool) {
  await addColumnIfMissing(pool, 'bookings', 'refund_status', 'VARCHAR(32)');
  await addColumnIfMissing(pool, 'bookings', 'refund_id', 'VARCHAR(64)');
  await addColumnIfMissing(pool, 'bookings', 'refund_amount_kopecks', 'INTEGER');
  await addColumnIfMissing(pool, 'bookings', 'refunded_kopecks', 'INTEGER DEFAULT 0');
  await addColumnIfMissing(pool, 'bookings', 'refund_error', 'TEXT');
  await addColumnIfMissing(pool, 'bookings', 'refund_retry_at', 'TIMESTAMPTZ');
  await addColumnIfMissing(pool, 'bookings', 'refund_idempotence_key', 'VARCHAR(80)');
  await addColumnIfMissing(pool, 'partner_bookings', 'refund_status', 'VARCHAR(32)');
  await ensureRefundOpsTable(pool);
}

async function tableExists(pool, table) {
  const found = await pool.query(
    `SELECT 1 FROM information_schema.tables
     WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return found.rows.length > 0;
}

async function indexExists(pool, indexName) {
  const found = await pool.query(
    `SELECT 1 FROM pg_indexes
     WHERE schemaname = 'public' AND indexname = $1`,
    [indexName],
  );
  return found.rows.length > 0;
}

async function ensureRefundOpsIndex(pool) {
  if (await indexExists(pool, 'idx_refund_ops_booking')) return;
  try {
    await pool.query(
      'CREATE INDEX IF NOT EXISTS idx_refund_ops_booking ON booking_refund_ops (booking_id)',
    );
  } catch (err) {
    if (await indexExists(pool, 'idx_refund_ops_booking')) return;
    throw err;
  }
}

async function ensureRefundOpsTable(pool) {
  if (!(await tableExists(pool, 'booking_refund_ops'))) {
    try {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS booking_refund_ops (
          refund_id VARCHAR(64) PRIMARY KEY,
          booking_id INTEGER NOT NULL,
          payment_id VARCHAR(64) NOT NULL,
          amount_kopecks INTEGER NOT NULL,
          status VARCHAR(32) NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    } catch (err) {
      if (!(await tableExists(pool, 'booking_refund_ops'))) throw err;
    }
  }
  await ensureRefundOpsIndex(pool);
}

function operatorLogPath() {
  return process.env.REFUND_OPERATOR_LOG
    || path.join(process.cwd(), 'logs', 'refund-operator.log');
}

export async function notifyRefundOperator(text) {
  const line = `${new Date().toISOString()} ${text}\n`;
  try {
    const file = operatorLogPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, line);
  } catch (err) {
    console.error('refund operator log', err && err.message ? err.message : err);
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.BASSEINY_ALERT_CHAT_ID;
  const stageSafe = process.env.STAGE_SAFE_NOTIFY === '1' || !token;
  if (stageSafe || !chat) {
    console.error('REFUND_OPERATOR', text);
    return { sent: false, recorded: true };
  }
  const base = String(process.env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/$/, '');
  try {
    await fetch(`${base}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: String(text).slice(0, 3500) }),
      signal: AbortSignal.timeout(8000),
    });
    return { sent: true, recorded: true };
  } catch (err) {
    console.error('refund operator telegram', err && err.message ? err.message : err);
    return { sent: false, recorded: true };
  }
}

function isCashAtVenue(row) {
  return String(row.payment_method || '') === 'cash';
}

function isOnlinePaidCandidate(row) {
  if (!row) return false;
  if (isCashAtVenue(row)) return false;
  if (!row.yookassa_payment_id) return false;
  const status = row.payment_status || 'none';
  return status === 'succeeded' || status === 'refunded' || row.refund_status === REFUND_PROCESSING
    || row.refund_status === REFUND_ERROR || row.refund_status === REFUND_REQUESTED;
}

async function saveRefundState(pool, bookingId, patch) {
  await pool.query(
    `UPDATE bookings SET
        refund_status = CASE WHEN $10::boolean THEN NULL ELSE COALESCE($2, refund_status) END,
        refund_id = COALESCE($3, refund_id),
        refund_amount_kopecks = COALESCE($4, refund_amount_kopecks),
        refunded_kopecks = COALESCE($5, refunded_kopecks),
        refund_error = $6,
        refund_retry_at = $7,
        refund_idempotence_key = COALESCE($8, refund_idempotence_key),
        payment_status = CASE WHEN $9::text IS NULL THEN payment_status ELSE $9 END
     WHERE id = $1`,
    [
      bookingId,
      patch.refundStatus || null,
      patch.refundId || null,
      patch.refundAmountKopecks ?? null,
      patch.refundedKopecks ?? null,
      patch.refundError === undefined ? null : patch.refundError,
      patch.refundRetryAt || null,
      patch.idempotenceKey || null,
      patch.paymentStatus || null,
      Boolean(patch.clearRefundStatus),
    ],
  );
  if (patch.refundStatus) {
    await pool.query(
      `UPDATE partner_bookings SET refund_status = $2
       WHERE code = (SELECT code FROM bookings WHERE id = $1)`,
      [bookingId, patch.refundStatus],
    );
  }
  if (patch.paymentStatus === 'refunded') {
    await pool.query(
      `UPDATE partner_bookings SET paid_amount = 0
       WHERE code = (SELECT code FROM bookings WHERE id = $1)`,
      [bookingId],
    );
  }
}

async function loadBooking(pool, bookingId) {
  const found = await pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
  return found.rows[0] || null;
}

/**
 * Unified refund for a paid online booking.
 * Does not mark money refunded until YooKassa confirms succeeded.
 */
export async function refundPaidBooking(rowOrPool, poolOrRow) {
  const poolFirst = Boolean(rowOrPool && typeof rowOrPool.query === 'function');
  const pool = poolFirst ? rowOrPool : poolOrRow;
  const inputRow = poolFirst ? poolOrRow : rowOrPool;
  if (!pool || !inputRow?.id) return { skipped: true };

  await ensureRefundColumns(pool);
  const client = await pool.connect();
  let row;
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [inputRow.id]);
    row = locked.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return { skipped: true };
    }
    if (row.refund_status === REFUND_CONFIRMED || row.payment_status === 'refunded') {
      await client.query('COMMIT');
      return { skipped: true, already: true, refundStatus: REFUND_CONFIRMED };
    }
    if (!isOnlinePaidCandidate(row) && row.payment_status !== 'succeeded') {
      await client.query('COMMIT');
      return { skipped: true, reason: 'unpaid_or_cash' };
    }
    if (isCashAtVenue(row) || !row.yookassa_payment_id) {
      await client.query('COMMIT');
      return { skipped: true, reason: 'unpaid_or_cash' };
    }
    await client.query(
      `UPDATE bookings SET refund_status = $2 WHERE id = $1 AND COALESCE(refund_status, '') <> $3`,
      [row.id, REFUND_REQUESTED, REFUND_CONFIRMED],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  row = await loadBooking(pool, inputRow.id);
  if (!yookassaConfigured()) {
    await saveRefundState(pool, row.id, {
      refundStatus: REFUND_ERROR,
      refundError: 'yookassa_not_configured',
      refundRetryAt: new Date(Date.now() + RETRY_MS).toISOString(),
    });
    await notifyRefundOperator(`Возврат брони #${row.id}: ЮKassa не настроена`);
    return { ok: false, refundStatus: REFUND_ERROR };
  }

  let payment;
  try {
    payment = await yookassaRequest(`/payments/${row.yookassa_payment_id}`);
  } catch (err) {
    await saveRefundState(pool, row.id, {
      refundStatus: REFUND_ERROR,
      refundError: err.message || 'payment_lookup_failed',
      refundRetryAt: new Date(Date.now() + RETRY_MS).toISOString(),
    });
    await notifyRefundOperator(`Возврат брони #${row.id}: не удалось проверить платёж`);
    return { ok: false, refundStatus: REFUND_ERROR };
  }

  if (payment.status !== 'succeeded') {
    await saveRefundState(pool, row.id, {
      clearRefundStatus: true,
      refundError: null,
      refundRetryAt: null,
    });
    return { skipped: true, reason: 'unpaid_or_cash' };
  }

  const paidKopecks = toKopecks(payment.amount?.value || row.price);
  const alreadyRefunded = payment.refunded_amount?.value
    ? toKopecks(payment.refunded_amount.value)
    : Number(row.refunded_kopecks) || 0;
  const remaining = paidKopecks - alreadyRefunded;
  if (remaining <= 0) {
    if (row.refund_id) {
      try {
        const existing = await yookassaRequest(`/refunds/${row.refund_id}`);
        return recordVerifiedRefund(pool, row.id, existing, payment);
      } catch (err) {
        console.error('refund lookup', err && err.message ? err.message : err);
      }
    }
    try {
      const listed = await yookassaRequest(
        `/refunds?payment_id=${encodeURIComponent(row.yookassa_payment_id)}`,
      );
      const items = Array.isArray(listed?.items) ? listed.items.filter((item) => item?.id) : [];
      let recorded = null;
      for (const item of items) {
        recorded = await recordVerifiedRefund(pool, row.id, item, payment);
      }
      if (recorded) return recorded;
    } catch (err) {
      console.error('refund list', err && err.message ? err.message : err);
    }
    await saveRefundState(pool, row.id, {
      refundStatus: REFUND_ERROR,
      refundError: 'refund_id_unverified',
      refundRetryAt: new Date(Date.now() + RETRY_MS).toISOString(),
    });
    await notifyRefundOperator(`Возврат брони #${row.id}: ЮKassa уже вернула оплату, но id возврата не подтверждён`);
    return { ok: false, refundStatus: REFUND_ERROR };
  }

  if (row.refund_id && row.refund_status === REFUND_PROCESSING) {
    try {
      const existing = await yookassaRequest(`/refunds/${row.refund_id}`);
      return recordVerifiedRefund(pool, row.id, existing, payment);
    } catch (err) {
      console.error('refund lookup', err && err.message ? err.message : err);
    }
  }

  const idempotenceKey = row.refund_idempotence_key || `bookingo-refund-${row.id}-a1`;
  await saveRefundState(pool, row.id, {
    refundStatus: REFUND_PROCESSING,
    refundAmountKopecks: remaining,
    idempotenceKey,
    refundError: null,
  });

  let refund;
  try {
    refund = await yookassaRequest('/refunds', {
      method: 'POST',
      idempotenceKey,
      body: {
        payment_id: row.yookassa_payment_id,
        amount: { value: kopecksToYooAmount(remaining), currency: 'RUB' },
      },
    });
  } catch (err) {
    await saveRefundState(pool, row.id, {
      refundStatus: REFUND_ERROR,
      refundError: err.message || 'refund_request_failed',
      refundRetryAt: new Date(Date.now() + RETRY_MS).toISOString(),
      idempotenceKey,
    });
    await notifyRefundOperator(`Возврат брони #${row.id}: ошибка ЮKassa, будет повтор`);
    return { ok: false, refundStatus: REFUND_ERROR };
  }

  return recordVerifiedRefund(pool, row.id, refund, payment);
}

async function recordVerifiedRefund(pool, bookingId, refund, paymentHint) {
  await ensureRefundColumns(pool);
  const refundId = refund?.id || null;
  if (!refundId) return { ok: false, reason: 'refund_unverified' };

  const paymentId = refund.payment_id || paymentHint?.id || null;
  let payment = paymentHint;
  if (paymentId) {
    payment = await yookassaRequest(`/payments/${paymentId}`);
  }
  if (!payment?.id) return { ok: false, reason: 'payment_unverified' };

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT * FROM bookings WHERE id = $1 FOR UPDATE', [bookingId]);
    const row = locked.rows[0];
    if (!row) {
      await client.query('ROLLBACK');
      return { ok: false, reason: 'booking_not_found' };
    }
    if (row.yookassa_payment_id && row.yookassa_payment_id !== payment.id) {
      await client.query('ROLLBACK');
      return { ok: false, reason: 'payment_mismatch' };
    }
    if (refund.payment_id && refund.payment_id !== payment.id) {
      await client.query('ROLLBACK');
      return { ok: false, reason: 'payment_mismatch' };
    }

    const paidKopecks = toKopecks(payment.amount?.value || row.price);
    const refundAmount = refund.amount?.value != null ? toKopecks(refund.amount.value) : 0;
    const status = String(refund.status || '');

    const upserted = await client.query(
      `INSERT INTO booking_refund_ops (refund_id, booking_id, payment_id, amount_kopecks, status)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (refund_id) DO UPDATE SET
         status = EXCLUDED.status,
         amount_kopecks = EXCLUDED.amount_kopecks,
         payment_id = EXCLUDED.payment_id,
         updated_at = NOW()
       WHERE booking_refund_ops.booking_id = EXCLUDED.booking_id
       RETURNING refund_id`,
      [refundId, row.id, payment.id, Math.max(refundAmount, 0), status || 'pending'],
    );
    if (!upserted.rows.length) {
      await client.query('ROLLBACK');
      console.error('refund booking mismatch', refundId, row.id);
      return { ok: false, reason: 'refund_booking_mismatch' };
    }

    const summed = await client.query(
      `SELECT COALESCE(SUM(amount_kopecks), 0)::int AS total
       FROM booking_refund_ops
       WHERE booking_id = $1 AND status = 'succeeded'`,
      [row.id],
    );
    const uniqueTotal = Number(summed.rows[0]?.total) || 0;
    const yooRefunded = payment.refunded_amount?.value != null
      ? toKopecks(payment.refunded_amount.value)
      : uniqueTotal;
    const refundedKopecks = Math.min(paidKopecks, Math.max(uniqueTotal, yooRefunded, 0));
    const fullyRefunded = paidKopecks > 0 && refundedKopecks >= paidKopecks;

    if (status === 'canceled') {
      const nextKey = `bookingo-refund-${row.id}-a${Date.now()}`;
      await client.query(
        `UPDATE bookings SET
            refund_status = $2,
            refund_id = $3,
            refunded_kopecks = $4,
            refund_error = $5,
            refund_retry_at = $6,
            refund_idempotence_key = $7
         WHERE id = $1`,
        [
          row.id,
          REFUND_ERROR,
          refundId,
          refundedKopecks,
          refund?.cancellation_details?.reason || 'canceled',
          new Date(Date.now() + RETRY_MS).toISOString(),
          nextKey,
        ],
      );
      await client.query('COMMIT');
      await notifyRefundOperator(`Возврат брони #${row.id}: ЮKassa отклонила возврат`);
      return { ok: false, refundId, refundStatus: REFUND_ERROR, refundedKopecks };
    }

    if (status !== 'succeeded') {
      await client.query(
        `UPDATE bookings SET
            refund_status = $2,
            refund_id = $3,
            refunded_kopecks = $4,
            refund_retry_at = $5,
            refund_error = NULL
         WHERE id = $1`,
        [
          row.id,
          REFUND_PROCESSING,
          refundId,
          refundedKopecks,
          new Date(Date.now() + RETRY_MS).toISOString(),
        ],
      );
      await client.query('COMMIT');
      return { ok: false, pending: true, refundId, refundStatus: REFUND_PROCESSING, refundedKopecks };
    }

    const nextRefundStatus = fullyRefunded ? REFUND_CONFIRMED : REFUND_PROCESSING;
    const nextPaymentStatus = fullyRefunded ? 'refunded' : row.payment_status;
    await client.query(
      `UPDATE bookings SET
          refund_status = $2,
          refund_id = $3,
          refund_amount_kopecks = $4,
          refunded_kopecks = $5,
          refund_error = NULL,
          refund_retry_at = NULL,
          payment_status = $6
       WHERE id = $1`,
      [row.id, nextRefundStatus, refundId, refundAmount, refundedKopecks, nextPaymentStatus],
    );
    await client.query(
      `UPDATE partner_bookings SET refund_status = $2
       WHERE code = (SELECT code FROM bookings WHERE id = $1)`,
      [row.id, nextRefundStatus],
    );
    if (fullyRefunded) {
      await client.query(
        `UPDATE partner_bookings SET paid_amount = 0
         WHERE code = (SELECT code FROM bookings WHERE id = $1)`,
        [row.id],
      );
      const meta = row.partner_meta && typeof row.partner_meta === 'object'
        ? { ...row.partner_meta }
        : null;
      if (meta) {
        meta.refundId = refundId;
        meta.refundStatus = 'refunded';
        await client.query('UPDATE bookings SET partner_meta = $2::jsonb WHERE id = $1', [
          row.id,
          JSON.stringify(meta),
        ]);
      }
    }
    await client.query('COMMIT');
    return {
      ok: fullyRefunded,
      pending: !fullyRefunded,
      refundId,
      refundStatus: nextRefundStatus,
      refundedKopecks,
      paidKopecks,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function applyVerifiedRefund(pool, refund) {
  if (!refund?.id) return { ok: false };
  await ensureRefundColumns(pool);
  const verified = await yookassaRequest(`/refunds/${refund.id}`);
  if (!verified?.id || !verified.payment_id) return { ok: false, reason: 'refund_unverified' };
  let found = await pool.query(
    'SELECT * FROM bookings WHERE refund_id = $1 ORDER BY id LIMIT 1',
    [verified.id],
  );
  if (!found.rows[0]) {
    found = await pool.query(
      'SELECT * FROM bookings WHERE yookassa_payment_id = $1 ORDER BY id LIMIT 1',
      [verified.payment_id],
    );
  }
  const row = found.rows[0];
  if (!row) return { ok: false, reason: 'booking_not_found' };
  return recordVerifiedRefund(pool, row.id, verified, { id: verified.payment_id });
}

export async function retryPendingRefunds(pool) {
  await ensureRefundColumns(pool);
  const due = await pool.query(
    `SELECT * FROM bookings
     WHERE refund_status IN ('requested', 'processing', 'error')
       AND (refund_retry_at IS NULL OR refund_retry_at <= NOW())
       AND status = 'cancelled'
     ORDER BY id
     LIMIT 20`,
  );
  const results = [];
  for (const row of due.rows) {
    results.push(await refundPaidBooking(row, pool));
  }
  return results;
}

export function startRefundRetrySweeper(pool, intervalMs = RETRY_MS) {
  const timer = setInterval(() => {
    retryPendingRefunds(pool).catch((err) => {
      console.error('refund retry sweep', err && err.message ? err.message : err);
    });
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  return timer;
}
