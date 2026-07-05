const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/requireAuth');
const { id, OWNER_ROLES } = require('../utils');
const MANAGE_ROLES = ['staff', 'admin', ...OWNER_ROLES];

const router = express.Router();

function withUser(profile) {
  const user = db.prepare('SELECT id, display_name, avatar_path, role FROM users WHERE id = ?').get(profile.user_id);
  return { ...profile, user };
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM staff_profiles ORDER BY created_at ASC').all();
  res.json({ staff: rows.map(withUser) });
});

router.get('/:id', (req, res) => {
  const profile = db.prepare('SELECT * FROM staff_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Staff profile not found.' });
  res.json({ staff: withUser(profile) });
});

// A staff member manages their own profile; admin/clinic_owner/super_admin can manage any.
router.post('/', requireRole(...MANAGE_ROLES), (req, res) => {
  const { title, photo_path, wellness_journey, specialties, enjoys, why_overtime, own_focus, scheduling_link } = req.body || {};
  const existing = db.prepare('SELECT id FROM staff_profiles WHERE user_id = ?').get(req.user.id);
  if (existing) return res.status(409).json({ error: 'Profile already exists. Use PUT to update it.' });

  const profileId = id();
  db.prepare(
    `INSERT INTO staff_profiles (id, user_id, title, photo_path, wellness_journey, specialties, enjoys, why_overtime, own_focus, scheduling_link)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(profileId, req.user.id, title, photo_path, wellness_journey, specialties, enjoys, why_overtime, own_focus, scheduling_link);

  res.status(201).json({ staff: withUser(db.prepare('SELECT * FROM staff_profiles WHERE id = ?').get(profileId)) });
});

router.put('/:id', requireRole(...MANAGE_ROLES), (req, res) => {
  const profile = db.prepare('SELECT * FROM staff_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Staff profile not found.' });
  const canManageAny = req.user.role === 'admin' || OWNER_ROLES.includes(req.user.role);
  if (profile.user_id !== req.user.id && !canManageAny) {
    return res.status(403).json({ error: 'You can only edit your own profile.' });
  }
  const fields = ['title', 'photo_path', 'wellness_journey', 'specialties', 'enjoys', 'why_overtime', 'own_focus', 'scheduling_link'];
  const updates = [];
  const values = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = ?`);
      values.push(req.body[f]);
    }
  }
  if (updates.length) {
    values.push(req.params.id);
    db.prepare(`UPDATE staff_profiles SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }
  res.json({ staff: withUser(db.prepare('SELECT * FROM staff_profiles WHERE id = ?').get(req.params.id)) });
});

module.exports = router;
