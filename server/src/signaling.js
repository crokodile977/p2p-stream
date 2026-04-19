const jwt = require('jsonwebtoken');
const { db } = require('./db');
const { JWT_SECRET } = require('./routes/auth');

const activeStreams = new Map();

module.exports = function setupSignaling(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (token) { try { socket.user = jwt.verify(token, JWT_SECRET); } catch {} }
    next();
  });

  io.on('connection', (socket) => {

    // BROADCASTER
    socket.on('broadcast:start', async ({ streamId }) => {
      if (!socket.user) return socket.emit('error', 'Не авторизован');
      await db.setStreamLive(streamId);
      socket.join(`stream:${streamId}`);
      activeStreams.set(streamId, { broadcasterId: socket.user.id, broadcasterSocketId: socket.id, viewerCount: 0 });
      io.emit('catalog:stream_live', { streamId });
      socket.emit('broadcast:started', { streamId });
    });

    socket.on('broadcast:answer', ({ viewerSocketId, answer }) => {
      io.to(viewerSocketId).emit('viewer:answer', { answer });
    });
    socket.on('broadcast:ice', ({ viewerSocketId, candidate }) => {
      io.to(viewerSocketId).emit('viewer:ice', { candidate });
    });
    socket.on('broadcast:stop', async ({ streamId }) => {
      if (socket.user) await endStream(streamId, io);
      socket.emit('broadcast:stopped');
    });

    // VIEWER
    socket.on('viewer:join', async ({ streamId }) => {
      const stream = activeStreams.get(streamId);
      if (!stream) return socket.emit('error', 'Стрим недоступен');
      socket.join(`stream:${streamId}`);
      socket.data.watchingStream = streamId;
      io.to(stream.broadcasterSocketId).emit('broadcast:viewer_joined', {
        viewerSocketId: socket.id,
        viewerName: socket.user?.username || 'Аноним'
      });
      stream.viewerCount++;
      await db.setViewerCount(streamId, stream.viewerCount);
      io.to(`stream:${streamId}`).emit('stream:viewer_count', { count: stream.viewerCount });
    });

    socket.on('viewer:offer', ({ streamId, offer }) => {
      const stream = activeStreams.get(streamId);
      if (stream) io.to(stream.broadcasterSocketId).emit('broadcast:viewer_offer', { viewerSocketId: socket.id, offer });
    });
    socket.on('viewer:ice', ({ streamId, candidate }) => {
      const stream = activeStreams.get(streamId);
      if (stream) io.to(stream.broadcasterSocketId).emit('broadcast:viewer_ice', { viewerSocketId: socket.id, candidate });
    });

    // P2P RELAY
    socket.on('relay:offer', ({ targetSocketId, offer, streamId }) => { io.to(targetSocketId).emit('relay:offer', { fromSocketId: socket.id, offer, streamId }); });
    socket.on('relay:answer', ({ targetSocketId, answer }) => { io.to(targetSocketId).emit('relay:answer', { fromSocketId: socket.id, answer }); });
    socket.on('relay:ice', ({ targetSocketId, candidate }) => { io.to(targetSocketId).emit('relay:ice', { fromSocketId: socket.id, candidate }); });
    socket.on('relay:request_peers', ({ streamId }) => {
      const room = io.sockets.adapter.rooms.get(`stream:${streamId}`);
      const peers = room ? [...room].filter(sid => sid !== socket.id).slice(0, 5) : [];
      socket.emit('relay:peers', { peers });
    });

    // CHAT
    socket.on('chat:message', ({ streamId, text }) => {
      if (!text?.trim() || text.length > 500) return;
      io.to(`stream:${streamId}`).emit('chat:message', {
        username: socket.user?.username || 'Аноним',
        text: text.trim(),
        ts: Date.now()
      });
    });

    // DISCONNECT
    socket.on('disconnect', async () => {
      if (socket.user) {
        for (const [streamId, stream] of activeStreams) {
          if (stream.broadcasterSocketId === socket.id) { await endStream(streamId, io); break; }
        }
      }
      const ws = socket.data.watchingStream;
      if (ws && activeStreams.has(ws)) {
        const stream = activeStreams.get(ws);
        stream.viewerCount = Math.max(0, stream.viewerCount - 1);
        await db.setViewerCount(ws, stream.viewerCount);
        io.to(`stream:${ws}`).emit('stream:viewer_count', { count: stream.viewerCount });
      }
    });
  });
};

async function endStream(streamId, io) {
  await db.setStreamEnded(streamId);
  activeStreams.delete(streamId);
  io.to(`stream:${streamId}`).emit('stream:ended');
  io.emit('catalog:stream_ended', { streamId });
}
