const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const { generateToken } = require('../auth');

const router = express.Router();

const AVATAR_COLORS = [
  '#6366f1','#8b5cf6','#ec4899','#f43f5e','#ef4444',
  '#f97316','#eab308','#22c55e','#14b8a6','#06b6d4','#3b82f6','#a855f7'
];

router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password) return res.status(400).json({ error: 'All fields are required' });
    if (username.length < 3 || username.length > 20) return res.status(400).json({ error: 'Username must be 3-20 characters' });
    if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });

    const existing = db.get('SELECT id FROM users WHERE email=? OR username=?', [email, username]);
    if (existing) return res.status(409).json({ error: 'Username or email already taken' });

    const id = uuidv4();
    const password_hash = await bcrypt.hash(password, 10);
    const avatar_color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    db.run('INSERT INTO users (id, username, email, password_hash, avatar_color) VALUES (?,?,?,?,?)',
      [id, username.trim(), email.toLowerCase().trim(), password_hash, avatar_color]);

    const user = { id, username: username.trim(), email: email.toLowerCase().trim(), avatar_color };
    res.status(201).json({ token: generateToken(user), user });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    const user = db.get('SELECT * FROM users WHERE email=?', [email.toLowerCase().trim()]);
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    const { password_hash, ...safeUser } = user;
    res.json({ token: generateToken(user), user: safeUser });
  } catch (err) { console.error(err); res.status(500).json({ error: 'Server error' }); }
});

router.get('/me', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: 'No token' });
  const { verifyToken } = require('../auth');
  const payload = verifyToken(authHeader.slice(7));
  if (!payload) return res.status(401).json({ error: 'Invalid token' });
  const user = db.get('SELECT id, username, email, avatar_color, bio, created_at FROM users WHERE id=?', [payload.id]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

router.get('/users/search', (req, res) => {
  const { q } = req.query;
  if (!q || q.length < 1) return res.json({ users: [] });
  const users = db.all("SELECT id, username, avatar_color FROM users WHERE username LIKE ? AND username != 'system' LIMIT 10", [`%${q}%`]);
  res.json({ users });
});

module.exports = router;
