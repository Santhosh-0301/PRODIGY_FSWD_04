const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

router.get('/', authMiddleware, (req, res) => {
  const rooms = db.all(`
    SELECT r.id, r.name, r.description, r.type, r.created_by, r.created_at,
    u.username as creator_name
    FROM rooms r LEFT JOIN users u ON u.id = r.created_by
    WHERE r.type = 'public' ORDER BY r.created_at ASC
  `);
  res.json({ rooms });
});

router.post('/', authMiddleware, (req, res) => {
  const { name, description } = req.body;
  if (!name || name.trim().length < 2) return res.status(400).json({ error: 'Room name must be at least 2 characters' });

  const roomName = name.trim().toLowerCase().replace(/\s+/g,'-').replace(/[^a-z0-9-]/g,'');
  const existing = db.get('SELECT id FROM rooms WHERE name=?', [roomName]);
  if (existing) return res.status(409).json({ error: 'A room with that name already exists' });

  const id = uuidv4();
  db.run('INSERT INTO rooms (id, name, description, type, created_by) VALUES (?,?,?,?,?)',
    [id, roomName, description || '', 'public', req.user.id]);

  const room = db.get('SELECT * FROM rooms WHERE id=?', [id]);
  res.status(201).json({ room });
});

router.get('/:id/messages', authMiddleware, (req, res) => {
  const beforeSec = Math.floor((req.query.before ? parseInt(req.query.before) : Date.now()) / 1000);
  const limit = Math.min(parseInt(req.query.limit) || 50, 100);

  const messages = db.all(`
    SELECT m.id, m.room_id, m.sender_id, m.content, m.type, m.file_url, m.file_name, m.file_size, m.created_at,
           u.username as sender_name, u.avatar_color as sender_color
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.room_id=? AND m.created_at < ?
    ORDER BY m.created_at DESC LIMIT ?
  `, [req.params.id, beforeSec, limit]);

  res.json({ messages: messages.reverse() });
});

router.get('/:id/members', authMiddleware, (req, res) => {
  const members = db.all(`
    SELECT u.id, u.username, u.avatar_color
    FROM room_members rm JOIN users u ON u.id = rm.user_id
    WHERE rm.room_id=?
  `, [req.params.id]);
  res.json({ members });
});

module.exports = router;
