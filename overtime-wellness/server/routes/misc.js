const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');
const { id } = require('../utils');

const router = express.Router();

// --- Referral program (growth feature: word-of-mouth acquisition) ---
router.get('/referral/me', requireAuth, (req, res) => {
  const count = db
    .prepare('SELECT COUNT(*) as n FROM users WHERE referred_by = ?')
    .get(req.user.id).n;
  const baseUrl = process.env.PUBLIC_BASE_URL || 'https://community.overtimemenshealth.com';
  res.json({
    code: req.user.referral_code,
    link: `${baseUrl}/join?ref=${req.user.referral_code}`,
    referralCount: count,
  });
});

// --- Newsletter capture (growth feature: lead gen for email marketing / Shopify remarketing) ---
router.post('/newsletter', (req, res) => {
  const { email } = req.body || {};
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'A valid email is required.' });
  }
  try {
    db.prepare('INSERT INTO newsletter_signups (id, email) VALUES (?, ?)').run(id(), email.toLowerCase());
  } catch {
    // already subscribed - treat as success
  }
  res.status(201).json({ ok: true });
});

// --- Badges ---
router.get('/badges/me', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM badges WHERE user_id = ? ORDER BY awarded_at DESC').all(req.user.id);
  res.json({ badges: rows });
});

router.get('/users/:id/public-profile', (req, res) => {
  const user = db
    .prepare('SELECT id, display_name, avatar_path, role, created_at FROM users WHERE id = ?')
    .get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const badges = db.prepare('SELECT * FROM badges WHERE user_id = ? ORDER BY awarded_at DESC').all(user.id);
  const progressCount = db
    .prepare('SELECT COUNT(*) as n FROM progress_photos WHERE user_id = ?')
    .get(user.id).n;
  const latestMito = db
    .prepare(
      `SELECT score, test_date FROM mito_results WHERE user_id = ? AND consent_given = 1 ORDER BY score DESC LIMIT 1`
    )
    .get(user.id);
  res.json({ user, badges, progressCount, latestMito: latestMito || null });
});

module.exports = router;
