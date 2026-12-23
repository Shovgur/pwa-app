import { Resend } from 'resend';
import nodemailer from 'nodemailer';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pkg from 'pg';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { createHash, randomInt } from 'crypto';
import { registerYookassaRoutes } from './yookassaPayments.js';
import { registerBasseinyRoutes, prepareBasseinyBooking, cancelBasseinyRecord, poolMetaForClient } from './basseiny.js';
import { quotePartnerVenueBooking, clientPriceKopecks, assertPriceConfirmed, PRICE_CHANGED_CODE } from './bookingPrice.js';
import { refundPaidBooking, ensureRefundColumns, startRefundRetrySweeper } from './bookingRefunds.js';
import { toKopecks, rublesIntFromKopecks } from './money.js';
import { registerFriendlyPokerRoutes, preparePokerBooking, reservePokerSeat, pokerMetaForClient } from './friendlypoker.js';


import { registerTelegramRoutes, ensureTelegramTables, notifyManagerNewBooking } from './telegramNotify.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { registerPartnerVenueRoutes, registerPublicVenueRoutes } from './partnerVenues.js';
import { registerPartnerPromotionRoutes } from './partnerPromotions.js';
import { registerReviewRoutes } from './reviews.js';
import { registerClientReviewRoutes } from './clientReviews.js';
import {
  computeCanContinuePayment,
  ensurePaymentHoldColumn,
  expireUnpaidPaymentHolds,
  paymentHoldExpiresAt,
  startPaymentHoldSweeper,
} from './paymentHold.js';
import { hasBookingConflict, computeVenueAvailability } from './venueAvailability.js';


const { Pool } = pkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  database: process.env.DB_NAME,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 10000,
});

app.use(express.json({ limit: '15mb' }));
app.use(cors({ origin: '*', credentials: true }));

const PG_INT_MAX = 2147483647;
function requireNumericRouteId(req, res, next, value) {
  if (req.path.startsWith('/api/poker/')) return next();
  if (!/^\d{1,10}$/.test(value) || Number(value) > PG_INT_MAX) {
    return res.status(400).json({ error: 'Неверный id' });
  }
  return next();
}
app.param('id', requireNumericRouteId);
app.param('venueId', requireNumericRouteId);
const UPLOAD_EXT_RE = /\.(jpe?g|png|webp|gif)$/i;
app.use('/api/uploads', (req, res, next) => {
  if (!UPLOAD_EXT_RE.test(req.path)) return res.status(404).end();
  res.set('X-Content-Type-Options', 'nosniff');
  next();
}, express.static(path.join(__dirname, '../uploads')));

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET === 'secret') {
  console.error('FATAL: JWT_SECRET is not set (or equals the insecure default "secret"). Refusing to start.');
  process.exit(1);
}

// Метка текущего пароля в JWT партнёра/менеджера: смена пароля отзывает старые токены без новых колонок в БД.
function credentialTag(passwordHash) {
  return createHash('sha256').update(String(passwordHash || '')).digest('hex').slice(0, 16);
}

async function validatePartnerSession(payload, req) {
  const isManager = payload.role === 'manager' || payload.staffId != null;
  let row;
  if (isManager) {
    const r = await pool.query(
      `SELECT s.is_active, s.password_hash, p.status AS partner_status
       FROM partner_staff s JOIN partners p ON p.id = s.partner_id
       WHERE s.id = $1 AND s.partner_id = $2`,
      [payload.staffId, payload.partnerId],
    );
    row = r.rows[0];
    if (!row) return false;
    const profileProbe = req.method === 'GET' && String(req.originalUrl || '').split('?')[0] === '/api/partner/profile';
    if (!profileProbe && (!row.is_active || row.partner_status !== 'active')) return false;
  } else {
    const r = await pool.query('SELECT status, password_hash FROM partners WHERE id = $1', [payload.partnerId]);
    row = r.rows[0];
    if (!row) return false;
    const profileProbe = req.method === 'GET' && String(req.originalUrl || '').split('?')[0] === '/api/partner/profile';
    if (!profileProbe && row.status !== 'active') return false;
  }
  if (payload.ct && payload.ct !== credentialTag(row.password_hash)) return false;
  return true;
}

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token required' });
  jwt.verify(token, JWT_SECRET, async (err, payload) => {
    if (err) return res.status(403).json({ error: 'Invalid token' });
    try {
      // Client sessions carry userId; partner sessions carry partnerId/role.
      if (payload && payload.userId && !payload.partnerId) {
        const r = await pool.query(
          'SELECT password_version FROM users WHERE id = $1',
          [payload.userId],
        );
        if (!r.rows.length) {
          return res.status(401).json({ error: 'Сессия недействительна' });
        }
        const ver = Number(r.rows[0].password_version) || 1;
        const claim = payload.pwdv == null ? 1 : Number(payload.pwdv);
        if (claim !== ver) {
          return res.status(401).json({ error: 'Сессия истекла. Войдите снова.' });
        }
      }
      if (payload && payload.partnerId) {
        if (!(await validatePartnerSession(payload, req))) {
          return res.status(401).json({ error: 'Сессия недействительна. Войдите снова.' });
        }
      }
      req.user = payload;
      next();
    } catch (e) {
      console.error('authenticateToken', e);
      return res.status(500).json({ error: 'Server error' });
    }
  });
};

// ─── Helpers ────────────────────────────────────────────────────────────────

const BOOKING_TRANSITIONS = {
  pending:   ['confirmed', 'cancelled'],
  confirmed: ['paid', 'cancelled'],
  paid:      ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};


function normalizePhone(phone) {
  if (!phone) return '';
  let p = String(phone).replace(/[\s\-()]/g, '');
  if (p.startsWith('8') && p.length === 11) p = '+7' + p.slice(1);
  else if (p.startsWith('7') && p.length === 11 && !p.startsWith('+')) p = '+' + p;
  else if (/^\d{10}$/.test(p)) p = '+7' + p;
  return p;
}

function isValidPhone(phone) {
  const p = normalizePhone(phone);
  return /^\+7\d{10}$/.test(p);
}

function toDateYMD(value) {
  if (!value) return '';
  if (typeof value === 'string') {
    const m = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : value.slice(0, 10);
  }
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(value);
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s.slice(0, 10);
}

function toTimeHHMM(value) {
  if (!value) return '';
  return String(value).slice(0, 5);
}

function toISO(value) {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapBookingRow(row) {
  const comment = row.comment ?? null;
  return {
    id: String(row.id),
    code: row.code,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    venueId: row.venue_id != null ? String(row.venue_id) : null,
    venueName: row.venue_name,
    venueKind: row.venue_kind,
    date: toDateYMD(row.date),
    timeFrom: toTimeHHMM(row.time_from),
    timeTo: toTimeHHMM(row.time_to),
    guests: Number(row.guests),
    amount: Number(row.amount),
    paidAmount: Number(row.paid_amount),
    paymentMethod: row.payment_method,
    status: row.status,
    comment,
    requestCallback: Boolean(row.request_callback) || (typeof comment === 'string' && comment.includes('📞')),
    cancelReason: row.cancel_reason ?? null,
    cancelReasonCode: row.cancel_reason_code ?? null,
    refundStatus: row.refund_status ?? null,
    createdAt: toISO(row.created_at),
  };
}


function addMinutesToTime(timeStr, minutes) {
  const [h, m] = String(timeStr).slice(0, 5).split(':').map(Number);
  const total = h * 60 + m + minutes;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

function normalizeClientStatus(status) {
  if (status === 'confirmed' || status === 'paid' || status === 'pending') return 'upcoming';
  if (status === 'completed') return 'completed';
  if (status === 'cancelled') return 'cancelled';
  return 'upcoming';
}

function mapClientBookingRow(row) {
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
    refundStatus: row.refund_status || null,
    cancelReason: row.cancel_reason || null,
    cancelReasonCode: row.cancel_reason_code || null,
    paymentExpiresAt,
    canContinuePayment: computeCanContinuePayment(row),
    code: row.code,
    createdAt: toISO(row.created_at),
    pool: poolMetaForClient(row),
    poker: typeof pokerMetaForClient === 'function' ? pokerMetaForClient(row) : null,
    recordStatus: (poolMetaForClient(row) && poolMetaForClient(row).recordStatus)
      || (typeof pokerMetaForClient === 'function' && pokerMetaForClient(row) && pokerMetaForClient(row).recordStatus)
      || null,
  };
}

async function generateUniqueBookingCode(client) {
  for (let i = 0; i < 8; i++) {
    const code = `BG-${randomInt(100000, 1000000)}`;
    const exists = await client.query(
      `SELECT 1 FROM bookings WHERE code = $1
       UNION SELECT 1 FROM partner_bookings WHERE code = $1`,
      [code],
    );
    if (!exists.rows.length) return code;
  }
  return `BG-${Date.now().toString().slice(-8)}`;
}

function mapStaffRow(row) {
  return {
    id: String(row.id),
    name: row.name,
    login: row.login,
    isActive: row.is_active,
    createdAt: toISO(row.created_at),
    lastLoginAt: row.last_login_at ? toISO(row.last_login_at) : null,
  };
}

async function isLoginTaken(login, opts) {
  const excludeStaffId = opts && opts.excludeStaffId ? opts.excludeStaffId : null;
  const excludePartnerId = opts && opts.excludePartnerId ? opts.excludePartnerId : null;
  const normalized = login.trim().toLowerCase();

  const partnerParams = [normalized];
  let partnerSql = 'SELECT id FROM partners WHERE LOWER(login) = $1';
  if (excludePartnerId) {
    partnerSql += ' AND id != $2';
    partnerParams.push(excludePartnerId);
  }
  const partnerHit = await pool.query(partnerSql, partnerParams);
  if (partnerHit.rows.length) return true;

  const staffParams = [normalized];
  let staffSql = 'SELECT id FROM partner_staff WHERE LOWER(login) = $1';
  if (excludeStaffId) {
    staffSql += ' AND id != $2';
    staffParams.push(excludeStaffId);
  }
  const staffHit = await pool.query(staffSql, staffParams);
  return staffHit.rows.length > 0;
}

function requirePartner(req, res, next) {
  if (!req.user || !req.user.partnerId) {
    return res.status(403).json({ error: 'Нет доступа партнёра' });
  }
  next();
}

function requireOwner(req, res, next) {
  if (!req.user || req.user.role !== 'owner') {
    return res.status(403).json({ error: 'Только для владельца' });
  }
  next();
}

// ─── Health ──────────────────────────────────────────────────────────────────

app.get('/api/health', async (req, res) => {
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('db timeout')), 3000)),
    ]);
    res.json({ status: 'OK', timestamp: new Date() });
  } catch (err) {
    console.error('health: db check failed', err && err.message ? err.message : err);
    res.status(503).json({ status: 'DB_ERROR', timestamp: new Date() });
  }
});

