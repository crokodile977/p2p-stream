const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'p2p-stream-secret-change-in-prod';

function generateStreamKey() { return 'sk_' + uuidv4().replace(/-/g, ''); }

router.post('/register', async (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password) return res.status(400).json({ error: 'Все поля обязательны' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль минимум 6 символов' });

  try {
    if (await db.getUserByEmail(email.toLowerCase())) return res.status(409).json({ error: 'Email уже занят' });
    if (await db.getUserByUsername(username.trim())) return res.status(409).json({ error: 'Username уже занят' });

    const hash = await bcrypt.hash(password, 10);
    const id = uuidv4();
    await db.createUser({ id, username: username.trim(), email: email.trim().toLowerCase(), password_hash: hash });
    await db.createStreamKey({ user_id: id, stream_key: generateStreamKey() });

    const token = jwt.sign({ id, username: username.trim() }, JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, user: { id, username: username.trim(), email: email.trim().toLowerCase() } });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email и пароль обязательны' });
  const user = await db.getUserByEmail(email.toLowerCase());
  if (!user) return res.status(401).json({ error: 'Неверный email или пароль' });
  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Неверный email или пароль' });
  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '30d' });
  res.json({ token, user: { id: user.id, username: user.username, email: user.email } });
});

router.get('/me', requireAuth, async (req, res) => {
  const user = await db.getUserById(req.user.id);
  const keyRow = await db.getStreamKey(req.user.id);
  res.json({ id: user.id, username: user.username, email: user.email, stream_key: keyRow?.stream_key });
});

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'Не авторизован' });
  try { req.user = jwt.verify(header.replace('Bearer ', ''), JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Токен недействителен' }); }
}

module.exports = { router, requireAuth, JWT_SECRET };
