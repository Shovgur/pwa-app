"""Wire Friendly Poker into the stage API only. Does not touch prod."""
from pathlib import Path
import sys

path = Path(sys.argv[1] if len(sys.argv) > 1 else "/opt/bookingo-api-stage/src/index.js")
text = path.read_text()
original = text

import_anchor = "from './basseiny.js';"
poker_import = "import { registerFriendlyPokerRoutes, preparePokerBooking, reservePokerSeat } from './friendlypoker.js';\n"
if "from './friendlypoker.js'" not in text:
    if text.count(import_anchor) != 1:
        raise SystemExit("basseiny import missing")
    text = text.replace(import_anchor, import_anchor + "\n" + poker_import, 1)

poker_block = """
    if (String(venueRef || '').startsWith('poker:')) {
      const draft = await preparePokerBooking(pool, { ...req.body, venueRef }, user);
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
      paymentMethod = draft.paymentMethod;
      guests = draft.guests;
      comment = draft.comment;
      partnerMeta = draft.meta;
      partnerId = draft.partnerId;
      partnerVenueId = draft.partnerVenueId;
      partnerStatus = draft.partnerStatus;
      fullComment = [callbackNote, comment, extrasComment].filter(Boolean).join('. ') || null;
    }

"""
if "await preparePokerBooking" not in text:
    anchor = "partnerMeta = draft.meta;\n    }\n"
    if text.count(anchor) != 1:
        raise SystemExit("basseiny prepare anchor missing")
    text = text.replace(anchor, anchor + poker_block, 1)

old_status = "const partnerStatus = 'pending';"
new_status = "let partnerStatus = 'pending';"
if "let partnerStatus = 'pending';" not in text:
    if text.count(old_status) != 1:
        raise SystemExit("partnerStatus const missing or duplicated")
    text = text.replace(old_status, new_status, 1)

old_comment = "const fullComment = [callbackNote, comment, extrasComment].filter(Boolean).join('. ') || null;"
new_comment = "let fullComment = [callbackNote, comment, extrasComment].filter(Boolean).join('. ') || null;"
if "let fullComment = [callbackNote, comment, extrasComment]" not in text:
    if text.count(old_comment) != 1:
        raise SystemExit("fullComment const missing")
    text = text.replace(old_comment, new_comment, 1)

old_conflict = """    if (partnerVenueId) {
      const conflict = await hasBookingConflict(client, {
        partnerVenueId,"""
new_conflict = """    if (partnerVenueId && !(partnerMeta && partnerMeta.partner === 'friendlypoker')) {
      const conflict = await hasBookingConflict(client, {
        partnerVenueId,"""
if "partner === 'friendlypoker'" not in text:
    if text.count(old_conflict) != 1:
        raise SystemExit("venue conflict check missing")
    text = text.replace(old_conflict, new_conflict, 1)

reserve = """    if (partnerMeta && partnerMeta.partner === 'friendlypoker') {
      await reservePokerSeat(client, partnerMeta);
    }
"""
if "reservePokerSeat" not in text.split("INSERT INTO bookings")[0].split("BEGIN")[-1]:
    insert_at = text.find("INSERT INTO bookings")
    begin_at = text.rfind("await client.query('BEGIN');", 0, insert_at)
    if begin_at < 0:
        raise SystemExit("BEGIN before bookings insert missing")
    # place the seat lock immediately after that BEGIN
    line_end = text.find("\n", begin_at)
    text = text[: line_end + 1] + reserve + text[line_end + 1 :]

hook = "registerBasseinyRoutes(app, pool);"
if "registerFriendlyPokerRoutes(app, pool)" not in text:
    if text.count(hook) != 1:
        raise SystemExit("basseiny register hook missing")
    text = text.replace(hook, hook + "\nregisterFriendlyPokerRoutes(app, pool);", 1)

if text != original:
    path.write_text(text)
print("patched", path)
