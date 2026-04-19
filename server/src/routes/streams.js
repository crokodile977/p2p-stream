const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { db } = require('../db');
const { requireAuth } = require('./auth');

const router = express.Router();

router.get('/', async (req, res) => {
  const streams = await db.getLiveStreams({ category: req.query.category, search: req.query.search });
  res.json(streams);
});

router.get('/my/stream', requireAuth, async (req, res) => {
  res.json(await db.getActiveStreamByUser(req.user.id) || null);
});

router.get('/:id', async (req, res) => {
  const stream = await db.getStreamById(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Стрим не найден' });
  res.json(stream);
});

router.post('/', requireAuth, async (req, res) => {
  const { title, description, category } = req.body;
  if (!title) return res.status(400).json({ error: 'Название обязательно' });
  let stream = await db.getActiveStreamByUser(req.user.id);
  if (stream) {
    stream = await db.updateStream(stream.id, { title, description: description || '', category: category || 'general' });
  } else {
    stream = await db.createStream({ id: uuidv4(), user_id: req.user.id, title, description: description || '', category: category || 'general' });
  }
  res.json(stream);
});

module.exports = router;
