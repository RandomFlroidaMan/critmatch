/* eslint-disable no-console */
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const db = require('./server/db');
const { hashPassword } = require('./server/auth');
const { id, referralCode, ordinal, MILESTONES, MITO_CONSENT_TEXT } = require('./server/utils');

const PLACEHOLDER_DIR = path.join(__dirname, 'public', 'images', 'placeholders');
fs.mkdirSync(PLACEHOLDER_DIR, { recursive: true });

function makePlaceholder(name, seedColor) {
  const file = `${name}.svg`;
  const full = path.join(PLACEHOLDER_DIR, file);
  if (!fs.existsSync(full)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${seedColor[0]}"/>
        <stop offset="100%" stop-color="${seedColor[1]}"/>
      </linearGradient></defs>
      <rect width="480" height="480" fill="url(#g)"/>
      <rect width="480" height="90" y="195" fill="#0a0806" opacity="0.35"/>
      <text x="50%" y="50%" font-family="sans-serif" font-size="26" fill="#f5efdd" text-anchor="middle" dominant-baseline="middle">${name.replace(/-/g, ' ')}</text>
    </svg>`;
    fs.writeFileSync(full, svg);
  }
  return `/images/placeholders/${file}`;
}

function makeUser({ email, password, display_name, role }) {
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) return existing;
  const { hash, salt } = hashPassword(password);
  const userId = id();
  let code = referralCode(display_name);
  while (db.prepare('SELECT id FROM users WHERE referral_code = ?').get(code)) code = referralCode(display_name);
  db.prepare(
    `INSERT INTO users (id, email, password_hash, password_salt, display_name, role, referral_code, avatar_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(userId, email, hash, salt, display_name, role, code, makePlaceholder(display_name.replace(/\s+/g, '-').toLowerCase(), ['#c9a227', '#3a2e12']));
  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

console.log('Seeding demo data...');

// --- Clinic Owner & Super Admin (full access) ---
// In production these two are never granted through the app itself - see scripts/set-role.js.
// The super admin represents someone outside the clinic, tied to The Dose / Health Math Hub platform.
const clinicOwner = makeUser({ email: 'owner@overtimemenshealth.com', password: 'ClinicOwner12345!', display_name: 'Pat Sullivan', role: 'clinic_owner' });
const superAdmin = makeUser({ email: 'superadmin@thedosehub.com', password: 'SuperAdmin12345!', display_name: 'Dose Hub Super Admin', role: 'super_admin' });

// --- Admin (designated by the clinic owner) ---
const admin = makeUser({ email: 'admin@overtimemenshealth.com', password: 'Admin12345!', display_name: 'Overtime Admin', role: 'admin' });

// --- Founders ---
const founderUsers = [
  { email: 'founder1@overtimemenshealth.com', display_name: 'Alex Rivera', role_title: 'Co-Founder & CEO', bio: 'Alex started Overtime Mens Health after his own journey with low testosterone in his early 30s. Obsessed with helping men get their edge back.' },
  { email: 'founder2@overtimemenshealth.com', display_name: 'Dr. Jordan Lane', role_title: 'Co-Founder & Medical Director', bio: 'Dr. Lane oversees every protocol at Overtime. Board-certified, endurance athlete, and full believer in data-driven wellness.' },
].map((f) => {
  const user = makeUser({ email: f.email, password: 'Founder12345!', display_name: f.display_name, role: 'founder' });
  let profile = db.prepare('SELECT * FROM founder_profiles WHERE user_id = ?').get(user.id);
  if (!profile) {
    const profileId = id();
    db.prepare(
      `INSERT INTO founder_profiles (id, user_id, role_title, bio, instagram_url, tiktok_url, x_url, youtube_channel_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(profileId, user.id, f.role_title, f.bio, 'https://instagram.com/overtimemenshealth', 'https://tiktok.com/@overtimemenshealth', 'https://x.com/overtimemenshealth', '');
    profile = db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(profileId);
    // Manual fallback videos (used until a real YOUTUBE_API_KEY + channel ID is configured in .env)
    db.prepare(`INSERT INTO founder_videos (id, founder_id, video_url, title, source) VALUES (?, ?, ?, ?, 'manual')`).run(
      id(), profileId, 'https://www.youtube.com/@overtimemenshealth', `${f.display_name.split(' ')[0]}'s latest video`
    );
  }
  return { user, profile };
});

// --- Staff ---
const staffData = [
  {
    email: 'staff.taylor@overtimemenshealth.com', display_name: 'Taylor Brooks', title: 'Nurse Practitioner',
    wellness_journey: 'I got into hormone health after watching my own dad struggle with fatigue for years with no answers. Now I get to be the person who finally gives our patients answers.',
    specialties: 'TRT, Peptide Therapy, Metabolic Health',
    enjoys: 'Olympic lifting, meal prepping on Sundays, my two dogs',
    why_overtime: 'I wanted to practice medicine somewhere that actually listens to patients instead of rushing them out the door.',
    own_focus: 'Sleep consistency and grip strength - the two things I nerd out on most for myself.',
    scheduling_link: 'https://calendly.com/overtime-taylor',
  },
  {
    email: 'staff.morgan@overtimemenshealth.com', display_name: 'Morgan Ellis', title: 'Health Coach',
    wellness_journey: 'Former college athlete who hit a wall in my late 20s. Rebuilt myself with better recovery habits and now help patients do the same.',
    specialties: 'Habit Coaching, Nutrition, Recovery Protocols',
    enjoys: 'Trail running, cooking high-protein meals, reading about longevity research',
    why_overtime: 'The team actually tracks outcomes instead of guessing. I wanted to be part of that.',
    own_focus: 'Zone 2 cardio and protein intake - unglamorous but it works.',
    scheduling_link: 'https://calendly.com/overtime-morgan',
  },
  {
    email: 'staff.sam@overtimemenshealth.com', display_name: 'Sam Whitfield', title: 'Patient Coordinator',
    wellness_journey: "I'm the first friendly face most patients talk to. I've been on my own peptide + TRT journey for two years and love sharing what's worked.",
    specialties: 'Onboarding, Scheduling, Patient Support',
    enjoys: 'Golf, grilling, spending time with my kids',
    why_overtime: 'I believe in the mission because I lived the before-and-after myself.',
    own_focus: 'Consistency over intensity - showing up every single day.',
    scheduling_link: 'https://calendly.com/overtime-sam',
  },
];

for (const s of staffData) {
  const user = makeUser({ email: s.email, password: 'Staff12345!', display_name: s.display_name, role: 'staff' });
  const existing = db.prepare('SELECT id FROM staff_profiles WHERE user_id = ?').get(user.id);
  if (!existing) {
    db.prepare(
      `INSERT INTO staff_profiles (id, user_id, title, wellness_journey, specialties, enjoys, why_overtime, own_focus, scheduling_link)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id(), user.id, s.title, s.wellness_journey, s.specialties, s.enjoys, s.why_overtime, s.own_focus, s.scheduling_link);
  }
}

// --- Demo patients with progress photos, community posts, and mito results ---
const patientNames = ['Chris Dalton', 'Jordan Pike', 'Marcus Reed', 'Devon Shaw', 'Eli Foster'];
const patients = patientNames.map((name, i) =>
  makeUser({ email: `patient${i + 1}@example.com`, password: 'Patient12345!', display_name: name, role: 'patient' })
);

function awardBadges(userId, postNumber) {
  const label = `${ordinal(postNumber)} Progress Photo`;
  db.prepare(`INSERT OR IGNORE INTO badges (id, user_id, type, code, label, icon) VALUES (?, ?, 'progress_post', ?, ?, '📸')`).run(
    id(), userId, `post_${postNumber}`, label
  );
  const milestone = MILESTONES[postNumber];
  if (milestone) {
    db.prepare(`INSERT OR IGNORE INTO badges (id, user_id, type, code, label, icon) VALUES (?, ?, 'milestone', ?, ?, ?)`).run(
      id(), userId, `milestone_${postNumber}`, milestone.label, milestone.icon
    );
  }
}

patients.forEach((patient, idx) => {
  const numPhotos = idx + 1; // patient 1 has 1 photo, patient 5 has 5 photos
  const existingCount = db.prepare('SELECT COUNT(*) as n FROM progress_photos WHERE user_id = ?').get(patient.id).n;
  if (existingCount === 0) {
    for (let n = 1; n <= numPhotos; n++) {
      const img = makePlaceholder(`${patient.display_name.replace(/\s+/g, '-').toLowerCase()}-week-${n}`, ['#f0d789', '#0a0806']);
      // Seeded as pre-approved so the demo wall isn't empty - real uploads start as 'pending'.
      db.prepare(
        `INSERT INTO progress_photos (id, user_id, post_number, image_path, caption, status, moderated_by, moderated_at)
         VALUES (?, ?, ?, ?, ?, 'approved', ?, datetime('now'))`
      ).run(id(), patient.id, n, img, `Week ${n * 4} check-in - feeling stronger every time.`, admin.id);
      awardBadges(patient.id, n);
    }
  }
});

// One photo left pending so the Moderation Queue has something to demo out of the box.
const pendingPhotoOwner = patients[0];
const existingPending = db.prepare("SELECT id FROM progress_photos WHERE user_id = ? AND status = 'pending'").get(pendingPhotoOwner.id);
if (!existingPending) {
  const img = makePlaceholder(`${pendingPhotoOwner.display_name.replace(/\s+/g, '-').toLowerCase()}-week-pending`, ['#c9a227', '#0a0806']);
  db.prepare(
    `INSERT INTO progress_photos (id, user_id, image_path, caption, status) VALUES (?, ?, ?, ?, 'pending')`
  ).run(id(), pendingPhotoOwner.id, img, 'Latest check-in, just submitted.');
}

const communitySeed = [
  {
    user: patients[0], category: 'experience', title: 'Three months in and my energy is night and day',
    body: "Started with Overtime back in the spring mostly for low energy and brain fog. Three months later I'm sleeping better, hitting PRs at the gym, and honestly just feel like myself again. Huge thanks to the whole team.",
    compounds: '',
  },
  {
    user: patients[1], category: 'stack', title: 'My current recovery stack - what I feel is working',
    body: "Currently running BPC-157 + TB-500 post lifting sessions and it's made a noticeable difference in how fast my joints bounce back. Paired with NAD+ once a week and my sleep has improved too. Still playing with timing on the NAD+ dosing.",
    compounds: 'BPC-157, TB-500, NAD+',
  },
  {
    user: patients[2], category: 'encouragement', title: 'If you are just starting out - it gets better',
    body: "I remember being nervous before my first appointment. A year later I'm in the best shape of my adult life. Ask questions, be patient with the process, and trust your provider. You've got this.",
    compounds: '',
  },
  {
    user: patients[3], category: 'stack', title: 'Sermorelin + testosterone combo thoughts',
    body: "Been on TRT for 8 months and added Sermorelin about 6 weeks ago. Feels like the sleep quality improvement from Sermorelin is stacking nicely with the strength gains from TRT. Curious if others have felt the same combo effect.",
    compounds: 'Testosterone, Sermorelin',
  },
];

for (const c of communitySeed) {
  const existing = db.prepare('SELECT id FROM community_posts WHERE user_id = ? AND title = ?').get(c.user.id, c.title);
  if (!existing) {
    // Seeded as pre-approved so the demo board isn't empty - real posts start as 'pending'.
    db.prepare(
      `INSERT INTO community_posts (id, user_id, category, title, body, compounds, status, moderated_by, moderated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, datetime('now'))`
    ).run(id(), c.user.id, c.category, c.title, c.body, c.compounds, admin.id);
  }
}

// One post left pending so the Moderation Queue has something to demo out of the box.
const pendingPostTitle = 'Trying a new recovery combo, will report back';
const existingPendingPost = db.prepare('SELECT id FROM community_posts WHERE title = ?').get(pendingPostTitle);
if (!existingPendingPost) {
  db.prepare(
    `INSERT INTO community_posts (id, user_id, category, title, body, compounds, status) VALUES (?, ?, 'stack', ?, ?, ?, 'pending')`
  ).run(id(), patients[4].id, pendingPostTitle, "Just started adding Ipamorelin into my routine alongside TB-500. Will update this post in a few weeks with how it's going.", 'Ipamorelin, TB-500');
}

// Mito results with consent - for the leaderboard demo
const mitoSeedScores = [88.4, 76.2, 91.7, 82.0, 69.5];
[...patients, ...founderUsers.map((f) => f.user), admin].forEach((user, i) => {
  const score = mitoSeedScores[i % mitoSeedScores.length] + i;
  const existing = db.prepare('SELECT id FROM mito_results WHERE user_id = ?').get(user.id);
  if (!existing) {
    db.prepare(
      `INSERT INTO mito_results (id, user_id, score, test_date, consent_given, consent_text) VALUES (?, ?, ?, date('now'), 1, ?)`
    ).run(id(), user.id, score, MITO_CONSENT_TEXT);
  }
});

// Shopify keyword -> product mapping (drives "Shop this stack" CTAs on stack posts)
const shopifySeed = [
  { keyword: 'bpc-157', title: 'BPC-157 (Overtime Pharmacy)', product_url: 'https://overtimemenshealth.com/products/bpc-157' },
  { keyword: 'tb-500', title: 'TB-500 (Overtime Pharmacy)', product_url: 'https://overtimemenshealth.com/products/tb-500' },
  { keyword: 'nad+', title: 'NAD+ Injection', product_url: 'https://overtimemenshealth.com/products/nad-plus' },
  { keyword: 'sermorelin', title: 'Sermorelin', product_url: 'https://overtimemenshealth.com/products/sermorelin' },
  { keyword: 'testosterone', title: 'TRT Program', product_url: 'https://overtimemenshealth.com/programs/trt' },
];
for (const p of shopifySeed) {
  const existing = db.prepare('SELECT id FROM shopify_products WHERE keyword = ?').get(p.keyword);
  if (!existing) {
    db.prepare(`INSERT INTO shopify_products (id, keyword, title, product_url) VALUES (?, ?, ?, ?)`).run(id(), p.keyword, p.title, p.product_url);
  }
}

db.prepare("INSERT INTO settings (key, value) VALUES ('about_overtime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(
  'Overtime Mens Health is a telehealth clinic built for men who refuse to accept "getting older" as an excuse to feel worse. We combine physician-guided hormone optimization, peptide therapy, and performance coaching with real accountability - including this community, where our patients, staff, and founders share the same wins, setbacks, and data in one place.'
);

console.log('Done. Demo logins (password shown, change in production):');
console.log('  owner@overtimemenshealth.com / ClinicOwner12345!   (clinic owner - full access)');
console.log('  superadmin@thedosehub.com / SuperAdmin12345!       (super admin - full access, external)');
console.log('  admin@overtimemenshealth.com / Admin12345!         (admin - designated by clinic owner)');
console.log('  founder1@overtimemenshealth.com / Founder12345!');
console.log('  staff.taylor@overtimemenshealth.com / Staff12345!');
console.log('  patient1@example.com / Patient12345!  (through patient5@example.com)');
console.log('One progress photo and one community post were left pending for the Moderation Queue demo.');