// ─── Auth: Register ──────────────────────────────────────────────────────────

app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, name, phone } = req.body;
    if (!email || !password || !name || !phone) {
      return res.status(400).json({ error: 'Заполните все обязательные поля, включая телефон' });
    }
    const normalizedEmail = typeof email === 'string' ? email.trim() : '';
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ error: 'Укажите корректный email' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ error: 'Укажите корректный номер телефона' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });
    }
    const normalizedPhone = normalizePhone(phone);
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'User already exists' });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (email, password_hash, name, phone, is_verified) VALUES ($1, $2, $3, $4, false) RETURNING id, email, name, phone, password_version',
      [normalizedEmail, hashedPassword, name, normalizedPhone]
    );
    const user = result.rows[0];
    const token = jwt.sign({ userId: user.id, email: user.email, pwdv: Number(user.password_version) || 1 }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, userId: user.id, email: user.email, name: user.name, phone: user.phone, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Registration failed' });
  }
});


// ─── Email helper (Gmail nodemailer primary, Resend fallback) ────────────────
let gmailTransporter = null;

function getGmailTransporter() {
  if (gmailTransporter) return gmailTransporter;
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASSWORD;
  if (!user || !pass || user === 'your_email@gmail.com') return null;
  gmailTransporter = nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || 'gmail',
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  return gmailTransporter;
}

function buildVerificationHtml(code) {
  return [
    '<html><body style="margin:0;padding:0;background-color:#0f172a;font-family:Arial,sans-serif;">',
    '<table width="100%" style="background-color:#0f172a;"><tr><td align="center" style="padding:32px 16px;">',
    '<table width="100%" style="max-width:600px;background-color:#1e293b;border-radius:16px;border:1px solid #334155;">',
    '<tr><td style="height:4px;background:#22c55e;">&nbsp;</td></tr>',
    '<tr><td align="center" style="padding:32px 32px 8px;"><span style="font-size:26px;font-weight:900;color:#fff;">BookinGo</span></td></tr>',
    '<tr><td align="center" style="padding:8px 32px 0;"><h1 style="margin:0;font-size:22px;color:#f8fafc;">Подтвердите ваш email</h1></td></tr>',
    '<tr><td align="center" style="padding:12px 32px 0;"><p style="margin:0;font-size:15px;color:#94a3b8;">Введите этот код на сайте BookinGo для завершения регистрации</p></td></tr>',
    '<tr><td align="center" style="padding:28px 32px;">',
    '<table><tr><td style="background-color:#0f172a;border:2px solid #22c55e;border-radius:14px;padding:20px 36px;">',
    '<span style="font-size:36px;font-weight:800;color:#22c55e;letter-spacing:10px;font-family:monospace;">' + code + '</span>',
    '</td></tr></table></td></tr>',
    '<tr><td align="center" style="padding:0 32px 36px;"><p style="margin:0;font-size:13px;color:#64748b;">Код действует 10 минут</p></td></tr>',
    '</table></td></tr></table></body></html>'
  ].join('');
}



// ─── Simple in-memory rate limit (per key) ───────────────────────────────────
const __rateBuckets = new Map();

function takeRateToken(key, max, windowMs) {
  // loopback без заголовков прокси: адрес клиента неизвестен, общий лимит на всех навредил бы
  if (key.endsWith(':ip:local')) return { ok: true, retryAfterSec: 0 };
  const now = Date.now();
  let bucket = __rateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    __rateBuckets.set(key, bucket);
  }
  if (bucket.count >= max) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  }
  bucket.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

function isLoopback(addr) {
  const a = String(addr || '');
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

// Заголовкам доверяем только когда запрос пришёл от локального nginx (loopback).
// Прямой доступ на порт приложения (минуя nginx) получает адрес сокета.
function clientIp(req) {
  const remote = req.socket?.remoteAddress || '';
  if (isLoopback(remote)) {
    const real = req.headers['x-real-ip'];
    if (typeof real === 'string' && real.trim()) return real.trim();
    const xf = req.headers['x-forwarded-for'];
    if (typeof xf === 'string' && xf.trim()) {
      const parts = xf.split(',').map((x) => x.trim()).filter(Boolean);
      return parts[parts.length - 1];
    }
  }
  return isLoopback(remote) ? 'local' : (remote || req.ip || 'unknown');
}

export function resetRateLimits() {
  __rateBuckets.clear();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(value) {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value);
}

function maskEmail(value) {
  const email = String(value || '');
  const at = email.indexOf('@');
  if (at < 1) return '[email]';
  return `${email[0]}***${email.slice(at)}`;
}

function rateLimited(res, keys) {
  for (const [key, max, windowMs] of keys) {
    if (!takeRateToken(key, max, windowMs).ok) {
      res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
      return true;
    }
  }
  return false;
}

const DUMMY_PASSWORD_HASH = bcrypt.hashSync('bookingo-dummy-password', 10);

function generateOtpCode() {
  return String(randomInt(100000, 1000000));
}

async function insertPasswordResetCode(userId, email, expiresAt) {
  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateOtpCode();
    try {
      await pool.query(
        `INSERT INTO verification_codes (user_id, email, code, code_type, expires_at)
         VALUES ($1, $2, $3, 'password_reset', $4)`,
        [userId, email, code, expiresAt],
      );
      return code;
    } catch (err) {
      lastErr = err;
      // unique_violation on global code constraint — retry with new code
      if (err && err.code === '23505') continue;
      throw err;
    }
  }
  throw lastErr || new Error('Failed to allocate reset code');
}

function buildPasswordResetHtml(code) {
  return [
    '<html><body style="margin:0;padding:0;background-color:#0f172a;font-family:Arial,sans-serif;">',
    '<table width="100%" style="background-color:#0f172a;"><tr><td align="center" style="padding:32px 16px;">',
    '<table width="100%" style="max-width:600px;background-color:#1e293b;border-radius:16px;border:1px solid #334155;">',
    '<tr><td style="height:4px;background:#22c55e;">&nbsp;</td></tr>',
    '<tr><td align="center" style="padding:32px 32px 8px;"><span style="font-size:26px;font-weight:900;color:#fff;">BookinGo</span></td></tr>',
    '<tr><td align="center" style="padding:8px 32px 0;"><h1 style="margin:0;font-size:22px;color:#f8fafc;">Сброс пароля</h1></td></tr>',
    '<tr><td align="center" style="padding:12px 32px 0;"><p style="margin:0;font-size:15px;color:#94a3b8;">Введите этот код на сайте BookinGo, чтобы задать новый пароль</p></td></tr>',
    '<tr><td align="center" style="padding:28px 32px;">',
    '<table><tr><td style="background-color:#0f172a;border:2px solid #22c55e;border-radius:14px;padding:20px 36px;">',
    '<span style="font-size:36px;font-weight:800;color:#22c55e;letter-spacing:10px;font-family:monospace;">' + code + '</span>',
    '</td></tr></table></td></tr>',
    '<tr><td align="center" style="padding:0 32px 36px;"><p style="margin:0;font-size:13px;color:#64748b;">Код действует 10 минут. Если вы не запрашивали сброс — просто игнорируйте письмо.</p></td></tr>',
    '</table></td></tr></table></body></html>'
  ].join('');
}

