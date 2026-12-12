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

    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60000);
    await pool.query(
      `UPDATE verification_codes SET is_used = true
       WHERE user_id = $1 AND code_type = 'change_email' AND is_used = false`,
      [userId],
    );
    await pool.query(
      'INSERT INTO verification_codes (user_id, email, code, code_type, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [userId, newEmail, code, 'change_email', expiresAt],
    );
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
