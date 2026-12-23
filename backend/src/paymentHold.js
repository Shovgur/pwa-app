/** Payment hold window for online bookings (10 minutes). */

export const PAYMENT_HOLD_MS = 10 * 60 * 1000
export const PAYMENT_HOLD_REASON_CODE = 'payment_timeout'
export const PAYMENT_HOLD_REASON = 'Время оплаты истекло'

export function paymentHoldExpiresAt(from = new Date()) {
  return new Date(from.getTime() + PAYMENT_HOLD_MS)
}

export function isPaymentHoldExpired(row, now = new Date()) {
  if (!row || row.payment_method !== 'online') return false
  if (row.payment_status === 'succeeded') return false
  if (row.status === 'cancelled') return false
  if (!row.payment_expires_at) return false
  return new Date(row.payment_expires_at).getTime() <= now.getTime()
}

export function computeCanContinuePayment(row, now = new Date()) {
  if (!row || row.payment_method !== 'online') return false
  if (row.status === 'cancelled') return false
  if (row.payment_status === 'succeeded') return false
  if (!row.payment_expires_at) return false
  return new Date(row.payment_expires_at).getTime() > now.getTime()
}

export async function ensurePaymentHoldColumn(pool) {
  await pool.query(`
    ALTER TABLE bookings
      ADD COLUMN IF NOT EXISTS payment_expires_at TIMESTAMPTZ
  `)
}

/**
 * Cancel unpaid online bookings whose payment window expired.
 * Never touches succeeded payments. Returns cancelled booking ids.
 */
export async function expireUnpaidPaymentHolds(pool, { userId = null, bookingId = null } = {}) {
  const client = await pool.connect()
  const cancelledIds = []
  try {
    await client.query('BEGIN')
    const params = []
    const where = [
      `payment_method = 'online'`,
      `status != 'cancelled'`,
      `COALESCE(payment_status, 'none') != 'succeeded'`,
      `payment_expires_at IS NOT NULL`,
      `payment_expires_at <= NOW()`,
    ]
    if (userId != null) {
      params.push(userId)
      where.push(`user_id = $${params.length}`)
    }
    if (bookingId != null) {
      params.push(bookingId)
      where.push(`id = $${params.length}`)
    }

    const due = await client.query(
      `SELECT id, code FROM bookings
       WHERE ${where.join(' AND ')}
       FOR UPDATE`,
      params,
    )

    for (const row of due.rows) {
      const updated = await client.query(
        `UPDATE bookings
         SET status = 'cancelled',
             cancel_reason = $2,
             cancel_reason_code = $3
         WHERE id = $1
           AND status != 'cancelled'
           AND COALESCE(payment_status, 'none') != 'succeeded'
         RETURNING id, code`,
        [row.id, PAYMENT_HOLD_REASON, PAYMENT_HOLD_REASON_CODE],
      )
      if (!updated.rows.length) continue
      cancelledIds.push(updated.rows[0].id)
      if (updated.rows[0].code) {
        await client.query(
          `UPDATE partner_bookings
           SET status = 'cancelled',
               cancel_reason = $2,
               cancel_reason_code = $3
           WHERE code = $1 AND status != 'cancelled'`,
          [updated.rows[0].code, PAYMENT_HOLD_REASON, PAYMENT_HOLD_REASON_CODE],
        )
      }
    }

    await client.query('COMMIT')
    return cancelledIds
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

/** Periodically cancels unpaid online bookings whose hold expired, so slots and partner calendars do not stay blocked. */
export function startPaymentHoldSweeper(pool, intervalMs = 60 * 1000) {
  const timer = setInterval(() => {
    expireUnpaidPaymentHolds(pool).catch((err) => {
      console.error('payment hold sweeper', err && err.message ? err.message : err)
    })
  }, intervalMs)
  if (typeof timer.unref === 'function') timer.unref()
  return timer
}
