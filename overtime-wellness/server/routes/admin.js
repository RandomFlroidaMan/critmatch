const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/requireAuth');
const { ASSIGNABLE_ROLES, OWNER_ROLES } = require('../utils');

const router = express.Router();

// Only the clinic owner or the (external) super admin can see the full team list
// and hand out the "admin" designation. Nobody can grant clinic_owner/super_admin
// through the app - see scripts/set-role.js for that.
router.get('/users', requireRole(...OWNER_ROLES), (req, res) => {
  const rows = db
    .prepare('SELECT id, email, display_name, role, created_at FROM users ORDER BY created_at ASC')
    .all();
  res.json({ users: rows });
});

router.put('/users/:id/role', requireRole(...OWNER_ROLES), (req, res) => {
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found.' });
  if (OWNER_ROLES.includes(target.role)) {
    return res.status(403).json({ error: 'Clinic owner / super admin roles cannot be changed from the app. Use scripts/set-role.js on the server.' });
  }
  if (target.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot change your own role.' });
  }
  const { role } = req.body || {};
  if (!ASSIGNABLE_ROLES.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${ASSIGNABLE_ROLES.join(', ')}` });
  }
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, target.id);
  res.json({ user: db.prepare('SELECT id, email, display_name, role, created_at FROM users WHERE id = ?').get(target.id) });
});

module.exports = router;
