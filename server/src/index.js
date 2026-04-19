const express = require('express');
const http = require('http');
const https = require('https');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const { router: authRouter } = require('./routes/auth');
const streamsRouter = require('./routes/streams');
const setupSignaling = require('./signaling');
const { initDB } = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }
});

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());

app.use('/api/auth', authRouter);
app.use('/api/streams', streamsRouter);
app.get('/api/health', (_, res) => res.json({ ok: true, ts: Date.now() }));

setupSignaling(io);

// Serve built client in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../../client/dist')));
  app.get('*', (_, res) => res.sendFile(path.join(__dirname, '../../client/dist/index.html')));
}

// ── Self-ping — не даём Render засыпать ───────────────────────────────────────
function startKeepAlive() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (!url) { console.log('ℹ️  RENDER_EXTERNAL_URL не задан — self-ping отключён'); return; }

  const pingUrl = `${url}/api/health`;
  console.log(`💓 Self-ping запущен → ${pingUrl} каждые 14 минут`);

  setInterval(() => {
    const req = (pingUrl.startsWith('https') ? https : http).get(pingUrl, (res) => {
      console.log(`💓 Ping: ${res.statusCode}`);
    });
    req.on('error', (e) => console.error('Ping error:', e.message));
    req.end();
  }, 14 * 60 * 1000); // каждые 14 минут (Render засыпает через 15)
}

const PORT = process.env.PORT || 3001;

initDB().then(() => {
  server.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    startKeepAlive();
  });
}).catch(err => {
  console.error('❌ Database init failed:', err);
  process.exit(1);
});
