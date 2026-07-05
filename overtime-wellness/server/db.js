const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'overtime.sqlite'));

db.exec(`
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    display_name TEXT NOT NULL,
    -- patient | staff | founder | admin | clinic_owner | super_admin
    -- clinic_owner and super_admin are never assignable through the app UI/API;
    -- see scripts/set-role.js. admin is designated by a clinic_owner/super_admin.
    role TEXT NOT NULL DEFAULT 'patient',
    avatar_path TEXT,
    referral_code TEXT UNIQUE NOT NULL,
    referred_by TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS progress_photos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    post_number INTEGER, -- assigned on approval, not upload, so rejected photos don't consume/gap a number
    image_path TEXT NOT NULL,
    caption TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
    moderated_by TEXT REFERENCES users(id),
    moderated_at TEXT,
    rejection_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, post_number)
  );

  CREATE TABLE IF NOT EXISTS badges (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL, -- e.g. progress_post, milestone, referral
    code TEXT NOT NULL, -- e.g. post_1, milestone_10, referral_3
    label TEXT NOT NULL,
    icon TEXT,
    awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, code)
  );

  CREATE TABLE IF NOT EXISTS community_posts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT NOT NULL, -- experience | stack | encouragement
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    compounds TEXT, -- comma separated, free text
    status TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
    moderated_by TEXT REFERENCES users(id),
    moderated_at TEXT,
    rejection_reason TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS staff_profiles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT,
    photo_path TEXT,
    wellness_journey TEXT,
    specialties TEXT, -- comma separated
    enjoys TEXT,
    why_overtime TEXT,
    own_focus TEXT,
    scheduling_link TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS founder_profiles (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_title TEXT,
    bio TEXT,
    instagram_url TEXT,
    tiktok_url TEXT,
    x_url TEXT,
    facebook_url TEXT,
    youtube_channel_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS founder_videos (
    id TEXT PRIMARY KEY,
    founder_id TEXT NOT NULL REFERENCES founder_profiles(id) ON DELETE CASCADE,
    video_url TEXT NOT NULL,
    title TEXT,
    thumbnail_url TEXT,
    published_at TEXT,
    source TEXT NOT NULL DEFAULT 'manual', -- manual | youtube_api
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS mito_results (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    score REAL NOT NULL,
    test_date TEXT NOT NULL,
    notes TEXT,
    consent_given INTEGER NOT NULL DEFAULT 0,
    consent_text TEXT NOT NULL,
    consent_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS shopify_products (
    id TEXT PRIMARY KEY,
    keyword TEXT NOT NULL,
    title TEXT NOT NULL,
    product_url TEXT NOT NULL,
    image_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS newsletter_signups (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
`);

module.exports = db;
