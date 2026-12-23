import { beforeEach, describe, expect, it } from 'vitest';
import { api, db, resetDb } from './helpers.js';

describe('POST /api/auth/register', () => {
  beforeEach(async () => {
    await resetDb();
  });

  it('rejects an email without @ and does not create a user', async () => {
    const client = await api();
    const res = await client.post('/api/auth/register').send({
      email: 'bad',
      password: 'secret12',
      name: 'Audit',
      phone: '+79990001122',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/email/i);
    expect(res.body.token).toBeUndefined();
    const pool = await db();
    const users = await pool.query('SELECT id FROM users WHERE email = $1', ['bad']);
    expect(users.rows).toHaveLength(0);
  });

  it('creates a user for a valid email and returns a token', async () => {
    const client = await api();
    const res = await client.post('/api/auth/register').send({
      email: 'audit-user@example.com',
      password: 'secret12',
      name: 'Audit',
      phone: '+79990001122',
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.email).toBe('audit-user@example.com');
  });
});
