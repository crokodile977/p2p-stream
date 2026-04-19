const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
});

// Создаём таблицы при старте
async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      avatar_url TEXT,
      created_at INTEGER DEFAULT EXTRACT(EPOCH FROM NOW())
    );
    CREATE TABLE IF NOT EXISTS streams (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      category TEXT DEFAULT 'general',
      thumbnail_url TEXT,
      status TEXT DEFAULT 'offline',
      viewer_count INTEGER DEFAULT 0,
      started_at INTEGER,
      ended_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS stream_keys (
      user_id TEXT PRIMARY KEY REFERENCES users(id),
      stream_key TEXT UNIQUE NOT NULL
    );
  `);
  console.log('✅ Database ready');
}

const db = {
  // ── Users ──────────────────────────────────────────────────────────
  getUserByEmail: async (email) => {
    const r = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
    return r.rows[0] || null;
  },
  getUserByUsername: async (username) => {
    const r = await pool.query('SELECT * FROM users WHERE username=$1', [username]);
    return r.rows[0] || null;
  },
  getUserById: async (id) => {
    const r = await pool.query('SELECT * FROM users WHERE id=$1', [id]);
    return r.rows[0] || null;
  },
  createUser: async ({ id, username, email, password_hash }) => {
    await pool.query(
      'INSERT INTO users (id, username, email, password_hash) VALUES ($1,$2,$3,$4)',
      [id, username, email, password_hash]
    );
  },

  // ── Stream keys ────────────────────────────────────────────────────
  getStreamKey: async (user_id) => {
    const r = await pool.query('SELECT * FROM stream_keys WHERE user_id=$1', [user_id]);
    return r.rows[0] || null;
  },
  createStreamKey: async ({ user_id, stream_key }) => {
    await pool.query('INSERT INTO stream_keys (user_id, stream_key) VALUES ($1,$2)', [user_id, stream_key]);
  },

  // ── Streams ────────────────────────────────────────────────────────
  getStreamById: async (id) => {
    const r = await pool.query(`
      SELECT s.*, u.username, u.avatar_url
      FROM streams s JOIN users u ON s.user_id = u.id
      WHERE s.id=$1`, [id]);
    return r.rows[0] || null;
  },
  getLiveStreams: async ({ category, search } = {}) => {
    let q = `SELECT s.*, u.username FROM streams s JOIN users u ON s.user_id=u.id WHERE s.status='live'`;
    const params = [];
    if (category && category !== 'all') { params.push(category); q += ` AND s.category=$${params.length}`; }
    if (search) { params.push(`%${search}%`); q += ` AND (s.title ILIKE $${params.length} OR u.username ILIKE $${params.length})`; }
    q += ' ORDER BY s.viewer_count DESC, s.started_at DESC LIMIT 50';
    const r = await pool.query(q, params);
    return r.rows;
  },
  getActiveStreamByUser: async (user_id) => {
    const r = await pool.query(`SELECT * FROM streams WHERE user_id=$1 AND status!='ended' ORDER BY started_at DESC LIMIT 1`, [user_id]);
    return r.rows[0] || null;
  },
  createStream: async ({ id, user_id, title, description, category }) => {
    const r = await pool.query(
      `INSERT INTO streams (id, user_id, title, description, category) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [id, user_id, title, description || '', category || 'general']
    );
    return r.rows[0];
  },
  updateStream: async (id, updates) => {
    const fields = Object.keys(updates);
    const values = Object.values(updates);
    const set = fields.map((f, i) => `${f}=$${i + 2}`).join(', ');
    const r = await pool.query(`UPDATE streams SET ${set} WHERE id=$1 RETURNING *`, [id, ...values]);
    return r.rows[0];
  },
  setStreamLive: async (id) => {
    await pool.query(`UPDATE streams SET status='live', started_at=EXTRACT(EPOCH FROM NOW()) WHERE id=$1`, [id]);
  },
  setStreamEnded: async (id) => {
    await pool.query(`UPDATE streams SET status='ended', ended_at=EXTRACT(EPOCH FROM NOW()), viewer_count=0 WHERE id=$1`, [id]);
  },
  setViewerCount: async (id, count) => {
    await pool.query('UPDATE streams SET viewer_count=$1 WHERE id=$2', [count, id]);
  }
};

module.exports = { db, initDB };
