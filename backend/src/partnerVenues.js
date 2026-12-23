import { geocodeRussiaAddress } from './geocode.js';
import { computeVenueAvailability } from './venueAvailability.js';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_ROOT = path.join(__dirname, '../uploads/venues');
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

function toISO(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toTimeHHMM(value) {
  if (!value) return '';
  return String(value).slice(0, 5);
}

function minPricePerHour(base, timeRules) {
  const prices = [base, ...(timeRules || []).map((r) => r.pricePerHour)].filter((p) => p > 0);
  return prices.length ? Math.min(...prices) : 0;
}

function mapVenueRow(row, extras = {}) {
  const timePriceRules = extras.timePriceRules || [];
  const base = Number(row.base_price_per_hour) || 0;
  return {
    id: String(row.id),
    name: row.name,
    venueKind: row.venue_kind,
    sportType: row.sport_type ?? null,
    city: row.city,
    address: row.address,
    description: row.description || '',
    photos: extras.photos || [],
    basePricePerHour: base,
    pricePerHour: minPricePerHour(base, timePriceRules),
    timePriceRules,
    durationRules: extras.durationRules || [],
    extraServices: extras.extraServices || [],
    amenities: Array.isArray(row.amenities) ? row.amenities : [],
    isActive: row.is_active,
    bookingsCount: Number(extras.bookingsCount || 0),
    createdAt: toISO(row.created_at),
    lat: row.lat != null ? Number(row.lat) : null,
    lng: row.lng != null ? Number(row.lng) : null,
    managedByStaffId: row.managed_by_staff_id != null ? String(row.managed_by_staff_id) : null,
    managedByName: extras.managedByName || null,
    canEdit: Boolean(extras.canEdit),
    promotions: extras.promotions || [],
    ratingAvg: row.rating_avg != null ? Number(row.rating_avg) : null,
    ratingCount: Number(row.rating_count || 0),
  };
}

const PHOTO_TYPES = {
  jpeg: { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  jpg: { ext: 'jpg', magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  png: { ext: 'png', magic: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  gif: { ext: 'gif', magic: (b) => b.length > 6 && /^GIF8[79]a$/.test(b.subarray(0, 6).toString('latin1')) },
  webp: { ext: 'webp', magic: (b) => b.length > 12 && b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
};

function photoError(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

async function savePhotoFromDataUrl(partnerId, dataUrl) {
  if (!dataUrl) return null;
  if (typeof dataUrl === 'string' && (dataUrl.startsWith('http://') || dataUrl.startsWith('https://') || dataUrl.startsWith('/api/uploads/'))) {
    return dataUrl;
  }
  const match = String(dataUrl).match(/^data:image\/(\w+);base64,(.+)$/);
  if (!match) throw photoError('Некорректный формат фото');
  const type = PHOTO_TYPES[match[1].toLowerCase()];
  if (!type) throw photoError('Допустимы только JPEG, PNG, WebP и GIF');
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > MAX_PHOTO_BYTES) throw photoError('Фото больше 2 МБ');
  if (!type.magic(buf)) throw photoError('Файл не является изображением');
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${type.ext}`;
  const dir = path.join(UPLOADS_ROOT, String(partnerId));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, filename), buf);
  return `/api/uploads/venues/${partnerId}/${filename}`;
}


async function loadVenuePromotions(client, venueId) {
  const res = await client.query(
    `SELECT id, title, promo_type, discount_percent, discount_amount, is_featured, is_active
     FROM partner_venue_promotions
     WHERE venue_id = $1 AND is_active = true
       AND (starts_at IS NULL OR starts_at <= CURRENT_DATE)
       AND (ends_at IS NULL OR ends_at >= CURRENT_DATE)
     ORDER BY is_featured DESC, id DESC`,
    [venueId],
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    title: r.title,
    promoType: r.promo_type,
    discountLabel: r.discount_percent
      ? ('−' + r.discount_percent + '%')
      : (r.discount_amount ? ('−' + Number(r.discount_amount).toLocaleString('ru-RU') + ' ₽') : 'Акция'),
    isFeatured: Boolean(r.is_featured),
  }));
}

async function enrichVenueForViewer(client, row, partnerId, viewer) {
  const extras = await loadVenueExtras(client, row.id, partnerId);
  let managedByName = null;
  if (row.managed_by_staff_id) {
    const mn = await client.query('SELECT name FROM partner_staff WHERE id = $1', [row.managed_by_staff_id]);
    managedByName = mn.rows[0]?.name || null;
  }
  let promotions = [];
  try { promotions = await loadVenuePromotions(client, row.id); } catch (_) {}
  const role = viewer?.role || 'owner';
  const staffId = viewer?.staffId || null;
  const canEdit = role === 'manager'
    ? (!row.managed_by_staff_id || Number(row.managed_by_staff_id) === Number(staffId))
    : false;
  return mapVenueRow(row, { ...extras, managedByName, canEdit, promotions });
}

async function loadVenueExtras(client, venueId, partnerId) {
  const [photosRes, timeRes, durationRes, extrasRes, bookingsRes] = await Promise.all([
    client.query(
      'SELECT id, url, is_cover, sort_order FROM partner_venue_photos WHERE venue_id = $1 ORDER BY sort_order, id',
      [venueId],
    ),
    client.query(
      'SELECT id, label, time_from, time_to, price_per_hour FROM partner_venue_time_prices WHERE venue_id = $1 ORDER BY id',
      [venueId],
    ),
    client.query(
      'SELECT id, label, hours, price FROM partner_venue_duration_prices WHERE venue_id = $1 ORDER BY hours',
      [venueId],
    ),
    client.query(
      'SELECT id, name, description, price, billing FROM partner_venue_extras WHERE venue_id = $1 ORDER BY id',
      [venueId],
    ),
    client.query(
      'SELECT COUNT(*)::int AS cnt FROM partner_bookings WHERE partner_id = $1 AND venue_name = (SELECT name FROM partner_venues WHERE id = $2)',
      [partnerId, venueId],
    ),
  ]);

  return {
    photos: photosRes.rows.map((p) => ({
      id: String(p.id),
      url: p.url,
      isCover: p.is_cover,
    })),
    timePriceRules: timeRes.rows.map((r) => ({
      id: String(r.id),
      label: r.label || '',
      timeFrom: toTimeHHMM(r.time_from),
      timeTo: toTimeHHMM(r.time_to),
      pricePerHour: Number(r.price_per_hour),
    })),
    durationRules: durationRes.rows.map((r) => ({
      id: String(r.id),
      label: r.label || '',
      hours: Number(r.hours),
      price: Number(r.price),
    })),
    extraServices: extrasRes.rows.map((r) => ({
      id: String(r.id),
      name: r.name,
      description: r.description || '',
      price: Number(r.price),
      billing: r.billing,
    })),
    bookingsCount: bookingsRes.rows[0]?.cnt || 0,
  };
}

async function insertVenueChildren(client, venueId, partnerId, body) {
  const photos = Array.isArray(body.photos) ? body.photos : [];
  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    const url = await savePhotoFromDataUrl(partnerId, photo.url);
    if (!url) continue;
    await client.query(
      'INSERT INTO partner_venue_photos (venue_id, url, is_cover, sort_order) VALUES ($1, $2, $3, $4)',
      [venueId, url, Boolean(photo.isCover), i],
    );
  }

  for (const rule of body.timePriceRules || []) {
    if (!rule.pricePerHour || rule.pricePerHour <= 0) continue;
    await client.query(
      'INSERT INTO partner_venue_time_prices (venue_id, label, time_from, time_to, price_per_hour) VALUES ($1, $2, $3, $4, $5)',
      [venueId, rule.label || '', rule.timeFrom, rule.timeTo, rule.pricePerHour],
    );
  }

  for (const rule of body.durationRules || []) {
    if (!rule.hours || !rule.price) continue;
    await client.query(
      'INSERT INTO partner_venue_duration_prices (venue_id, label, hours, price) VALUES ($1, $2, $3, $4)',
      [venueId, rule.label || '', rule.hours, rule.price],
    );
  }

  for (const extra of body.extraServices || []) {
    if (!extra.name || !extra.price) continue;
    await client.query(
      'INSERT INTO partner_venue_extras (venue_id, name, description, price, billing) VALUES ($1, $2, $3, $4, $5)',
      [venueId, extra.name, extra.description || '', extra.price, extra.billing || 'per_booking'],
    );
  }
}


async function ensureVenueViewsSchema(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS venue_views_daily (
      venue_id INTEGER NOT NULL REFERENCES partner_venues(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (venue_id, day)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS venue_view_dedupe (
      venue_id INTEGER NOT NULL REFERENCES partner_venues(id) ON DELETE CASCADE,
      visitor_key TEXT NOT NULL,
      last_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (venue_id, visitor_key)
    )
  `);
}

function periodDayBounds(period) {
  const now = new Date();
  if (period === 'all') return { from: null, to: null };
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  if (period === 'last_month') {
    start.setUTCMonth(start.getUTCMonth() - 1);
  }
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  const ymd = (d) => d.toISOString().slice(0, 10);
  return { from: ymd(start), to: ymd(end) };
}

export function registerPartnerVenueRoutes(app, pool, { authenticateToken, requireOwner, requirePartner }) {
  app.get('/api/partner/venues', authenticateToken, requirePartner, async (req, res) => {
    try {
      const { partnerId } = req.user;
      const { role, staffId } = req.user;
      let venuesRes;
      if (role === 'manager' && staffId != null) {
        // GET manager venues filter
        venuesRes = await pool.query(
          'SELECT * FROM partner_venues WHERE partner_id = $1 AND managed_by_staff_id = $2 ORDER BY created_at DESC',
          [partnerId, staffId],
        );
      } else {
        venuesRes = await pool.query(
          'SELECT * FROM partner_venues WHERE partner_id = $1 ORDER BY created_at DESC',
          [partnerId],
        );
      }
      const venues = [];
      for (const row of venuesRes.rows) {
        venues.push(await enrichVenueForViewer(pool, row, partnerId, req.user));
      }
      res.json({ venues });
    } catch (err) {
      console.error('GET /api/partner/venues', err);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  app.post('/api/partner/venues', authenticateToken, requirePartner, async (req, res) => {
    const client = await pool.connect();
    try {
      if (req.user.role !== 'manager') {
        client.release();
        return res.status(403).json({ error: 'Площадки создают управляющие' });
      }
      const { partnerId, staffId } = req.user;
      const {
        name, venueKind, sportType, city, address, description,
        basePricePerHour, timePriceRules, durationRules, extraServices, amenities, photos,
        lat: bodyLat, lng: bodyLng,
      } = req.body;

      if (!name?.trim() || !venueKind || !city?.trim() || !address?.trim()) {
        client.release();
        return res.status(400).json({ error: 'name, venueKind, city и address обязательны' });
      }

      const base = Number(basePricePerHour) || 0;
      const hasTime = Array.isArray(timePriceRules) && timePriceRules.some((r) => r.pricePerHour > 0);
      if (base <= 0 && !hasTime) {
        client.release();
        return res.status(400).json({ error: 'Укажите базовую цену или тариф по времени' });
      }

      let lat = bodyLat != null ? Number(bodyLat) : null;
      let lng = bodyLng != null ? Number(bodyLng) : null;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        const geo = await geocodeRussiaAddress(city.trim(), address.trim());
        if (geo) { lat = geo.lat; lng = geo.lng; }
      }

      await client.query('BEGIN');
      const venueRes = await client.query(
        `INSERT INTO partner_venues
          (partner_id, name, venue_kind, sport_type, city, address, description, base_price_per_hour, is_active, amenities, lat, lng, managed_by_staff_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9::jsonb, $10, $11, $12)
         RETURNING *`,
        [
          partnerId,
          name.trim(),
          venueKind,
          venueKind === 'sport' ? (sportType || null) : null,
          city.trim(),
          address.trim(),
          (description || '').trim(),
          base,
          JSON.stringify(Array.isArray(amenities) ? amenities : []),
          lat,
          lng,
          staffId || null,
        ],
      );
      const venueRow = venueRes.rows[0];
      await insertVenueChildren(client, venueRow.id, partnerId, {
        photos, timePriceRules, durationRules, extraServices,
      });
      await client.query('COMMIT');

      client.release();
      const venue = await enrichVenueForViewer(pool, venueRow, partnerId, req.user);
      res.status(201).json({ venue });
    } catch (err) {
      await client.query('ROLLBACK');
      client.release();
      console.error('POST /api/partner/venues', err);
      res.status(err.status || 500).json({ error: err.message || 'Ошибка сервера' });
    }
  });

  app.patch('/api/partner/venues/:id', authenticateToken, requirePartner, async (req, res) => {
    const client = await pool.connect();
    try {
      const { partnerId } = req.user;
      const venueId = req.params.id;
      const body = req.body || {};

      const owned = await client.query(
        'SELECT * FROM partner_venues WHERE id = $1 AND partner_id = $2',
        [venueId, partnerId],
      );
      if (!owned.rows.length) {
        client.release();
        return res.status(404).json({ error: 'Площадка не найдена' });
      }
      if (req.user.role === 'manager') {
        const mid = owned.rows[0].managed_by_staff_id;
        if (mid && Number(mid) !== Number(req.user.staffId)) {
          client.release();
          return res.status(403).json({ error: 'Можно редактировать только свою площадку' });
        }
      } else if (req.user.role === 'owner') {
        client.release();
        return res.status(403).json({ error: 'Площадки ведут управляющие' });
      }

      // Toggle visibility only
      if (typeof body.isActive === 'boolean' && body.name == null && body.city == null && body.address == null) {
        const result = await client.query(
          'UPDATE partner_venues SET is_active = $1 WHERE id = $2 AND partner_id = $3 RETURNING *',
          [body.isActive, venueId, partnerId],
        );
        client.release();
        const venue = await enrichVenueForViewer(pool, result.rows[0], partnerId, req.user);
        return res.json({ venue });
      }

      const {
        name, venueKind, sportType, city, address, description,
        basePricePerHour, timePriceRules, durationRules, extraServices, amenities, photos,
        lat: bodyLat, lng: bodyLng, isActive,
      } = body;

      if (!name?.trim() || !venueKind || !city?.trim() || !address?.trim()) {
        client.release();
        return res.status(400).json({ error: 'name, venueKind, city и address обязательны' });
      }

      const base = Number(basePricePerHour) || 0;
      const hasTime = Array.isArray(timePriceRules) && timePriceRules.some((r) => r.pricePerHour > 0);
      if (base <= 0 && !hasTime) {
        client.release();
        return res.status(400).json({ error: 'Укажите базовую цену или тариф по времени' });
      }

      let lat = bodyLat != null ? Number(bodyLat) : owned.rows[0].lat;
      let lng = bodyLng != null ? Number(bodyLng) : owned.rows[0].lng;
      if ((!Number.isFinite(lat) || !Number.isFinite(lng)) ||
          (city.trim() !== owned.rows[0].city || address.trim() !== owned.rows[0].address)) {
        const geo = await geocodeRussiaAddress(city.trim(), address.trim());
        if (geo) { lat = geo.lat; lng = geo.lng; }
      }

      await client.query('BEGIN');
      const venueRes = await client.query(
        `UPDATE partner_venues SET
          name = $1,
          venue_kind = $2,
          sport_type = $3,
          city = $4,
          address = $5,
          description = $6,
          base_price_per_hour = $7,
          amenities = $8::jsonb,
          lat = $9,
          lng = $10,
          is_active = COALESCE($11, is_active)
         WHERE id = $12 AND partner_id = $13
         RETURNING *`,
        [
          name.trim(),
          venueKind,
          venueKind === 'sport' ? (sportType || null) : null,
          city.trim(),
          address.trim(),
          (description || '').trim(),
          base,
          JSON.stringify(Array.isArray(amenities) ? amenities : []),
          Number.isFinite(lat) ? lat : null,
          Number.isFinite(lng) ? lng : null,
          typeof isActive === 'boolean' ? isActive : null,
          venueId,
          partnerId,
        ],
      );

      await client.query('DELETE FROM partner_venue_photos WHERE venue_id = $1', [venueId]);
      await client.query('DELETE FROM partner_venue_time_prices WHERE venue_id = $1', [venueId]);
      await client.query('DELETE FROM partner_venue_duration_prices WHERE venue_id = $1', [venueId]);
      await client.query('DELETE FROM partner_venue_extras WHERE venue_id = $1', [venueId]);

      await insertVenueChildren(client, venueId, partnerId, {
        photos, timePriceRules, durationRules, extraServices,
      });
      await client.query('COMMIT');
      client.release();

      const venue = await enrichVenueForViewer(pool, venueRes.rows[0], partnerId, req.user);
      res.json({ venue });
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch (_) {}
      client.release();
      console.error('PATCH /api/partner/venues/:id', err);
      res.status(err.status || 500).json({ error: err.message || 'Ошибка сервера' });
    }
  });

  app.delete('/api/partner/venues/:id', authenticateToken, requirePartner, async (req, res) => {
    try {
      const { partnerId } = req.user;
      const venueId = req.params.id;

      const owned = await pool.query(
        'SELECT managed_by_staff_id FROM partner_venues WHERE id = $1 AND partner_id = $2',
        [venueId, partnerId],
      );
      if (!owned.rows.length) return res.status(404).json({ error: 'Площадка не найдена' });
      if (req.user.role === 'manager') {
        const mid = owned.rows[0].managed_by_staff_id;
        if (mid && Number(mid) !== Number(req.user.staffId)) {
          return res.status(403).json({ error: 'Можно редактировать только свою площадку' });
        }
      } else if (req.user.role === 'owner') {
        return res.status(403).json({ error: 'Площадки ведут управляющие' });
      }

      const result = await pool.query(
        'DELETE FROM partner_venues WHERE id = $1 AND partner_id = $2 RETURNING id',
        [venueId, partnerId],
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Площадка не найдена' });
      res.sendStatus(204);
    } catch (err) {
      console.error('DELETE /api/partner/venues/:id', err);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });

  app.patch('/api/partner/venues/:id/manager', authenticateToken, requireOwner, async (req, res) => {
    try {
      const { partnerId } = req.user;
      const venueId = parseInt(req.params.id, 10);
      if (!Number.isFinite(venueId)) return res.status(400).json({ error: 'Неверный id' });
      const rawMgr = req.body?.managedByStaffId;
      let mid = null;
      if (rawMgr != null && rawMgr !== '') {
        mid = parseInt(rawMgr, 10);
        if (!Number.isFinite(mid)) return res.status(400).json({ error: 'Неверный managedByStaffId' });
        const st = await pool.query(
          'SELECT id, name FROM partner_staff WHERE id = $1 AND partner_id = $2 AND is_active = true',
          [mid, partnerId],
        );
        if (!st.rows.length) return res.status(404).json({ error: 'Сотрудник не найден' });
      }
      const upd = await pool.query(
        'UPDATE partner_venues SET managed_by_staff_id = $1 WHERE id = $2 AND partner_id = $3 RETURNING *',
        [mid, venueId, partnerId],
      );
      if (!upd.rows.length) return res.status(404).json({ error: 'Площадка не найдена' });
      const venue = await enrichVenueForViewer(pool, upd.rows[0], partnerId, req.user);
      res.json({ venue });
    } catch (err) {
      console.error('PATCH /api/partner/venues/:id/manager', err);
      res.status(500).json({ error: 'Не удалось назначить менеджера' });
    }
  });


  app.get('/api/partner/venue-views', authenticateToken, requirePartner, async (req, res) => {
    try {
      await ensureVenueViewsSchema(pool);
      const { partnerId, role, staffId } = req.user;
      const period = String(req.query.period || 'this_month');
      const { from, to } = periodDayBounds(['this_month', 'last_month', 'all'].includes(period) ? period : 'this_month');

      const params = [partnerId];
      let venueFilter = 'pv.partner_id = $1';
      if (role === 'manager' && staffId != null) {
        params.push(staffId);
        venueFilter += ' AND pv.managed_by_staff_id = $2';
      }

      let dayFilter = '';
      if (from && to) {
        params.push(from, to);
        const a = params.length - 1;
        const b = params.length;
        dayFilter = ` AND d.day >= $${a} AND d.day <= $${b}`;
      }

      const result = await pool.query(
        `SELECT d.venue_id, COALESCE(SUM(d.count), 0)::int AS views
         FROM venue_views_daily d
         JOIN partner_venues pv ON pv.id = d.venue_id
         WHERE ${venueFilter}${dayFilter}
         GROUP BY d.venue_id
         ORDER BY views DESC`,
        params,
      );

      const views = result.rows.map((r) => ({
        venueId: String(r.venue_id),
        views: Number(r.views) || 0,
      }));
      const totalViews = views.reduce((s, r) => s + r.views, 0);
      res.json({ period, views, totalViews });
    } catch (err) {
      console.error('GET /api/partner/venue-views', err);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });


}

export function registerPublicVenueRoutes(app, pool) {
  app.get('/api/venues', async (req, res) => {
    try {
      const venuesRes = await pool.query(
        'SELECT * FROM partner_venues WHERE is_active = true AND name <> \'Тест\' ORDER BY created_at DESC',
      );
      const venues = [];
      for (const row of venuesRes.rows) {
        venues.push(await enrichVenueForViewer(pool, row, row.partner_id, { role: 'public' }));
      }
      // Featured promo venues first
      venues.sort((a, b) => {
        const af = (a.promotions || []).some((p) => p.isFeatured) ? 1 : 0;
        const bf = (b.promotions || []).some((p) => p.isFeatured) ? 1 : 0;
        return bf - af;
      });
      res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
      res.json({ venues });
    } catch (err) {
      console.error('GET /api/venues', err);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });


  app.get('/api/venues/:id/availability', async (req, res) => {
    try {
      const venueId = parseInt(req.params.id, 10);
      if (!Number.isFinite(venueId)) {
        return res.status(400).json({ error: 'Неверный id площадки' });
      }
      const date = String(req.query.date || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({ error: 'Укажите date в формате YYYY-MM-DD' });
      }
      const durationMinutes = Math.max(15, parseInt(String(req.query.duration || '60'), 10) || 60);
      const stepMinutes = Math.max(15, parseInt(String(req.query.step || '30'), 10) || 30);

      const venueRes = await pool.query(
        'SELECT id, base_price_per_hour, is_active FROM partner_venues WHERE id = $1',
        [venueId],
      );
      if (!venueRes.rows.length || !venueRes.rows[0].is_active) {
        return res.status(404).json({ error: 'Площадка не найдена' });
      }
      const venue = venueRes.rows[0];

      const timeRes = await pool.query(
        'SELECT time_from, time_to, price_per_hour FROM partner_venue_time_prices WHERE venue_id = $1 ORDER BY id',
        [venueId],
      );
      const timePriceRules = timeRes.rows.map((r) => ({
        timeFrom: String(r.time_from).slice(0, 5),
        timeTo: String(r.time_to).slice(0, 5),
        pricePerHour: Number(r.price_per_hour),
      }));

      const availability = await computeVenueAvailability(pool, {
        partnerVenueId: venueId,
        date,
        durationMinutes,
        stepMinutes,
        timePriceRules,
        basePrice: Number(venue.base_price_per_hour) || 0,
      });

      res.json(availability);
    } catch (err) {
      console.error('GET /api/venues/:id/availability', err);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });




  app.post('/api/venues/:id/view', async (req, res) => {
    try {
      await ensureVenueViewsSchema(pool);
      const venueId = parseInt(req.params.id, 10);
      if (!Number.isFinite(venueId)) return res.status(400).json({ error: 'Неверный id' });

      const exists = await pool.query(
        'SELECT id FROM partner_venues WHERE id = $1 AND is_active = true',
        [venueId],
      );
      if (!exists.rows.length) return res.status(404).json({ error: 'Площадка не найдена' });

      const rawKey = typeof req.body?.visitorKey === 'string' ? req.body.visitorKey.trim() : '';
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'ip').split(',')[0].trim();
      const ua = String(req.headers['user-agent'] || 'ua').slice(0, 80);
      const visitorKey = (rawKey || `${ip}|${ua}`).slice(0, 180);

      const dedupe = await pool.query(
        `INSERT INTO venue_view_dedupe (venue_id, visitor_key, last_at)
         VALUES ($1, $2, NOW())
         ON CONFLICT (venue_id, visitor_key) DO UPDATE
         SET last_at = NOW()
         WHERE venue_view_dedupe.last_at <= NOW() - INTERVAL '30 minutes'
         RETURNING venue_id`,
        [venueId, visitorKey],
      );

      const counted = dedupe.rows.length > 0;
      if (counted) {
        await pool.query(
          `INSERT INTO venue_views_daily (venue_id, day, count)
           VALUES ($1, CURRENT_DATE, 1)
           ON CONFLICT (venue_id, day)
           DO UPDATE SET count = venue_views_daily.count + 1`,
          [venueId],
        );
      }

      res.json({ ok: true, counted });
    } catch (err) {
      console.error('POST /api/venues/:id/view', err);
      res.status(500).json({ error: 'Не удалось сохранить просмотр' });
    }
  });

  app.get('/api/venues/:id', async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT * FROM partner_venues WHERE id = $1 AND is_active = true',
        [req.params.id],
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Площадка не найдена' });
      const row = result.rows[0];
      const venue = await enrichVenueForViewer(pool, row, row.partner_id, { role: 'public' });
      res.json({ venue });
    } catch (err) {
      console.error('GET /api/venues/:id', err);
      res.status(500).json({ error: 'Ошибка сервера' });
    }
  });
}
