const express = require('express');
const db = require('../db');
const { hashPassword, verifyPassword, signSession, setSessionCookie, clearSessionCookie } = require('../auth');
const { id, referralCode } = require('../utils');

const router = express.Router();

router.post('/register', (req, res) => {
  const { email, password, display_name, ref } = req.body || {};
  if (!email || !password || !display_name) {
    return res.status(400).json({ error: 'Email, password, and display name are required.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (existing) return res.status(409).json({ error: 'An account with that email already exists.' });

  let referredBy = null;
  if (ref) {
    const referrer = db.prepare('SELECT id FROM users WHERE referral_code = ?').get(ref);
    if (referrer) referredBy = referrer.id;
  }

  const { hash, salt } = hashPassword(password);
  const userId = id();
  let code = referralCode(display_name);
  while (db.prepare('SELECT id FROM users WHERE referral_code = ?').get(code)) {
    code = referralCode(display_name);
  }

  db.prepare(
    `INSERT INTO users (id, email, password_hash, password_salt, display_name, referral_code, referred_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, email.toLowerCase(), hash, salt, display_name, code, referredBy);

  if (referredBy) {
    db.prepare(
      `INSERT INTO badges (id, user_id, type, code, label, icon)
       SELECT ?, ?, 'referral', 'referral_1', 'First Recruit', '🎯'
       WHERE NOT EXISTS (SELECT 1 FROM badges WHERE user_id = ? AND code = 'referral_1')`
    ).run(id(), referredBy, referredBy);
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const token = signSession(user);
  setSessionCookie(res, token);
  delete user.password_hash;
  delete user.password_salt;
  res.status(201).json({ user });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
  if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const token = signSession(user);
  setSessionCookie(res, token);
  delete user.password_hash;
  delete user.password_salt;
  res.json({ user });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Not logged in.' });
  res.json({ user: req.user });
});

module.exports = router;