function sendPasswordResetEmail(email, code) {
  const subject = 'Сброс пароля — BookinGo';
  const textBody = 'Код для сброса пароля BookinGo: ' + code + '\n\nКод действует 10 минут.\nhttps://bookingo.ru/forgot-password';
  const html = buildPasswordResetHtml(code);

  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      resend.emails.send({
        from: 'BookinGo <noreply@bookingo.ru>',
        to: email,
        subject,
        text: textBody,
        html,
      }).then((result) => {
        if (result && result.error) {
          console.error('Resend reset error for ' + maskEmail(email) + ':', JSON.stringify(result.error));
          sendViaGmailFallback(email, subject, textBody, html);
          return;
        }
        console.log('✅ Resend password reset to ' + maskEmail(email) + ':', result && result.data && result.data.id);
      }).catch((err) => {
        console.error('Resend reset error for ' + maskEmail(email) + ':', err && err.message ? err.message : err);
        sendViaGmailFallback(email, subject, textBody, html);
      });
      return;
    } catch (err) {
      console.error('Resend reset init error:', err && err.message ? err.message : err);
    }
  }

  sendViaGmailFallback(email, subject, textBody, html);
}

function sendVerificationEmail(email, code) {
  const subject = 'Подтвердите ваш email — BookinGo';
  const textBody = 'Код верификации BookinGo: ' + code + '\n\nКод действует 10 минут.\nhttps://bookingo.ru';
  const html = buildVerificationHtml(code);

  // Resend primary: Gmail SMTP с этого VPS обычно таймаутится (порты 465/587).
  if (process.env.RESEND_API_KEY) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      resend.emails.send({
        from: 'BookinGo <noreply@bookingo.ru>',
        to: email,
        subject,
        text: textBody,
        html,
      }).then((result) => {
        if (result && result.error) {
          console.error('Resend error for ' + maskEmail(email) + ':', JSON.stringify(result.error));
          sendViaGmailFallback(email, subject, textBody, html);
          return;
        }
        console.log('✅ Resend sent to ' + maskEmail(email) + ':', result && result.data && result.data.id);
      }).catch((err) => {
        console.error('Resend error for ' + maskEmail(email) + ':', err && err.message ? err.message : err);
        sendViaGmailFallback(email, subject, textBody, html);
      });
      return;
    } catch (err) {
      console.error('Resend init error:', err && err.message ? err.message : err);
    }
  }

  sendViaGmailFallback(email, subject, textBody, html);
}

function sendViaGmailFallback(email, subject, textBody, html) {
  const mailer = getGmailTransporter();
  if (!mailer) {
    console.log('[DEV EMAIL] To: ' + maskEmail(email) + ' | Code missing SMTP');
    return;
  }
  mailer.sendMail({
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
    to: email,
    subject,
    text: textBody,
    html,
  }).then((info) => {
    console.log('✅ Gmail sent to ' + maskEmail(email) + ': ' + info.messageId);
  }).catch((err) => {
    console.error('Gmail error for ' + maskEmail(email) + ':', err && err.message ? err.message : err);
  });
}


// ─── Auth: Send code ─────────────────────────────────────────────────────────

app.post('/api/auth/send-code', async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Укажите корректный email' });
    }
    if (rateLimited(res, [
      ['send-code:ip:' + clientIp(req), 20, 15 * 60 * 1000],
      ['send-code:email:' + email.toLowerCase(), 5, 15 * 60 * 1000],
    ])) return;
    const expiresAt = new Date(Date.now() + 10 * 60000);

    let userResult = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    let userId;
    if (userResult.rows.length === 0) {
      userResult = await pool.query('INSERT INTO users (email) VALUES ($1) RETURNING id', [email]);
      userId = userResult.rows[0].id;
    } else {
      userId = userResult.rows[0].id;
    }

    // verification_codes.code глобально уникален: при коллизии берём новый код
    let code = null;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const candidate = generateOtpCode();
      try {
        await pool.query(
          'INSERT INTO verification_codes (user_id, email, code, code_type, expires_at) VALUES ($1, $2, $3, $4, $5)',
          [userId, email, candidate, 'login', expiresAt]
        );
        code = candidate;
      } catch (insertErr) {
        if (insertErr.code !== '23505') throw insertErr;
      }
    }
    if (!code) throw new Error('could not allocate verification code');

    // Письмо в фоне: Gmail SMTP (рабочий путь), Resend — запасной.
    // HTTP отвечаем сразу, чтобы SMTP не блокировал клиента.
    sendVerificationEmail(email, code);

    res.json({ success: true, message: 'Код отправлен на почту' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to send code' });
  }
});


// ─── Auth: Forgot password ───────────────────────────────────────────────────

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!emailRaw || !emailRaw.includes('@')) {
      return res.status(400).json({ error: 'Укажите корректный email' });
    }

    const ip = clientIp(req);
    const ipLimit = takeRateToken('forgot:ip:' + ip, 8, 15 * 60 * 1000);
    if (!ipLimit.ok) {
      return res.status(429).json({ error: 'Слишком много запросов. Попробуйте позже.' });
    }
    const emailLimit = takeRateToken('forgot:email:' + emailRaw, 3, 15 * 60 * 1000);
    if (!emailLimit.ok) {
      // Не раскрываем существование аккаунта
      return res.json({ success: true, message: 'Если аккаунт с таким email есть, мы отправили код на почту' });
    }

    // Не раскрываем, есть ли аккаунт
    const okMessage = { success: true, message: 'Если аккаунт с таким email есть, мы отправили код на почту' };

    const userResult = await pool.query(
      'SELECT id, email, password_hash FROM users WHERE LOWER(email) = $1',
      [emailRaw],
    );
    if (!userResult.rows.length || !userResult.rows[0].password_hash) {
      return res.json(okMessage);
    }

    const user = userResult.rows[0];
    const expiresAt = new Date(Date.now() + 10 * 60000);

    await pool.query(
      `UPDATE verification_codes
       SET is_used = true
       WHERE email = $1 AND code_type = 'password_reset' AND is_used = false`,
      [user.email],
    );

    const code = await insertPasswordResetCode(user.id, user.email, expiresAt);
    sendPasswordResetEmail(user.email, code);
    res.json(okMessage);
  } catch (err) {
    console.error('POST /api/auth/forgot-password', err);
    res.status(500).json({ error: 'Не удалось отправить код. Попробуйте позже.' });
  }
});

app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const emailRaw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!emailRaw || !emailRaw.includes('@')) {
      return res.status(400).json({ error: 'Укажите корректный email' });
    }
    if (!code || code.length < 4) {
      return res.status(400).json({ error: 'Введите код из письма' });
    }
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });
    }

    const ip = clientIp(req);
    const ipLimit = takeRateToken('reset:ip:' + ip, 20, 15 * 60 * 1000);
    if (!ipLimit.ok) {
      return res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
    }
    const emailLimit = takeRateToken('reset:email:' + emailRaw, 8, 15 * 60 * 1000);
    if (!emailLimit.ok) {
      return res.status(429).json({ error: 'Слишком много попыток для этого email. Запросите новый код позже.' });
    }

    const codeResult = await pool.query(
      `SELECT * FROM verification_codes
       WHERE LOWER(email) = $1
         AND code = $2
         AND code_type = 'password_reset'
         AND is_used = false
         AND expires_at > NOW()
       ORDER BY id DESC
       LIMIT 1`,
      [emailRaw, code],
    );
    if (!codeResult.rows.length) {
      return res.status(400).json({ error: 'Неверный или просроченный код' });
    }

    const row = codeResult.rows[0];
    const passwordHash = await bcrypt.hash(newPassword, 10);

    await pool.query('BEGIN');
    try {
      await pool.query(
        `UPDATE users
         SET password_hash = $1,
             password_version = COALESCE(password_version, 1) + 1,
             updated_at = NOW()
         WHERE id = $2`,
        [passwordHash, row.user_id],
      );
      await pool.query('UPDATE verification_codes SET is_used = true WHERE id = $1', [row.id]);
      await pool.query(
        `UPDATE verification_codes
         SET is_used = true
         WHERE email = $1 AND code_type = 'password_reset' AND is_used = false`,
        [row.email],
      );
      await pool.query('COMMIT');
    } catch (e) {
      await pool.query('ROLLBACK');
      throw e;
    }

    res.json({ success: true, message: 'Пароль обновлён. Теперь можно войти.' });
  } catch (err) {
    console.error('POST /api/auth/reset-password', err);
    res.status(500).json({ error: 'Не удалось сменить пароль. Попробуйте позже.' });
  }
});

// ─── Auth: Verify code ───────────────────────────────────────────────────────

