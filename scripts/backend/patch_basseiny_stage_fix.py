from pathlib import Path

p = Path("/opt/bookingo-api-stage/src/index.js")
text = p.read_text()

prepare = """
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
anchor = "    if (partnerVenueId) {\n      const conflict = await hasBookingConflict(client, {"
if "let partnerMeta = null" not in text:
    if text.count(anchor) != 1:
        raise SystemExit(f"conflict anchor {text.count(anchor)}")
    text = text.replace(anchor, prepare + anchor, 1)

hook = "registerYookassaRoutes(app, pool, { authenticateToken });"
if "registerBasseinyRoutes(app, pool)" not in text:
    if text.count(hook) != 1:
        raise SystemExit("hook missing")
    text = text.replace(hook, hook + "\nregisterBasseinyRoutes(app, pool);", 1)

old = """    await client.query('COMMIT');
    res.json({ booking: mapClientBookingRow(row) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('PATCH /api/bookings/:id/cancel', err);"""
new = """    if (row) await cancelBasseinyRecord(pool, row);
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
if "await cancelBasseinyRecord(pool, row)" not in text:
    if text.count(old) != 1:
        raise SystemExit(f"cancel anchor {text.count(old)}")
    text = text.replace(old, new, 1)

p.write_text(text)
print("fixed")
