#!/usr/bin/env python3
"""Patch bookingo-api index.js for payment hold (10 min)."""
from pathlib import Path
import sys
import re

PATH = Path(sys.argv[1] if len(sys.argv) > 1 else "/opt/bookingo-api/src/index.js")
text = PATH.read_text()
changed = []

if "paymentHold.js" not in text:
    m = re.search(r"import \{ registerClientReviewRoutes \} from './clientReviews\.js';\n", text)
    if not m:
        raise SystemExit("import anchor not found")
    insert = (
        "import { registerClientReviewRoutes } from './clientReviews.js';\n"
        "import {\n"
        "  computeCanContinuePayment,\n"
        "  ensurePaymentHoldColumn,\n"
        "  expireUnpaidPaymentHolds,\n"
        "  paymentHoldExpiresAt,\n"
        "} from './paymentHold.js';\n"
    )
    text = text[: m.start()] + insert + text[m.end() :]
    changed.append("import")

if "canContinuePayment: computeCanContinuePayment" not in text:
    m = re.search(
        r"function mapClientBookingRow\(row\) \{\n"
        r"  return \{\n"
        r"    id: row\.id,\n"
        r"    venueRef: row\.venue_ref,\n"
        r"    partnerVenueId: row\.partner_venue_id,\n"
        r"    venueName: row\.venue_name,\n"
        r"    venueKind: row\.venue_kind,\n"
        r"    venueSport: row\.venue_sport,\n"
        r"    venueAddress: row\.venue_address,\n"
        r"    venueEmoji: row\.venue_emoji,\n"
        r"    venueColor: row\.venue_color,\n"
        r"    date: toDateYMD\(row\.booking_date\),\n"
        r"    time: toTimeHHMM\(row\.booking_time\),\n"
        r"    durationMinutes: row\.duration_minutes,\n"
        r"    price: Number\(row\.price\),\n"
        r"    status: normalizeClientStatus\(row\.status\),\n"
        r"    paymentMethod: row\.payment_method,\n"
        r"    code: row\.code,\n"
        r"    createdAt: toISO\(row\.created_at\),\n"
        r"  \};\n"
        r"\}",
        text,
    )
    if not m:
        raise SystemExit("mapClientBookingRow not found")
    new_map = """function mapClientBookingRow(row) {
  const paymentExpiresAt = row.payment_expires_at
    ? new Date(row.payment_expires_at).toISOString()
    : null;
  return {
    id: row.id,
    venueRef: row.venue_ref,
    partnerVenueId: row.partner_venue_id,
    venueName: row.venue_name,
    venueKind: row.venue_kind,
    venueSport: row.venue_sport,
    venueAddress: row.venue_address,
    venueEmoji: row.venue_emoji,
    venueColor: row.venue_color,
    date: toDateYMD(row.booking_date),
    time: toTimeHHMM(row.booking_time),
    durationMinutes: row.duration_minutes,
    price: Number(row.price),
    status: normalizeClientStatus(row.status),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status || 'none',
    paymentExpiresAt,
    canContinuePayment: computeCanContinuePayment(row),
    code: row.code,
    createdAt: toISO(row.created_at),
  };
}"""
    text = text[: m.start()] + new_map + text[m.end() :]
    changed.append("mapClientBookingRow")