app.post('/api/auth/verify-code', async (req, res) => {
  try {
    const { email, code, name, phone } = req.body || {};
    if (typeof email !== 'string' || !email || (typeof code !== 'string' && typeof code !== 'number')) {
      return res.status(400).json({ error: 'Invalid or expired code' });
    }
    if (rateLimited(res, [
      ['verify-code:ip:' + clientIp(req), 60, 15 * 60 * 1000],
      ['verify-code:email:' + email.toLowerCase(), 5, 10 * 60 * 1000],
    ])) return;
    const codeResult = await pool.query(
      `SELECT * FROM verification_codes WHERE email = $1 AND code = $2 AND code_type = 'login' AND is_used = false AND expires_at > NOW()`,
      [email, String(code)]
    );
    if (codeResult.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired code' });
    }
    await pool.query('UPDATE verification_codes SET is_used = true WHERE id = $1', [codeResult.rows[0].id]);
    const normalizedPhone = phone && isValidPhone(phone) ? normalizePhone(phone) : null;
    const userResult = await pool.query(
      `UPDATE users SET is_verified = true,
        name = COALESCE(NULLIF($1, ''), name),
        phone = COALESCE($2, phone),
        updated_at = NOW()
       WHERE email = $3 RETURNING *`,
      [name || null, normalizedPhone, email]
    );
    const user = userResult.rows[0];
    if (!user) {
      return res.status(400).json({ error: 'Invalid or expired code' });
    }
    if (!user.phone) {
      return res.status(400).json({ error: 'Укажите номер телефона для завершения регистрации' });
    }
    const token = jwt.sign({ userId: user.id, email: user.email, pwdv: Number(user.password_version) || 1 }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, userId: user.id, email: user.email, name: user.name, phone: user.phone, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── Auth: Login ──────────────────────────────────────────────────────────────

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, phone, password } = req.body || {};
    if (!password || typeof password !== 'string') return res.status(400).json({ error: 'Password required' });
    const identity = String(email || phone || '').toLowerCase();
    if (rateLimited(res, [
      ['login:ip:' + clientIp(req), 60, 15 * 60 * 1000],
      ['login:id:' + identity, 10, 15 * 60 * 1000],
    ])) return;
    let result;
    if (phone) {
      const normalizedPhone = normalizePhone(phone);
      if (!isValidPhone(normalizedPhone)) {
        return res.status(400).json({ error: 'Укажите корректный номер телефона' });
      }
      result = await pool.query('SELECT * FROM users WHERE phone = $1', [normalizedPhone]);
    } else if (email) {
      const normalizedEmail = typeof email === 'string' ? email.trim() : '';
      result = await pool.query('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
    } else {
      return res.status(400).json({ error: 'Укажите email или телефон' });
    }
    if (result.rows.length === 0) return res.status(400).json({ error: 'User not found' });
    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash || DUMMY_PASSWORD_HASH);
    if (!user.password_hash || !validPassword) return res.status(400).json({ error: 'Invalid password' });
    const token = jwt.sign({ userId: user.id, email: user.email, pwdv: Number(user.password_version) || 1 }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, userId: user.id, email: user.email, name: user.name, phone: user.phone ?? null, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// ─── User profile ─────────────────────────────────────────────────────────────

app.get('/api/user/profile', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.user;
    const result = await pool.query('SELECT id, email, name, phone, is_verified, created_at FROM users WHERE id = $1', [userId]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});


// ─── User change password ─────────────────────────────────────────────────────

app.post('/api/user/change-password', authenticateToken, async (req, res) => {
  try {
    const userId = req.user && req.user.userId;
    if (!userId) {
      return res.status(403).json({ error: 'Доступно только клиентскому аккаунту' });
    }

    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Укажите текущий и новый пароль' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Новый пароль должен быть не короче 6 символов' });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'Новый пароль должен отличаться от текущего' });
    }

    const ip = clientIp(req);
    const ipLimit = takeRateToken('user-chpass:ip:' + ip, 20, 15 * 60 * 1000);
    if (!ipLimit.ok) {
      return res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
    }
    const userLimit = takeRateToken('user-chpass:uid:' + userId, 8, 15 * 60 * 1000);
    if (!userLimit.ok) {
      return res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
    }

    const result = await pool.query(
      'SELECT id, email, password_hash, password_version FROM users WHERE id = $1',
      [userId],
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Пользователь не найден' });
    }
    const user = result.rows[0];
    if (!user.password_hash) {
      return res.status(400).json({ error: 'Пароль ещё не задан. Используйте восстановление пароля.' });
    }

    const ok = await bcrypt.compare(currentPassword, user.password_hash);
    if (!ok) {
      return res.status(401).json({ error: 'Неверный текущий пароль' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await pool.query(
      `UPDATE users
       SET password_hash = $1,
           password_version = COALESCE(password_version, 1) + 1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING id, email, password_version`,
      [passwordHash, userId],
    );
    const next = updated.rows[0];
    const token = jwt.sign(
      { userId: next.id, email: next.email, pwdv: Number(next.password_version) || 1 },
      JWT_SECRET,
      { expiresIn: '7d' },
    );

    res.json({ success: true, message: 'Пароль обновлён', token });
  } catch (err) {
    console.error('POST /api/user/change-password', err);
    res.status(500).json({ error: 'Не удалось сменить пароль. Попробуйте позже.' });
  }
});

// Inserted only into the stage API. Phone is ignored on profile update.

app.patch('/api/user/profile', authenticateToken, async (req, res) => {
  try {
    const userId = req.user && req.user.userId;
    if (!userId) return res.status(403).json({ error: 'Доступно только клиентскому аккаунту' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'Укажите имя' });
    if (name.length > 80) return res.status(400).json({ error: 'Имя слишком длинное' });

    const updated = await pool.query(
      `UPDATE users
       SET name = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, email, name, phone, created_at`,
      [name, userId],
    );
    if (!updated.rows.length) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json(updated.rows[0]);
  } catch (err) {
    console.error('PATCH /api/user/profile', err);
    res.status(500).json({ error: 'Не удалось сохранить профиль' });
  }
});

app.post('/api/user/change-email/request', authenticateToken, async (req, res) => {
  try {
    const userId = req.user && req.user.userId;
    if (!userId) return res.status(403).json({ error: 'Доступно только клиентскому аккаунту' });
    const newEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return res.status(400).json({ error: 'Укажите корректный email' });
    }

    const ip = clientIp(req);
    const ipLimit = takeRateToken('user-email:ip:' + ip, 12, 15 * 60 * 1000);
    if (!ipLimit.ok) return res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });
    const userLimit = takeRateToken('user-email:uid:' + userId, 6, 15 * 60 * 1000);
    if (!userLimit.ok) return res.status(429).json({ error: 'Слишком много попыток. Попробуйте позже.' });

    const current = await pool.query('SELECT id, email FROM users WHERE id = $1', [userId]);
    if (!current.rows.length) return res.status(404).json({ error: 'Пользователь не найден' });
    if (String(current.rows[0].email || '').toLowerCase() === newEmail) {
      return res.status(400).json({ error: 'Это уже ваш email' });
    }
    const taken = await pool.query('SELECT id FROM users WHERE lower(email) = $1 AND id <> $2', [newEmail, userId]);
    if (taken.rows.length) return res.status(409).json({ error: 'Этот email уже занят' });

    const expiresAt = new Date(Date.now() + 10 * 60000);
    await pool.query(
      `UPDATE verification_codes SET is_used = true
       WHERE user_id = $1 AND code_type = 'change_email' AND is_used = false`,
      [userId],
    );
    let code = null;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const candidate = generateOtpCode();
      try {
        await pool.query(
          'INSERT INTO verification_codes (user_id, email, code, code_type, expires_at) VALUES ($1, $2, $3, $4, $5)',
          [userId, newEmail, candidate, 'change_email', expiresAt],
        );
        code = candidate;
      } catch (insertErr) {
        if (insertErr.code !== '23505') throw insertErr;
      }
    }
    if (!code) throw new Error('could not allocate verification code');
    sendVerificationEmail(newEmail, code);
    res.json({ success: true, message: 'Код отправлен на новый email' });
  } catch (err) {
    console.error('POST /api/user/change-email/request', err);
    res.status(500).json({ error: 'Не удалось отправить код' });
  }
});

app.post('/api/user/change-email/confirm', authenticateToken, async (req, res) => {
  try {
    const userId = req.user && req.user.userId;
    if (!userId) return res.status(403).json({ error: 'Доступно только клиентскому аккаунту' });
    const newEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!newEmail || !code) return res.status(400).json({ error: 'Укажите email и код' });
    if (rateLimited(res, [['user-email-confirm:uid:' + userId, 5, 10 * 60 * 1000]])) return;

    const row = await pool.query(
      `SELECT id FROM verification_codes
       WHERE user_id = $1 AND email = $2 AND code = $3 AND code_type = 'change_email'
         AND is_used = false AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1`,
      [userId, newEmail, code],
    );
    if (!row.rows.length) return res.status(400).json({ error: 'Неверный или просроченный код' });

    const taken = await pool.query('SELECT id FROM users WHERE lower(email) = $1 AND id <> $2', [newEmail, userId]);
    if (taken.rows.length) return res.status(409).json({ error: 'Этот email уже занят' });

    const updated = await pool.query(
      `UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2
       RETURNING id, email, password_version`,
      [newEmail, userId],
    );
    await pool.query('UPDATE verification_codes SET is_used = true WHERE id = $1', [row.rows[0].id]);
    const next = updated.rows[0];
    const token = jwt.sign(
      { userId: next.id, email: next.email, pwdv: Number(next.password_version) || 1 },
      JWT_SECRET,
      { expiresIn: '7d' },
    );
    res.json({ success: true, email: next.email, token });
  } catch (err) {
    console.error('POST /api/user/change-email/confirm', err);
    res.status(500).json({ error: 'Не удалось подтвердить email' });
  }
});

