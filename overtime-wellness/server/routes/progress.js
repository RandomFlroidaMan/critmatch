const express = require('express');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/requireAuth');
const { id, ordinal, MILESTONES, MODERATOR_ROLES } = require('../utils');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'progress');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `${id()}${ext}`);
  },
});

const ALLOWED = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED.has(ext)) return cb(new Error('Only image files are allowed (jpg, png, gif, webp).'));
    cb(null, true);
  },
});

function awardBadgesForPost(userId, postNumber) {
  const awarded = [];
  const label = `${ordinal(postNumber)} Progress Photo`;
  const postBadge = { id: id(), code: `post_${postNumber}`, label, icon: '📸' };
  db.prepare(
    `INSERT OR IGNORE INTO badges (id, user_id, type, code, label, icon) VALUES (?, ?, 'progress_post', ?, ?, ?)`
  ).run(postBadge.id, userId, postBadge.code, postBadge.label, postBadge.icon);
  awarded.push(postBadge);

  const milestone = MILESTONES[postNumber];
  if (milestone) {
    const mId = id();
    db.prepare(
      `INSERT OR IGNORE INTO badges (id, user_id, type, code, label, icon) VALUES (?, ?, 'milestone', ?, ?, ?)`
    ).run(mId, userId, `milestone_${postNumber}`, milestone.label, milestone.icon);
    awarded.push({ id: mId, code: `milestone_${postNumber}`, label: milestone.label, icon: milestone.icon });
  }
  return awarded;
}

function photoWithBadges(photo) {
  const badges = photo.post_number
    ? db
        .prepare(`SELECT code, label, icon FROM badges WHERE user_id = ? AND (code = ? OR code = ?)`)
        .all(photo.user_id, `post_${photo.post_number}`, `milestone_${photo.post_number}`)
    : [];
  return { ...photo, badges };
}

// Public wall feed: most recent APPROVED photo from every user who has posted.
// Nothing appears here until a moderator (admin/clinic_owner/super_admin) approves it.
router.get('/feed', (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, u.display_name, u.avatar_path
       FROM progress_photos p
       JOIN users u ON u.id = p.user_id
       WHERE p.status = 'approved'
       AND p.post_number = (SELECT MAX(p2.post_number) FROM progress_photos p2 WHERE p2.user_id = p.user_id AND p2.status = 'approved')
       ORDER BY p.created_at DESC
       LIMIT 100`
    )
    .all();
  res.json({ photos: rows.map(photoWithBadges) });
});

// Full timeline for one user (approved only) - powers "click their 4th photo, see 1/2/3 too"
router.get('/user/:userId', (req, res) => {
  const user = db.prepare('SELECT id, display_name, avatar_path FROM users WHERE id = ?').get(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  const photos = db
    .prepare(`SELECT * FROM progress_photos WHERE user_id = ? AND status = 'approved' ORDER BY post_number ASC`)
    .all(req.params.userId)
    .map(photoWithBadges);
  res.json({ user, photos });
});

// The logged-in user's own photos, including pending/rejected, so they can see review status.
router.get('/mine', requireAuth, (req, res) => {
  const photos = db
    .prepare(`SELECT * FROM progress_photos WHERE user_id = ? ORDER BY created_at DESC`)
    .all(req.user.id)
    .map(photoWithBadges);
  res.json({ photos });
});

router.post('/', requireAuth, (req, res) => {
  upload.single('photo')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    if (!req.file) return res.status(400).json({ error: 'A photo is required.' });

    const photoId = id();
    const relPath = `/uploads/progress/${req.file.filename}`;

    db.prepare(
      `INSERT INTO progress_photos (id, user_id, image_path, caption, status) VALUES (?, ?, ?, ?, 'pending')`
    ).run(photoId, req.user.id, relPath, (req.body.caption || '').slice(0, 500));

    const photo = db.prepare('SELECT * FROM progress_photos WHERE id = ?').get(photoId);
    res.status(201).json({
      photo: photoWithBadges(photo),
      message: "Submitted! Your photo is awaiting staff review and will appear on the wall once approved.",
    });
  });
});

// ---------- Moderation ----------
router.get('/moderation/queue', requireRole(...MODERATOR_ROLES), (req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, u.display_name FROM progress_photos p JOIN users u ON u.id = p.user_id
       WHERE p.status = 'pending' ORDER BY p.created_at ASC`
    )
    .all();
  res.json({ photos: rows });
});

router.post('/:id/moderate', requireRole(...MODERATOR_ROLES), (req, res) => {
  const photo = db.prepare('SELECT * FROM progress_photos WHERE id = ?').get(req.params.id);
  if (!photo) return res.status(404).json({ error: 'Photo not found.' });
  if (photo.status !== 'pending') return res.status(409).json({ error: 'This photo has already been reviewed.' });

  const { action, reason } = req.body || {};
  if (action === 'approve') {
    const row = db
      .prepare(`SELECT COALESCE(MAX(post_number), 0) as maxNum FROM progress_photos WHERE user_id = ? AND status = 'approved'`)
      .get(photo.user_id);
    const postNumber = row.maxNum + 1;
    db.prepare(
      `UPDATE progress_photos SET status = 'approved', post_number = ?, moderated_by = ?, moderated_at = datetime('now') WHERE id = ?`
    ).run(postNumber, req.user.id, photo.id);
    const newBadges = awardBadgesForPost(photo.user_id, postNumber);
    return res.json({ photo: photoWithBadges(db.prepare('SELECT * FROM progress_photos WHERE id = ?').get(photo.id)), newBadges });
  }
  if (action === 'reject') {
    db.prepare(
      `UPDATE progress_photos SET status = 'rejected', moderated_by = ?, moderated_at = datetime('now'), rejection_reason = ? WHERE id = ?`
    ).run(req.user.id, (reason || '').slice(0, 500), photo.id);
    return res.json({ photo: db.prepare('SELECT * FROM progress_photos WHERE id = ?').get(photo.id) });
  }
  res.status(400).json({ error: "action must be 'approve' or 'reject'." });
});

module.exports = router;
