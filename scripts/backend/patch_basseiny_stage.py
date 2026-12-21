"""Idempotent wiring of basseiny routes into the stage API index.js."""
from pathlib import Path
import sys

path = Path(sys.argv[1] if len(sys.argv) > 1 else "/opt/bookingo-api-stage/src/index.js")
text = path.read_text()

import_line = "import { registerYookassaRoutes } from './yookassaPayments.js';"
basseiny_import = (
    "import { registerBasseinyRoutes, prepareBasseinyBooking, cancelBasseinyRecord, refundPaidBooking, poolMetaForClient } from './basseiny.js';\n"
)
if "from './basseiny.js'" not in text:
    if text.count(import_line) != 1:
        raise SystemExit("import anchor missing")
    text = text.replace(import_line, import_line + "\n" + basseiny_import, 1)

old_map = """    code: row.code,
    createdAt: toISO(row.created_at),
  };
}"""
new_map = """    code: row.code,
    createdAt: toISO(row.created_at),
    pool: poolMetaForClient(row),
  };
}"""
if "pool: poolMetaForClient" not in text:
    if text.count(old_map) != 1:
        raise SystemExit("map anchor missing")
    text = text.replace(old_map, new_map, 1)

old_destructure = """    const {
      venueRef,
      venueName,
      venueKind = 'sport',"""
new_destructure = """    let {
      venueRef,
      venueName,
      venueKind = 'sport',"""
if "let {\n      venueRef," not in text:
    if text.count(old_destructure) != 1:
        raise SystemExit("destructure anchor missing")
    text = text.replace(old_destructure, new_destructure, 1)

prepare_block = """
    let partnerMeta = null;
    if (String(venueRef).startsWith('basseiny:')) {
      const draft = await prepareBasseinyBooking(pool, req.body, user);
      venueRef = draft.venueRef;
      venueName = draft.venueName;
      venueKind = draft.venueKind;
      venueSport = draft.venueSport;
      venueAddress = draft.venueAddress;
      venueEmoji = draft.venueEmoji;
      venueColor = draft.venueColor;
      date = draft.date;
      time = draft.time;
      durationMinutes = draft.durationMinutes;
      price = draft.price;
      partnerMeta = draft.meta;
    }

"""
if "prepareBasseinyBooking" not in text:
    anchor = "    if (partnerVenueId) {\n      const conflict = await hasBookingConflict(client, {"
    if text.count(anchor) != 1:
        raise SystemExit("conflict anchor missing")
    text = text.replace(anchor, prepare_block + anchor, 1)

old_else = """    } else if (venueRef) {
      const conflict = await hasBookingConflict(client, {
        venueRef,"""
new_else = """    } else if (venueRef && !partnerMeta) {
      const conflict = await hasBookingConflict(client, {
        venueRef,"""
if "venueRef && !partnerMeta" not in text:
    if text.count(old_else) != 1:
        raise SystemExit("else venueRef missing")
    text = text.replace(old_else, new_else, 1)

old_sql = """        duration_minutes, price, status, payment_method, code, payment_status, payment_expires_at
      ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'upcoming', $14, $15, $16, $17)
      RETURNING *`,
      [
        userId, partnerVenueId, venueRef, venueName, venueKind, venueSport || null,
        venueAddress || null, venueEmoji || null, venueColor || null, date, time,
        durationMinutes, price, paymentMethod, code, paymentStatus, paymentExpiresAt,
      ],"""
new_sql = """        duration_minutes, price, status, payment_method, code, payment_status, payment_expires_at, partner_meta
      ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'upcoming', $14, $15, $16, $17, $18)
      RETURNING *`,
      [
        userId, partnerVenueId, venueRef, venueName, venueKind, venueSport || null,
        venueAddress || null, venueEmoji || null, venueColor || null, date, time,
        durationMinutes, price, paymentMethod, code, paymentStatus, paymentExpiresAt,
        partnerMeta ? JSON.stringify(partnerMeta) : null,
      ],"""
if "partner_meta" not in text.split("INSERT INTO bookings")[1][:800]:
    if text.count(old_sql) != 1:
        raise SystemExit("insert sql missing")
    text = text.replace(old_sql, new_sql, 1)

old_post_err = """    console.error('POST /api/bookings', err);
    res.status(500).json({ error: 'Не удалось создать бронь' });"""
new_post_err = """    console.error('POST /api/bookings', err);
    const status = err && err.status && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: err.status && err.status < 500 ? err.message : 'Не удалось создать бронь' });"""
if "err.status && err.status < 500 ? err.message : 'Не удалось создать бронь'" not in text:
    if text.count(old_post_err) != 1:
        raise SystemExit("post error missing")
    text = text.replace(old_post_err, new_post_err, 1)

old_cancel = """        [row.code, reason, reasonCode || null],
      );
    }
    await client.query('COMMIT');
    res.json({ booking: mapClientBookingRow(row) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PATCH /api/bookings/:id/cancel', err);"""
new_cancel = """        [row.code, reason, reasonCode || null],
      );
    }
    if (row) await cancelBasseinyRecord(pool, row);
    await client.query('COMMIT');
    if (row && row.payment_status === 'succeeded' && row.partner_meta) {
      try { await refundPaidBooking(row, pool); } catch (refundErr) {
        console.error('basseiny refund', refundErr);
      }
    }
    res.json({ booking: mapClientBookingRow(row) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PATCH /api/bookings/:id/cancel', err);"""
if "cancelBasseinyRecord" not in text:
    if text.count(old_cancel) != 1:
        raise SystemExit("cancel anchor missing")
    text = text.replace(old_cancel, new_cancel, 1)

if "registerBasseinyRoutes" not in text:
    hook = "registerYookassaRoutes(app, pool, { authenticateToken });"
    if text.count(hook) != 1:
        raise SystemExit("register hook missing")
    text = text.replace(hook, hook + "\nregisterBasseinyRoutes(app, pool);", 1)

path.write_text(text)
print("patched", path)