if "expireUnpaidPaymentHolds(pool, { userId })" not in text:
    m = re.search(
        r"app\.get\('/api/bookings', authenticateToken, async \(req, res\) => \{\n"
        r"  try \{\n"
        r"    const \{ userId \} = req\.user;\n"
        r"    const result = await pool\.query\(\n"
        r"      `SELECT id, user_id, partner_venue_id, venue_ref, venue_name, venue_kind, venue_sport,\n"
        r"              venue_address, venue_emoji, venue_color, booking_date, booking_time,\n"
        r"              duration_minutes, price, status, payment_method, code, created_at\n"
        r"       FROM bookings WHERE user_id = \$1 ORDER BY created_at DESC, id DESC`,\n"
        r"      \[userId\],\n"
        r"    \);\n"
        r"    res\.json\(\{ bookings: result\.rows\.map\(mapClientBookingRow\) \}\);\n"
        r"  \} catch \(err\) \{\n"
        r"    console\.error\('GET /api/bookings', err\);\n"
        r"    res\.status\(500\)\.json\(\{ error: 'Server error' \}\);\n"
        r"  \}\n"
        r"\}\);",
        text,
    )
    if not m:
        raise SystemExit("GET /api/bookings not found")
    new_get = """app.get('/api/bookings', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.user;
    await expireUnpaidPaymentHolds(pool, { userId });
    const result = await pool.query(
      `SELECT id, user_id, partner_venue_id, venue_ref, venue_name, venue_kind, venue_sport,
              venue_address, venue_emoji, venue_color, booking_date, booking_time,
              duration_minutes, price, status, payment_method, payment_status,
              payment_expires_at, code, created_at
       FROM bookings WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
      [userId],
    );
    res.json({ bookings: result.rows.map(mapClientBookingRow) });
  } catch (err) {
    console.error('GET /api/bookings', err);
    res.status(500).json({ error: 'Server error' });
  }
});"""
    text = text[: m.start()] + new_get + text[m.end() :]
    changed.append("GET /api/bookings")

if "paymentHoldExpiresAt()" not in text:
    m = re.search(
        r"    const bookingResult = await client\.query\(\n"
        r"      `INSERT INTO bookings \(\n"
        r"        user_id, object_id, partner_venue_id, venue_ref, venue_name, venue_kind,\n"
        r"        venue_sport, venue_address, venue_emoji, venue_color, booking_date, booking_time,\n"
        r"        duration_minutes, price, status, payment_method, code\n"
        r"      \) VALUES \(\$1, NULL, \$2, \$3, \$4, \$5, \$6, \$7, \$8, \$9, \$10, \$11, \$12, \$13, 'upcoming', \$14, \$15\)\n"
        r"      RETURNING \*`,\n"
        r"      \[\n"
        r"        userId, partnerVenueId, venueRef, venueName, venueKind, venueSport \|\| null,\n"
        r"        venueAddress \|\| null, venueEmoji \|\| null, venueColor \|\| null, date, time,\n"
        r"        durationMinutes, price, paymentMethod, code,\n"
        r"      \],\n"
        r"    \);",
        text,
    )
    if not m:
        raise SystemExit("INSERT bookings not found")
    new_insert = """    const isOnlinePay = paymentMethod === 'online';
    const paymentStatus = isOnlinePay ? 'pending' : 'none';
    const paymentExpiresAt = isOnlinePay ? paymentHoldExpiresAt() : null;
    const bookingResult = await client.query(
      `INSERT INTO bookings (
        user_id, object_id, partner_venue_id, venue_ref, venue_name, venue_kind,
        venue_sport, venue_address, venue_emoji, venue_color, booking_date, booking_time,
        duration_minutes, price, status, payment_method, code, payment_status, payment_expires_at
      ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'upcoming', $14, $15, $16, $17)
      RETURNING *`,
      [
        userId, partnerVenueId, venueRef, venueName, venueKind, venueSport || null,
        venueAddress || null, venueEmoji || null, venueColor || null, date, time,
        durationMinutes, price, paymentMethod, code, paymentStatus, paymentExpiresAt,
      ],
    );"""
    text = text[: m.start()] + new_insert + text[m.end() :]
    changed.append("INSERT bookings")

if "ensurePaymentHoldColumn(pool)" not in text:
    anchor = "registerYookassaRoutes(app, pool, { authenticateToken });"
    if anchor not in text:
        raise SystemExit("registerYookassaRoutes anchor not found")
    text = text.replace(
        anchor,
        "ensurePaymentHoldColumn(pool).catch((err) => console.error('ensurePaymentHoldColumn', err));\n"
        + anchor,
        1,
    )
    changed.append("boot ensurePaymentHoldColumn")

PATH.write_text(text)
print(f"patched {PATH}: {', '.join(changed) if changed else 'already up to date'}")
