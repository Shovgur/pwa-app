import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import supertest from 'supertest';

let appModule;

export async function loadApp() {
  if (!appModule) {
    appModule = await import('../src/index.js');
    await appModule.ready;
  }
  return appModule;
}

export async function api() {
  const { app } = await loadApp();
  return supertest(app);
}

export async function db() {
  const { pool } = await loadApp();
  return pool;
}

export async function resetDb() {
  const pool = await db();
  const tables = await pool.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  const names = tables.rows.map((r) => `"${r.tablename}"`).join(', ');
  if (names) await pool.query(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
}

export function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}

export async function createUser({
  email = 'user@example.com',
  password = 'secret12',
  name = 'Test User',
  phone = '+79991112233',
} = {}) {
  const pool = await db();
  const hash = await bcrypt.hash(password, 4);
  const res = await pool.query(
    `INSERT INTO users (email, password_hash, name, phone, is_verified)
     VALUES ($1, $2, $3, $4, true) RETURNING *`,
    [email, hash, name, phone],
  );
  const user = res.rows[0];
  const token = jwt.sign(
    { userId: user.id, email: user.email, pwdv: user.password_version || 1 },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );
  return { ...user, token };
}

export async function createPartnerVenue({
  kind = 'sport',
  sportType = 'tennis',
  price = 1000,
  name = 'Tennis Court',
} = {}) {
  const pool = await db();
  const hash = await bcrypt.hash('ownerpass1', 4);
  const partner = await pool.query(
    `INSERT INTO partners (company_name, login, password_hash, email, phone, city, status)
     VALUES ('Test Co', $1, $2, 'p@example.com', '+79990000000', 'Москва', 'active') RETURNING *`,
    [`owner${Date.now()}${Math.floor(Math.random() * 1000)}`, hash],
  );
  const venue = await pool.query(
    `INSERT INTO partner_venues (partner_id, name, venue_kind, city, address, description, base_price_per_hour, is_active, sport_type)
     VALUES ($1, $2, $3, 'Москва', 'ул. Тест, 1', '', $4, true, $5) RETURNING *`,
    [partner.rows[0].id, name, kind, price, sportType],
  );
  const token = jwt.sign(
    { partnerId: partner.rows[0].id, role: 'owner' },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );
  return { partner: partner.rows[0], venue: venue.rows[0], token };
}

export function futureDate(days = 3) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}
