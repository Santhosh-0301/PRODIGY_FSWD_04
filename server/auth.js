const jwt = require('jsonwebtoken');
const SECRET = process.env.JWT_SECRET || 'supersecretjwtkey2024chatapp';

function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, email: user.email, avatar_color: user.avatar_color },
    SECRET,
    { expiresIn: '7d' }
  );
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }
  const token = authHeader.slice(7);
  const user = verifyToken(token);
  if (!user) return res.status(401).json({ error: 'Invalid or expired token' });
  req.user = user;
  next();
}

module.exports = { generateToken, verifyToken, authMiddleware };
