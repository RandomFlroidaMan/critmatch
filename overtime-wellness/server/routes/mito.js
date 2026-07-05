const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/requireAuth');
const { id, MITO_CONSENT_TEXT } = require('../utils');

const router = express.Router();

router.get('/consent-text', (req, res) => {
  res.json({ text: MITO_CONSENT_TEXT });
});

// Public leaderboard - one row per user (their best/most recent score), consent is mandatory to appear at all.
router.get('/leaderboard', (req, res) => {
  const rows = db
    .prepare(
      `SELECT m.score, m.test_date, u.id as user_id, u.display_name, u.avatar_path, u.role
       FROM mito_results m
       JOIN users u ON u.id = m.user_id
       WHERE m.consent_given = 1
       AND m.id = (
         SELECT m2.id FROM mito_results m2
         WHERE m2.user_id = m.user_id AND m2.consent_given = 1
         ORDER BY m2.score DESC, m2.created_at DESC LIMIT 1
       )
       ORDER BY m.score DESC`
    )
    .all();
  res.json({ leaderboard: rows });
});

router.get('/mine', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM mito_results WHERE user_id = ? ORDER BY test_date DESC')
    .all(req.user.id);
  res.json({ results: rows });
});

router.post('/', requireAuth, (req, res) => {
  const { score, test_date, notes, consent } = req.body || {};
  if (score === undefined || score === null || isNaN(Number(score))) {
    return res.status(400).json({ error: 'A numeric score is required.' });
  }
  if (!test_date) return res.status(400).json({ error: 'test_date is required.' });
  if (consent !== true) {
    return res
      .status(400)
      .json({ error: 'You must check the consent box to publish a mitochondria test result.' });
  }

  const resultId = id();
  db.prepare(
    `INSERT INTO mito_results (id, user_id, score, test_date, notes, consent_given, consent_text)
     VALUES (?, ?, ?, ?, ?, 1, ?)`
  ).run(resultId, req.user.id, Number(score), test_date, (notes || '').slice(0, 1000), MITO_CONSENT_TEXT);

  res.status(201).json({ result: db.prepare('SELECT * FROM mito_results WHERE id = ?').get(resultId) });
});

module.exports = router;
