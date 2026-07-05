#!/usr/bin/env node
/*
 * Bootstraps or changes a user's role directly against the database.
 *
 * This is the ONLY way to grant 'clinic_owner' or 'super_admin' - those two
 * roles have full access to everything and are deliberately not assignable
 * through the web app or its API, since a super_admin in particular
 * represents someone outside the clinic (tied to The Dose / Health Math Hub
 * platform) who shouldn't be grantable by a clinic-side account.
 *
 * Usage:
 *   node scripts/set-role.js <email> <role>
 *
 * Valid roles: patient, staff, founder, admin, clinic_owner, super_admin
 *
 * The user must already have an account (have them register in the app
 * first, then run this against their email).
 */
require('dotenv').config({ quiet: true });
const db = require('../server/db');

const VALID_ROLES = ['patient', 'staff', 'founder', 'admin', 'clinic_owner', 'super_admin'];

const [, , email, role] = process.argv;

if (!email || !role) {
  console.error('Usage: node scripts/set-role.js <email> <role>');
  console.error(`Valid roles: ${VALID_ROLES.join(', ')}`);
  process.exit(1);
}

if (!VALID_ROLES.includes(role)) {
  console.error(`Invalid role "${role}". Valid roles: ${VALID_ROLES.join(', ')}`);
  process.exit(1);
}

const user = db.prepare('SELECT id, display_name, role FROM users WHERE email = ?').get(email.toLowerCase());
if (!user) {
  console.error(`No account found for ${email}. Have them register in the app first, then re-run this.`);
  process.exit(1);
}

db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
console.log(`Updated ${user.display_name} <${email}>: ${user.role} -> ${role}`);