// ─── Bookings ─────────────────────────────────────────────────────────────────

app.get('/api/bookings', authenticateToken, async (req, res) => {
  try {
    const { userId } = req.user;
    await expireUnpaidPaymentHolds(pool, { userId });
    const result = await pool.query(
      `SELECT id, user_id, partner_venue_id, venue_ref, venue_name, venue_kind, venue_sport,
              venue_address, venue_emoji, venue_color, booking_date, booking_time,
              duration_minutes, price, status, payment_method, payment_status,
              payment_expires_at, code, created_at, refund_status
       , partner_meta, cancel_reason, cancel_reason_code
       FROM bookings WHERE user_id = $1 ORDER BY created_at DESC, id DESC`,
      [userId],
    );
    res.json({ bookings: result.rows.map(mapClientBookingRow) });
  } catch (err) {
    console.error('GET /api/bookings', err);
    res.status(500).json({ error: 'Server error' });
  }
});

function todayYmdMoscow() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function validateBookingInput({ date, time, durationMinutes, price }) {
  const dateStr = typeof date === 'string' ? date.slice(0, 10) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return 'Некорректная дата';
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) return 'Некорректная дата';
  if (dateStr < todayYmdMoscow()) return 'Нельзя забронировать на прошедшую дату';
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) return 'Некорректное время';
  const minutes = Number(durationMinutes);
  if (!Number.isInteger(minutes) || minutes < 15 || minutes > 24 * 60) return 'Некорректная длительность';
  const amount = Number(price);
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) return 'Некорректная стоимость';
  return null;
}

// Нижняя граница стоимости: самый дешёвый тариф площадки (час / пакет) за длительность,
// с учётом максимальной активной акции. Это защита от занижения цены клиентом,
// а не полный пересчёт: допускаются любые цены не ниже границы (доп. услуги, округления).
async function minimumVenuePrice(client, venueId, durationMinutes) {
  const [venue, timeRules, durationRules, promos] = await Promise.all([
    client.query('SELECT base_price_per_hour FROM partner_venues WHERE id = $1', [venueId]),
    client.query('SELECT price_per_hour FROM partner_venue_time_prices WHERE venue_id = $1', [venueId]),
    client.query('SELECT hours, price FROM partner_venue_duration_prices WHERE venue_id = $1', [venueId]),
    client.query(
      `SELECT discount_percent, discount_amount FROM partner_venue_promotions
       WHERE venue_id = $1 AND is_active = true
         AND (starts_at IS NULL OR starts_at <= CURRENT_DATE)
         AND (ends_at IS NULL OR ends_at >= CURRENT_DATE)`,
      [venueId],
    ),
  ]);
  const rates = [];
  const base = Number(venue.rows[0]?.base_price_per_hour);
  if (base > 0) rates.push(base);
  for (const r of timeRules.rows) if (Number(r.price_per_hour) > 0) rates.push(Number(r.price_per_hour));
  for (const r of durationRules.rows) {
    if (Number(r.hours) > 0 && Number(r.price) > 0) rates.push(Number(r.price) / Number(r.hours));
  }
  if (!rates.length) return 0;
  let floor = Math.floor(Math.min(...rates) * durationMinutes / 60);
  const maxPercent = Math.min(100, Math.max(0, ...promos.rows.map((r) => Number(r.discount_percent) || 0)));
  const maxAmount = Math.max(0, ...promos.rows.map((r) => Number(r.discount_amount) || 0));
  floor = Math.max(0, Math.floor(floor * (1 - maxPercent / 100)) - maxAmount);
  return floor;
}

app.post('/api/bookings', authenticateToken, async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    const { userId } = req.user;
    let {
      venueRef,
      venueName,
      venueKind = 'sport',
      venueSport,
      venueAddress,
      venueEmoji,
      venueColor,
      date,
      time,
      durationMinutes = 60,
      price,
      paymentMethod = 'online',
      guests = 1,
      comment,
      addOns,
      slots,
      priceConfirmed,
    } = req.body;
    const clientSubmittedPrice = price;

    if (!venueRef || !venueName || !date || !time) {
      return res.status(400).json({ error: 'Заполните обязательные поля брони' });
    }

    const userResult = await client.query('SELECT name, phone FROM users WHERE id = $1', [userId]);
    if (!userResult.rows.length) return res.status(404).json({ error: 'User not found' });
    const user = userResult.rows[0];
    if (!user.phone || !String(user.phone).trim()) {
      return res.status(400).json({ error: 'Укажите номер телефона в профиле для бронирования' });
    }

    let partnerVenueId = null;
    let partnerId = null;
    if (String(venueRef).startsWith('partner:')) {
      partnerVenueId = parseInt(String(venueRef).split(':')[1], 10);
      if (!Number.isFinite(partnerVenueId)) return res.status(400).json({ error: 'Неверная площадка' });
      const pv = await client.query(
        'SELECT id, partner_id, name, venue_kind, is_active FROM partner_venues WHERE id = $1',
        [partnerVenueId],
      );
      if (!pv.rows.length || !pv.rows[0].is_active) {
        return res.status(404).json({ error: 'Площадка не найдена' });
      }
      partnerId = pv.rows[0].partner_id;
    }

    const code = await generateUniqueBookingCode(client);
    const timeTo = addMinutesToTime(time, durationMinutes);
    // Online: ждём webhook/return ЮKassa. Paid только после payment.succeeded.
    let partnerStatus = 'pending';
    const paidAmount = 0;
    const { requestCallback } = req.body;
    const extrasComment = Array.isArray(addOns) && addOns.length
      ? `Доп. услуги: ${addOns.map((a) => a.name).join(', ')}`
      : null;
    const callbackNote = requestCallback ? '📞 Клиент просит перезвонить для подтверждения' : null;
    let fullComment = [callbackNote, comment, extrasComment].filter(Boolean).join('. ') || null;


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


    let serverKopecks = null;
    if (partnerMeta) {
      serverKopecks = toKopecks(price);
    } else {
      const problem = validateBookingInput({ date, time, durationMinutes, price: price == null ? 0 : price });
      if (problem) return res.status(400).json({ error: problem });
      durationMinutes = Number(durationMinutes);
      if (partnerVenueId) {
        const quote = await quotePartnerVenueBooking(client, {
          venueId: partnerVenueId,
          time,
          durationMinutes,
          slots,
          guests,
          addOns,
        });
        time = quote.time;
        durationMinutes = quote.durationMinutes;
        serverKopecks = quote.priceKopecks;
      } else {
        return res.status(400).json({ error: 'Не удалось рассчитать стоимость брони' });
      }
    }

    try {
      assertPriceConfirmed({
        clientPrice: clientPriceKopecks(clientSubmittedPrice),
        serverKopecks,
        priceConfirmed: Boolean(priceConfirmed),
      });
    } catch (priceErr) {
      if (priceErr && priceErr.code === PRICE_CHANGED_CODE) {
        return res.status(409).json({
          error: priceErr.message,
          code: PRICE_CHANGED_CODE,
          price: priceErr.price,
          previousPrice: priceErr.previousPrice,
        });
      }
      throw priceErr;
    }
    price = rublesIntFromKopecks(serverKopecks);

    await client.query('BEGIN');
    const isPoker = Boolean(partnerMeta && partnerMeta.partner === 'friendlypoker');
    let slotScope = null;
    if (partnerVenueId && !isPoker) slotScope = { partnerVenueId };
    else if (venueRef && !partnerMeta) slotScope = { venueRef };
    if (slotScope) {
      // Сериализуем бронирования одного слота: проверка конфликта и INSERT в одной транзакции под локом.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `slot:${slotScope.partnerVenueId ? 'pv:' + slotScope.partnerVenueId : 'ref:' + slotScope.venueRef}:${date}`,
      ]);
      const conflict = await hasBookingConflict(client, { ...slotScope, date, time, durationMinutes });
      if (conflict) {
        await client.query('ROLLBACK');
        return res.status(409).json({ error: 'Это время уже занято. Выберите другой слот.' });
      }
    }
    if (partnerMeta && partnerMeta.partner === 'friendlypoker') {
      await reservePokerSeat(client, partnerMeta);
    }

    const isOnlinePay = paymentMethod === 'online';
    const paymentStatus = isOnlinePay ? 'pending' : 'none';
    const paymentExpiresAt = isOnlinePay ? paymentHoldExpiresAt() : null;
    const bookingResult = await client.query(
      `INSERT INTO bookings (
        user_id, object_id, partner_venue_id, venue_ref, venue_name, venue_kind,
        venue_sport, venue_address, venue_emoji, venue_color, booking_date, booking_time,
        duration_minutes, price, status, payment_method, code, payment_status, payment_expires_at, partner_meta
      ) VALUES ($1, NULL, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'upcoming', $14, $15, $16, $17, $18)
      RETURNING *`,
      [
        userId, partnerVenueId, venueRef, venueName, venueKind, venueSport || null,
        venueAddress || null, venueEmoji || null, venueColor || null, date, time,
        durationMinutes, price, paymentMethod, code, paymentStatus, paymentExpiresAt,
        partnerMeta ? JSON.stringify(partnerMeta) : null,
      ],
    );

    if (partnerId) {
      await client.query(
        `INSERT INTO partner_bookings (
          partner_id, user_id, code, customer_name, customer_phone, venue_id, venue_name, venue_kind,
          date, time_from, time_to, guests, amount, paid_amount, payment_method, status, comment, request_callback
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
        [
          partnerId, userId, code, user.name || 'Клиент', user.phone || '', partnerVenueId, venueName, venueKind,
          date, time, timeTo, guests, price, paidAmount, paymentMethod, partnerStatus, fullComment,
          Boolean(requestCallback),
        ],
      );
    }

    await client.query('COMMIT');

    if (partnerId && partnerVenueId) {
      try {
        notifyManagerNewBooking(pool, {
          venueId: partnerVenueId,
          venueName,
          code,
          customerName: user.name || 'Клиент',
          customerPhone: user.phone || '',
          date,
          timeFrom: time,
          timeTo,
          amount: price,
          requestCallback: Boolean(requestCallback),
        });
      } catch (notifyErr) {
        console.error('telegram notify hook', notifyErr && notifyErr.message ? notifyErr.message : notifyErr);
      }
    }

    res.status(201).json({ booking: mapClientBookingRow(bookingResult.rows[0]) });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('POST /api/bookings', err);
    const status = err && err.status && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: err.status && err.status < 500 ? err.message : 'Не удалось создать бронь' });
  } finally {
    if (client) client.release();
  }
});

app.patch('/api/bookings/:id/cancel', authenticateToken, async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    const { userId } = req.user;
    const bookingId = parseInt(req.params.id, 10);
    if (!Number.isFinite(bookingId)) return res.status(400).json({ error: 'Неверный id' });

    const reasonCode = typeof req.body?.reasonCode === 'string' ? req.body.reasonCode.trim() : '';
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason) {
      return res.status(400).json({ error: 'Укажите причину отмены' });
    }

    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           cancel_reason = $3,
           cancel_reason_code = $4
       WHERE id = $1 AND user_id = $2 AND status != 'cancelled'
       RETURNING *`,
      [bookingId, userId, reason, reasonCode || null],
    );
    if (!result.rows.length) {
      const existing = await client.query(
        'SELECT * FROM bookings WHERE id = $1 AND user_id = $2',
        [bookingId, userId],
      );
      await client.query('ROLLBACK');
      const already = existing.rows[0];
      if (already && already.status === 'cancelled') {
        if (already.payment_status === 'succeeded' || already.refund_status) {
          try { await refundPaidBooking(already, pool); } catch (refundErr) {
            console.error('repeat cancel refund', refundErr);
          }
        }
        const fresh = await pool.query('SELECT * FROM bookings WHERE id = $1', [bookingId]);
        return res.json({ booking: mapClientBookingRow(fresh.rows[0] || already) });
      }
      return res.status(404).json({ error: 'Бронь не найдена' });
    }
    const row = result.rows[0];
    if (row.code) {
      await client.query(
        `UPDATE partner_bookings
         SET status = 'cancelled',
             cancel_reason = $2,
             cancel_reason_code = $3
         WHERE code = $1 AND status != 'cancelled'`,
        [row.code, reason, reasonCode || null],
      );
    }
    const partnerCancel = row ? await cancelBasseinyRecord(pool, row) : null;
    await client.query('COMMIT');
    if (partnerCancel && partnerCancel.ok && partnerCancel.meta && row?.id) {
      await pool.query('UPDATE bookings SET partner_meta = $2::jsonb WHERE id = $1', [
        row.id,
        JSON.stringify(partnerCancel.meta),
      ]);
    }
    let cancelledBooking = row;
    if (row && row.payment_method !== 'cash' && (row.payment_status === 'succeeded' || row.yookassa_payment_id)) {
      try {
        await refundPaidBooking(row, pool);
        const refunded = await pool.query('SELECT * FROM bookings WHERE id = $1', [row.id]);
        if (refunded.rows[0]) cancelledBooking = refunded.rows[0];
      } catch (refundErr) {
        console.error('booking refund', refundErr);
      }
    }
    res.json({ booking: mapClientBookingRow(cancelledBooking) });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('PATCH /api/bookings/:id/cancel', err);
    res.status(500).json({ error: 'Не удалось отменить бронь' });
  } finally {
    if (client) client.release();
  }
});

