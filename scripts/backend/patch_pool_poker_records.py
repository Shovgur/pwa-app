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

# Client list must load partner_meta and cancel reason. Live ORDER BY may be
# booking_date or created_at, so match the user bookings SELECT itself.
bookings_get_at = text.find("app.get('/api/bookings'")
bookings_get_end = text.find("\napp.", bookings_get_at + 1) if bookings_get_at >= 0 else -1
if bookings_get_at < 0 or bookings_get_end < 0:
    raise SystemExit("bookings list route missing")
bookings_get = text[bookings_get_at:bookings_get_end]
list_from = "FROM bookings WHERE user_id = $1"
list_from_at = bookings_get.find(list_from)
if list_from_at < 0:
    raise SystemExit("bookings list select missing")
select_at = bookings_get.rfind("SELECT", 0, list_from_at)
if select_at < 0:
    raise SystemExit("bookings list select missing")
select_sql = bookings_get[select_at:list_from_at]
extra = []
if "partner_meta" not in select_sql:
    extra.append("partner_meta")
if "cancel_reason_code" not in select_sql:
    extra.extend(["cancel_reason", "cancel_reason_code"])
if extra:
    insert_at = bookings_get_at + list_from_at
    text = text[:insert_at] + ", " + ", ".join(extra) + "\n       " + text[insert_at:]

if "cancelReasonCode: row.cancel_reason_code" not in text:
    pay_anchor = "paymentStatus: row.payment_status || 'none',"
    if text.count(pay_anchor) < 1:
        raise SystemExit("paymentStatus mapper missing")
    text = text.replace(
        pay_anchor,
        "paymentStatus: row.payment_status || 'none',\n    cancelReason: row.cancel_reason || null,\n    cancelReasonCode: row.cancel_reason_code || null,",
    )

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
# Stage wiring calls refundPaidBooking(row, pool); older hooks call (row) or (pool, row).
new_refund = """    let cancelledBooking = row;
    if (row && row.payment_status === 'succeeded' && row.partner_meta) {
      try {
        await refundPaidBooking(row, pool);
        const refunded = await pool.query('SELECT * FROM bookings WHERE id = $1', [row.id]);
        if (refunded.rows[0]) cancelledBooking = refunded.rows[0];
      } catch (refundErr) {
        console.error('basseiny refund', refundErr);
      }
    }
    res.json({ booking: mapClientBookingRow(cancelledBooking) });"""
cancel_at = text.find("app.patch('/api/bookings/:id/cancel'")
cancel_end = text.find("\napp.", cancel_at + 1) if cancel_at >= 0 else -1
if cancel_at < 0:
    raise SystemExit("cancel route missing")
if cancel_end < 0:
    cancel_end = len(text)
cancel = text[cancel_at:cancel_end]
if "mapClientBookingRow(cancelledBooking)" not in cancel:
    start = cancel.find("if (row && row.payment_status === 'succeeded'")
    response = "res.json({ booking: mapClientBookingRow(row) });"
    end = cancel.find(response)
    if start < 0 or "refundPaidBooking" not in cancel:
        raise SystemExit("refund hook missing")
    if end < 0 or end < start:
        raise SystemExit("refund hook shape unexpected; cancel response must re-read into a separate variable")
    end += len(response)
    cancel = cancel[:start] + new_refund + cancel[end:]
    text = text[:cancel_at] + cancel + text[cancel_end:]

if text != original:
    path.write_text(text)
print("patched", path)
