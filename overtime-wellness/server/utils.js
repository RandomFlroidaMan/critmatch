const crypto = require('node:crypto');

function id() {
  return crypto.randomUUID();
}

function referralCode(displayName) {
  const base = (displayName || 'user').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${base || 'OT'}-${suffix}`;
}

const ORDINALS = ['Zeroth', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];

function ordinal(n) {
  if (n <= 10) return ORDINALS[n];
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

// Every single post earns its own numbered badge, plus round milestones get a shinier badge on top.
const MILESTONES = {
  5: { label: 'High Five', icon: '🖐️' },
  10: { label: 'Perfect 10', icon: '🔟' },
  25: { label: 'Quarter Century', icon: '🥉' },
  50: { label: 'Half Century', icon: '🥈' },
  100: { label: 'Century Club', icon: '🥇' },
};

const REFERRAL_MILESTONES = {
  1: { label: 'First Recruit', icon: '🎯' },
  3: { label: 'Squad Builder', icon: '👥' },
  10: { label: 'Community Champion', icon: '🏆' },
};

// Role hierarchy:
//  - super_admin: outside the clinic, tied to The Dose / Health Math Hub platform itself. Full access.
//  - clinic_owner: runs Overtime Mens Health day to day. Full access, and the only in-app role
//                  that can designate other users as "admin".
//  - admin: designated by a clinic_owner (or super_admin). Can moderate content and manage
//           storefront/about-page config, but cannot change anyone's role.
//  - staff / founder / patient: unchanged from the base feature set.
const ASSIGNABLE_ROLES = ['patient', 'staff', 'founder', 'admin']; // roles grantable via the in-app role manager
const OWNER_ROLES = ['clinic_owner', 'super_admin']; // full access; never grantable through the API - see scripts/set-role.js
const MODERATOR_ROLES = ['admin', 'clinic_owner', 'super_admin']; // can approve/reject posts and progress photos

const MEDICAL_DISCLAIMER =
  "This post reflects one patient's personal experience and opinions. It is not medical advice, is not a recommendation to start, stop, or change any treatment, and has not been evaluated by Overtime Mens Health clinical staff. Patients share these posts entirely of their own free will. Always talk to your provider before making changes to your protocol.";

const MITO_CONSENT_TEXT =
  "I understand I am posting my results from the mitochondria test, and I agree to have this publicly posted on Overtime Mens Health and the Health Math Hub, also known as The Dose.";

module.exports = {
  id,
  referralCode,
  ordinal,
  MILESTONES,
  REFERRAL_MILESTONES,
  ASSIGNABLE_ROLES,
  OWNER_ROLES,
  MODERATOR_ROLES,
  MEDICAL_DISCLAIMER,
  MITO_CONSENT_TEXT,
};
