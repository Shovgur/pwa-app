"""Wire pool/poker record fields, partner cancel, and refund status into index.js.

Safe to re-run. Does not enable BASSEINY_RECORD_ENABLED and does not touch Telegram.
"""
from pathlib import Path
import sys

path = Path(sys.argv[1] if len(sys.argv) > 1 else "/opt/bookingo-api-stage/src/index.js")
text = path.read_text()
original = text

basseiny_import_old = "import { registerBasseinyRoutes, prepareBasseinyBooking, cancelBasseinyRecord, refundPaidBooking, poolMetaForClient } from './basseiny.js';"
basseiny_import_new = basseiny_import_old
if "from './basseiny.js'" not in text:
    raise SystemExit("basseiny import missing")

poker_import_old = "import { registerFriendlyPokerRoutes, preparePokerBooking, reservePokerSeat } from './friendlypoker.js';"
poker_import_new = "import { registerFriendlyPokerRoutes, preparePokerBooking, reservePokerSeat, pokerMetaForClient } from './friendlypoker.js';"
if "from './friendlypoker.js'" in text and "pokerMetaForClient" not in text:
    if text.count(poker_import_old) != 1:
        raise SystemExit("poker import shape unexpected")
    text = text.replace(poker_import_old, poker_import_new, 1)

# Client list must load partner_meta so pool/poker recordStatus survives GET /api/bookings.
old_select = """    const result = await pool.query(
      `SELECT id, user_id, partner_venue_id, venue_ref, venue_name, venue_kind, venue_sport,
              venue_address, venue_emoji, venue_color, booking_date, booking_time,
              duration_minutes, price, status, payment_method, payment_status, payment_expires_at, code, created_at
       FROM bookings WHERE user_id = $1 ORDER BY booking_date DESC, booking_time DESC`,
      [userId],
    );"""
new_select = """    const result = await pool.query(
      `SELECT id, user_id, partner_venue_id, venue_ref, venue_name, venue_kind, venue_sport,
              venue_address, venue_emoji, venue_color, booking_date, booking_time,
              duration_minutes, price, status, payment_method, payment_status, payment_expires_at, code, created_at,
              partner_meta
       FROM bookings WHERE user_id = $1 ORDER BY booking_date DESC, booking_time DESC`,
      [userId],
    );"""
if "partner_meta" not in text.split("app.get('/api/bookings'")[1][:900]:
    if text.count(old_select) == 1:
        text = text.replace(old_select, new_select, 1)
    else:
        # Fallback: add partner_meta to the first bookings list SELECT that lacks it.
        marker = "FROM bookings WHERE user_id = $1 ORDER BY booking_date DESC, booking_time DESC"
        idx = text.find(marker)
        if idx < 0:
            raise SystemExit("bookings list select missing")
        window_start = text.rfind("SELECT", 0, idx)
        select_sql = text[window_start:idx]
        if "partner_meta" not in select_sql:
            text = text[:idx] + ", partner_meta\n       " + text[idx:]

mapper_pool = "    pool: poolMetaForClient(row),"
mapper_extra = """    pool: poolMetaForClient(row),
    poker: typeof pokerMetaForClient === 'function' ? pokerMetaForClient(row) : null,
    recordStatus: (poolMetaForClient(row) && poolMetaForClient(row).recordStatus)
      || (typeof pokerMetaForClient === 'function' && pokerMetaForClient(row) && pokerMetaForClient(row).recordStatus)
      || null,"""
if "poker: typeof pokerMetaForClient" not in text and "poker: pokerMetaForClient" not in text:
    if text.count(mapper_pool) < 1:
        raise SystemExit("pool mapper missing")
    text = text.replace(mapper_pool, mapper_extra)

# Persist refund result and re-read the booking before the cancel response.
old_refund = """    if (row && row.payment_status === 'succeeded' && row.partner_meta) {
      try { await refundPaidBooking(row); } catch (refundErr) {
        console.error('basseiny refund', refundErr);
      }
    }
    res.json({ booking: mapClientBookingRow(row) });"""
new_refund = """    if (row && row.payment_status === 'succeeded' && row.partner_meta) {
      try {
        await refundPaidBooking(row, pool);
        const refunded = await pool.query('SELECT * FROM bookings WHERE id = $1', [row.id]);
        if (refunded.rows[0]) row = refunded.rows[0];
      } catch (refundErr) {
        console.error('basseiny refund', refundErr);
      }
    }
    res.json({ booking: mapClientBookingRow(row) });"""
if "refundPaidBooking(row, pool)" not in text:
    if text.count(old_refund) == 1:
        text = text.replace(old_refund, new_refund, 1)
    elif "await refundPaidBooking(row)" in text:
        text = text.replace("await refundPaidBooking(row)", "await refundPaidBooking(row, pool)")
        if "const refunded = await pool.query('SELECT * FROM bookings WHERE id = $1', [row.id]);" not in text:
            text = text.replace(
                "await refundPaidBooking(row, pool);",
                """await refundPaidBooking(row, pool);
        const refunded = await pool.query('SELECT * FROM bookings WHERE id = $1', [row.id]);
        if (refunded.rows[0]) row = refunded.rows[0];""",
                1,
            )
    else:
        raise SystemExit("refund hook missing")

if "const row = result.rows[0];" in text and "PATCH /api/bookings/:id/cancel" in text:
    # Allow reassignment after refund refresh.
    cancel_at = text.find("PATCH /api/bookings/:id/cancel")
    chunk = text[cancel_at:cancel_at + 2500]
    if "let row = result.rows[0];" not in chunk and "const row = result.rows[0];" in chunk:
        text = text[:cancel_at] + chunk.replace("const row = result.rows[0];", "let row = result.rows[0];", 1) + text[cancel_at + 2500:]

if text != original:
    path.write_text(text)
print("patched", path)