// ─── Objects ──────────────────────────────────────────────────────────────────

app.get('/api/objects', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM objects');
    res.json({ objects: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// ─── Partner application ──────────────────────────────────────────────────────

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

app.post('/api/partners/apply', async (req, res) => {
  try {
    if (rateLimited(res, [['partner-apply:ip:' + clientIp(req), 5, 60 * 60 * 1000]])) return;

    const body = req.body || {};
    const field = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max + 1) : '');
    const venueName = field(body.venueName, 200);
    const venueType = field(body.venueType, 100);
    const city = field(body.city, 100);
    const contactName = field(body.contactName, 200);
    const phone = field(body.phone, 40);
    const email = field(body.email, 200);

    if (!venueName || !contactName || !phone) {
      return res.status(400).json({ error: 'Заполните название площадки, контактное лицо и телефон' });
    }
    if (
      venueName.length > 200 || venueType.length > 100 || city.length > 100
      || contactName.length > 200 || phone.length > 40 || email.length > 200
    ) {
      return res.status(400).json({ error: 'Слишком длинное значение в заявке' });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Укажите корректный email' });
    }

    await pool.query(
      'INSERT INTO partner_applications (venue_name, venue_type, city, contact_name, phone, email) VALUES ($1, $2, $3, $4, $5, $6)',
      [venueName, venueType, city, contactName, phone, email]
    );

    try {
      const resend = new Resend(process.env.RESEND_API_KEY);
      await resend.emails.send({
        from: 'BookinGo <noreply@bookingo.ru>',
        to: process.env.PARTNER_APPLICATIONS_EMAIL || 'contact.bookingo@mail.ru',
        subject: 'Новая заявка партнёра!',
        html: '<h2>Новая заявка</h2><p><b>Площадка:</b> ' + escapeHtml(venueName)
          + '</p><p><b>Тип:</b> ' + escapeHtml(venueType)
          + '</p><p><b>Город:</b> ' + escapeHtml(city)
          + '</p><p><b>Контакт:</b> ' + escapeHtml(contactName)
          + '</p><p><b>Телефон:</b> ' + escapeHtml(phone)
          + '</p><p><b>Email:</b> ' + escapeHtml(email) + '</p>'
      });
    } catch (mailErr) {
      console.error('partners/apply email', mailErr && mailErr.message ? mailErr.message : mailErr);
    }
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit' });
  }
});

// ─── Partner login ────────────────────────────────────────────────────────────

app.post('/api/partner/login', async (req, res) => {
  try {
    const { login, password } = req.body;
    if (!login || !login.trim() || !password) {
      return res.status(400).json({ error: 'Логин и пароль обязательны' });
    }
    const normalizedLogin = login.trim().toLowerCase();
    if (rateLimited(res, [
      ['partner-login:ip:' + clientIp(req), 60, 15 * 60 * 1000],
      ['partner-login:id:' + normalizedLogin, 10, 15 * 60 * 1000],
    ])) return;

    // 1) owner
    const ownerResult = await pool.query(
      'SELECT * FROM partners WHERE LOWER(login) = $1 AND status = $2',
      [normalizedLogin, 'active']
    );
    if (ownerResult.rows.length) {
      const partner = ownerResult.rows[0];
      const ok = await bcrypt.compare(password, partner.password_hash);
      if (!ok) return res.status(401).json({ error: 'Неверный логин или пароль' });
      const token = jwt.sign(
        { partnerId: partner.id, role: 'owner', ct: credentialTag(partner.password_hash) },
        JWT_SECRET,
        { expiresIn: '7d' }
      );
      return res.json({ token, role: 'owner' });
    }

    // 2) staff
    const staffResult = await pool.query(
      'SELECT s.*, p.company_name FROM partner_staff s JOIN partners p ON p.id = s.partner_id WHERE LOWER(s.login) = $1',
      [normalizedLogin]
    );
    if (!staffResult.rows.length) {
      return res.status(401).json({ error: 'Неверный логин или пароль' });
    }
    const staff = staffResult.rows[0];
    const ok = await bcrypt.compare(password, staff.password_hash);
    if (!ok) return res.status(401).json({ error: 'Неверный логин или пароль' });
    if (!staff.is_active) {
      return res.status(403).json({ error: 'Доступ отключён' });
    }
    await pool.query('UPDATE partner_staff SET last_login_at = NOW() WHERE id = $1', [staff.id]);
    const token = jwt.sign(
      { partnerId: staff.partner_id, role: 'manager', staffId: staff.id, ct: credentialTag(staff.password_hash) },
      JWT_SECRET,
      { expiresIn: '7d' }
    );
    return res.json({ token, role: 'manager' });
  } catch (err) {
    console.error('POST /api/partner/login', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// ─── Partner profile ──────────────────────────────────────────────────────────

app.get('/api/partner/profile', authenticateToken, async (req, res) => {
  try {
    const { partnerId, role, staffId } = req.user;

    if (role === 'manager') {
      const result = await pool.query(
        'SELECT s.id, s.name, s.login, s.is_active, p.company_name, p.status AS partner_status FROM partner_staff s JOIN partners p ON p.id = s.partner_id WHERE s.id = $1 AND s.partner_id = $2',
        [staffId, partnerId]
      );
      if (!result.rows.length) return res.status(404).json({ error: 'Профиль не найден' });
      const row = result.rows[0];
      return res.json({
        id: row.id,
        company_name: row.company_name,
        login: row.login,
        name: row.name,
        role: 'manager',
        staff_id: row.id,
        status: row.is_active ? (row.partner_status || 'active') : 'disabled',
      });
    }

    const result = await pool.query(
      'SELECT id, company_name, login, email, phone, city, commission_percent, status FROM partners WHERE id = $1',
      [partnerId]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Профиль не найден' });
    const p = result.rows[0];
    return res.json({
      id: p.id,
      company_name: p.company_name,
      login: p.login,
      email: p.email,
      phone: p.phone,
      city: p.city,
      commission_percent: p.commission_percent,
      status: p.status,
      role: 'owner',
    });
  } catch (err) {
    console.error('GET /api/partner/profile', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// ─── Partner bookings ─────────────────────────────────────────────────────────

app.get('/api/partner/bookings', authenticateToken, async (req, res) => {
  try {
    const { partnerId, role, staffId } = req.user;
    let result;
    if (role === 'manager' && staffId != null) {
      result = await pool.query(
        `SELECT pb.*
         FROM partner_bookings pb
         LEFT JOIN partner_venues pv ON pv.id = pb.venue_id
         WHERE pb.partner_id = $1
           AND (
             pb.venue_id IN (
               SELECT id FROM partner_venues
               WHERE partner_id = $1 AND managed_by_staff_id = $2
             )
             OR (
               pb.venue_id IS NULL
               AND EXISTS (
                 SELECT 1 FROM partner_venues pv2
                 WHERE pv2.partner_id = $1
                   AND pv2.managed_by_staff_id = $2
                   AND pv2.name = pb.venue_name
               )
             )
           )
         ORDER BY CASE WHEN pb.status = 'pending' THEN 0 ELSE 1 END, pb.created_at DESC, pb.date DESC, pb.time_from DESC`,
        [partnerId, staffId],
      );
    } else {
      result = await pool.query(
        `SELECT * FROM partner_bookings WHERE partner_id = $1 ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC, date DESC, time_from DESC`,
        [partnerId],
      );
    }
    res.json({ bookings: result.rows.map(mapBookingRow) });
  } catch (err) {
    console.error('GET /api/partner/bookings', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

app.patch('/api/partner/bookings/:id/status', authenticateToken, requirePartner, async (req, res) => {
  let client;
  try {
    client = await pool.connect();
    const { partnerId, role, staffId } = req.user;
    const bookingId = parseInt(req.params.id, 10);
    const nextStatus = req.body?.status;
    if (!Number.isFinite(bookingId)) {
      return res.status(400).json({ error: 'Неверный id' });
    }

    if (!nextStatus) {
      return res.status(400).json({ error: 'Поле status обязательно' });
    }

    await client.query('BEGIN');

    const currentResult = await client.query(
      'SELECT * FROM partner_bookings WHERE id = $1 AND partner_id = $2 FOR UPDATE',
      [bookingId, partnerId]
    );
    if (!currentResult.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Бронь не найдена' });
    }

    const current = currentResult.rows[0];
    if (role === 'manager' && staffId != null) {
      let allowedVenue = false;
      if (current.venue_id != null) {
        const own = await client.query(
          'SELECT 1 FROM partner_venues WHERE id = $1 AND partner_id = $2 AND managed_by_staff_id = $3',
          [current.venue_id, partnerId, staffId],
        );
        allowedVenue = own.rows.length > 0;
      } else {
        const own = await client.query(
          'SELECT 1 FROM partner_venues WHERE partner_id = $1 AND managed_by_staff_id = $2 AND name = $3',
          [partnerId, staffId, current.venue_name],
        );
        allowedVenue = own.rows.length > 0;
      }
      if (!allowedVenue) {
        await client.query('ROLLBACK');
        return res.status(403).json({ error: 'Нет доступа к этой брони' });
      }
    }
    const allowed = BOOKING_TRANSITIONS[current.status] || [];

    if (!allowed.includes(nextStatus)) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Недопустимый переход статуса' });
    }

    const paidAmount = (nextStatus === 'paid' || nextStatus === 'completed')
      ? current.amount
      : current.paid_amount;

    const updatedResult = await client.query(
      `UPDATE partner_bookings SET status = $1::varchar(50), paid_amount = $2, completed_at = CASE WHEN $1::text = 'completed' THEN COALESCE(completed_at, NOW()) ELSE completed_at END WHERE id = $3 AND partner_id = $4 RETURNING *`,
      [nextStatus, paidAmount, bookingId, partnerId]
    );

    const changedByType = role === 'manager' ? 'staff' : 'owner';
    const changedById = role === 'manager' ? staffId : partnerId;
    try {
      await client.query(
        'INSERT INTO booking_status_log (booking_id, from_status, to_status, changed_by_type, changed_by_id) VALUES ($1, $2, $3, $4, $5)',
        [bookingId, current.status, nextStatus, changedByType, changedById ?? null]
      );
    } catch (logErr) {
      console.warn('booking_status_log insert skipped:', logErr.message);
    }

    let refundRow = null;
    if (nextStatus === 'cancelled') {
      const reason = 'Отменено площадкой';
      const reasonCode = 'partner_cancelled';
      await client.query(
        'UPDATE partner_bookings SET cancel_reason = $2, cancel_reason_code = $3 WHERE id = $1',
        [bookingId, reason, reasonCode],
      );
      if (current.code) {
        const clientBooking = await client.query(
          `UPDATE bookings
           SET status = 'cancelled', cancel_reason = $2, cancel_reason_code = $3
           WHERE code = $1 AND status != 'cancelled'
           RETURNING *`,
          [current.code, reason, reasonCode],
        );
        const cb = clientBooking.rows[0];
        if (cb && cb.payment_method !== 'cash' && (cb.payment_status === 'succeeded' || cb.yookassa_payment_id)) refundRow = cb;
      }
    }

    await client.query('COMMIT');
    if (refundRow) {
      try {
        const refund = await refundPaidBooking(refundRow, pool);
        if (!(refund && (refund.ok || refund.already))) {
          console.error('PARTNER_CANCEL refund not completed, manual action required, booking', refundRow.id);
        }
      } catch (refundErr) {
        console.error('PARTNER_CANCEL refund error, manual action required, booking', refundRow.id, refundErr && refundErr.message ? refundErr.message : refundErr);
      }
    }
    res.json({ booking: mapBookingRow(updatedResult.rows[0]) });
  } catch (err) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('PATCH /api/partner/bookings/:id/status', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    if (client) client.release();
  }
});

// ─── Partner staff CRUD ───────────────────────────────────────────────────────

app.get('/api/partner/staff', authenticateToken, requireOwner, async (req, res) => {
  try {
    const { partnerId } = req.user;
    const result = await pool.query(
      'SELECT id, name, login, is_active, created_at, last_login_at FROM partner_staff WHERE partner_id = $1 ORDER BY created_at DESC',
      [partnerId]
    );
    res.json({ staff: result.rows.map(mapStaffRow) });
  } catch (err) {
    console.error('GET /api/partner/staff', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

app.post('/api/partner/staff', authenticateToken, requireOwner, async (req, res) => {
  try {
    const { partnerId } = req.user;
    const { name, login, password } = req.body;

    if (!name || !name.trim() || !login || !login.trim() || !password) {
      return res.status(400).json({ error: 'name, login и password обязательны' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Пароль должен быть не короче 6 символов' });
    }
    const taken = await isLoginTaken(login);
    if (taken) {
      return res.status(409).json({ error: 'Такой логин уже занят' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO partner_staff (partner_id, name, login, password_hash, is_active) VALUES ($1, $2, $3, $4, true) RETURNING id, name, login, is_active, created_at, last_login_at',
      [partnerId, name.trim(), login.trim().toLowerCase(), passwordHash]
    );
    res.status(201).json({ staff: mapStaffRow(result.rows[0]) });
  } catch (err) {
    console.error('POST /api/partner/staff', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

app.patch('/api/partner/staff/:id', authenticateToken, requireOwner, async (req, res) => {
  try {
    const { partnerId } = req.user;
    const staffId = req.params.id;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'Поле isActive обязательно (boolean)' });
    }

    const result = await pool.query(
      'UPDATE partner_staff SET is_active = $1 WHERE id = $2 AND partner_id = $3 RETURNING id, name, login, is_active, created_at, last_login_at',
      [isActive, staffId, partnerId]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Сотрудник не найден' });
    }
    res.json({ staff: mapStaffRow(result.rows[0]) });
  } catch (err) {
    console.error('PATCH /api/partner/staff/:id', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

app.delete('/api/partner/staff/:id', authenticateToken, requireOwner, async (req, res) => {
  try {
    const { partnerId } = req.user;
    const staffId = req.params.id;
    const result = await pool.query(
      'DELETE FROM partner_staff WHERE id = $1 AND partner_id = $2 RETURNING id',
      [staffId, partnerId]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: 'Сотрудник не найден' });
    }
    res.sendStatus(200);
  } catch (err) {
    console.error('DELETE /api/partner/staff/:id', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// ─── Partner change password ──────────────────────────────────────────────────

app.post('/api/partner/change-password', authenticateToken, async (req, res) => {
  try {
    const { partnerId, role, staffId } = req.user;
    const { currentPassword, newPassword, newLogin } = req.body;

    if (!currentPassword || !newPassword || !newLogin || !newLogin.trim()) {
      return res.status(400).json({ error: 'currentPassword, newPassword и newLogin обязательны' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'Новый пароль должен быть не короче 6 символов' });
    }

    const normalizedLogin = newLogin.trim().toLowerCase();

    if (role === 'manager') {
      const staffResult = await pool.query(
        'SELECT * FROM partner_staff WHERE id = $1 AND partner_id = $2',
        [staffId, partnerId]
      );
      if (!staffResult.rows.length) return res.status(404).json({ error: 'Профиль не найден' });
      const staffRow = staffResult.rows[0];
      const ok = await bcrypt.compare(currentPassword, staffRow.password_hash);
      if (!ok) return res.status(401).json({ error: 'Неверный текущий пароль' });
      const loginTaken = await isLoginTaken(normalizedLogin, { excludeStaffId: staffId });
      if (loginTaken) {
        return res.status(409).json({ error: 'Такой логин уже занят' });
      }
      const passwordHash = await bcrypt.hash(newPassword, 10);
      await pool.query(
        'UPDATE partner_staff SET login = $1, password_hash = $2 WHERE id = $3',
        [normalizedLogin, passwordHash, staffId]
      );
      const nextToken = jwt.sign(
        { partnerId, role: 'manager', staffId, ct: credentialTag(passwordHash) },
        JWT_SECRET,
        { expiresIn: '7d' },
      );
      return res.json({ success: true, message: 'Данные обновлены', token: nextToken });
    }

    const partnerResult = await pool.query('SELECT * FROM partners WHERE id = $1', [partnerId]);
    if (!partnerResult.rows.length) return res.status(404).json({ error: 'Профиль не найден' });
    const partner = partnerResult.rows[0];
    const ok = await bcrypt.compare(currentPassword, partner.password_hash);
    if (!ok) return res.status(401).json({ error: 'Неверный текущий пароль' });
    const loginTaken = await isLoginTaken(normalizedLogin, { excludePartnerId: partnerId });
    if (loginTaken) {
      return res.status(409).json({ error: 'Такой логин уже занят' });
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'UPDATE partners SET login = $1, password_hash = $2 WHERE id = $3',
      [normalizedLogin, passwordHash, partnerId]
    );
    const nextToken = jwt.sign(
      { partnerId, role: 'owner', ct: credentialTag(passwordHash) },
      JWT_SECRET,
      { expiresIn: '7d' },
    );
    res.json({ success: true, message: 'Данные обновлены', token: nextToken });
  } catch (err) {
    console.error('POST /api/partner/change-password', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// ─── Partner venues CRUD ──────────────────────────────────────────────────────


app.get('/api/availability', async (req, res) => {
  try {
    const { venueRef, date, duration, step } = req.query;
    if (!venueRef || !date) {
      return res.status(400).json({ error: 'venueRef и date обязательны' });
    }
    const dateYmd = String(date).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateYmd)) {
      return res.status(400).json({ error: 'Укажите date в формате YYYY-MM-DD' });
    }
    const durationMinutes = Math.max(15, parseInt(String(duration || '60'), 10) || 60);
    const stepMinutes = Math.max(15, parseInt(String(step || '30'), 10) || 30);

    const partnerMatch = String(venueRef).match(/^partner:(\d+)$/);
    let partnerVenueId = null;
    let timePriceRules = [];
    let basePrice = 0;

    if (partnerMatch) {
      partnerVenueId = parseInt(partnerMatch[1], 10);
      const venueRes = await pool.query(
        'SELECT id, base_price_per_hour, is_active FROM partner_venues WHERE id = $1',
        [partnerVenueId],
      );
      if (!venueRes.rows.length || !venueRes.rows[0].is_active) {
        return res.status(404).json({ error: 'Площадка не найдена' });
      }
      basePrice = Number(venueRes.rows[0].base_price_per_hour) || 0;
      const timeRes = await pool.query(
        'SELECT time_from, time_to, price_per_hour FROM partner_venue_time_prices WHERE venue_id = $1 ORDER BY id',
        [partnerVenueId],
      );
      timePriceRules = timeRes.rows.map((r) => ({
        timeFrom: String(r.time_from).slice(0, 5),
        timeTo: String(r.time_to).slice(0, 5),
        pricePerHour: Number(r.price_per_hour),
      }));
    }

    const availability = await computeVenueAvailability(pool, {
      partnerVenueId,
      venueRef: partnerVenueId ? undefined : String(venueRef),
      date: dateYmd,
      durationMinutes,
      stepMinutes,
      timePriceRules,
      basePrice,
    });
    res.json(availability);
  } catch (err) {
    console.error('GET /api/availability', err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});


registerPublicVenueRoutes(app, pool);
registerPartnerVenueRoutes(app, pool, { authenticateToken, requireOwner, requirePartner });
registerPartnerPromotionRoutes(app, pool, {
  authenticateToken,
  requirePartner,
  helpers: {
    toISO: (value) => (value instanceof Date ? value.toISOString() : value ? new Date(value).toISOString() : null),
    toTimeHHMM: (value) => (value ? String(value).slice(0, 5) : ''),
  },
});

registerReviewRoutes(app, pool, { authenticateToken, requirePartner });
registerClientReviewRoutes(app, pool, { authenticateToken, requirePartner });

// ─── Start ────────────────────────────────────────────────────────────────────



async function ensurePartnerBookingVenueId() {
  try {
    await pool.query('ALTER TABLE partner_bookings ADD COLUMN IF NOT EXISTS venue_id INTEGER');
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
    await pool.query('ALTER TABLE partner_bookings ADD COLUMN IF NOT EXISTS request_callback BOOLEAN DEFAULT false');
    await pool.query('ALTER TABLE partner_bookings ADD COLUMN IF NOT EXISTS cancel_reason TEXT');
    await pool.query('ALTER TABLE partner_bookings ADD COLUMN IF NOT EXISTS cancel_reason_code TEXT');
    await pool.query('ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_reason TEXT');
    await pool.query('ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_reason_code TEXT');
    await pool.query(`UPDATE partner_bookings SET request_callback = true WHERE request_callback IS NOT TRUE AND comment ILIKE '%📞%'`);
    await pool.query(`
      UPDATE partner_bookings pb
      SET venue_id = pv.id
      FROM partner_venues pv
      WHERE pb.venue_id IS NULL
        AND pb.partner_id = pv.partner_id
        AND pb.venue_name = pv.name
    `);
  } catch (e) {
    console.error('ensurePartnerBookingVenueId', e.message);
  }
}
const startupTasks = [ensurePartnerBookingVenueId()];


registerTelegramRoutes(app, pool, { authenticateToken, requirePartner });
startupTasks.push(
  ensureTelegramTables(pool).catch((e) => console.error('ensureTelegramTables', e && e.message ? e.message : e)),
);

startupTasks.push(
  ensurePaymentHoldColumn(pool).catch((err) => console.error('ensurePaymentHoldColumn', err)),
);
startupTasks.push(
  ensureRefundColumns(pool).catch((err) => console.error('ensureRefundColumns', err)),
);
registerYookassaRoutes(app, pool, { authenticateToken });
registerBasseinyRoutes(app, pool);
registerFriendlyPokerRoutes(app, pool);

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err && err.status >= 400 && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('Unhandled express error', err);
  res.status(status).json({ error: status === 500 ? 'Server error' : 'Bad request' });
});

if (process.env.NODE_ENV !== 'test') {
  process.on('unhandledRejection', (reason) => {
    console.error('unhandledRejection', reason);
  });
}

export { app, pool };
export const ready = Promise.allSettled(startupTasks);

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log('BookinGo API running on port ' + PORT);
  });
  const sweepMs = Number(process.env.PAYMENT_HOLD_SWEEP_MS ?? 60000);
  if (sweepMs > 0) startPaymentHoldSweeper(pool, sweepMs);
  startRefundRetrySweeper(pool, 60000);
}
