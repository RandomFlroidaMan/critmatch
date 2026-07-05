const { readSession } = require('../auth');
const db = require('../db');

function attachUser(req, res, next) {
  const session = readSession(req);
  if (session) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.sub);
    if (user) {
      delete user.password_hash;
      delete user.password_salt;
      req.user = user;
    }
  }
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in to continue.' });
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Please log in to continue.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do that.' });
    }
    next();
  };
}

module.exports = { attachUser, requireAuth, requireRole };
