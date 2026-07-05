const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/requireAuth');
const { id, OWNER_ROLES } = require('../utils');
const MANAGE_ROLES = ['founder', 'admin', ...OWNER_ROLES];

const router = express.Router();

// Simple in-memory cache so we don't hammer the YouTube API on every page load.
const youtubeCache = new Map(); // channelId -> { videos, fetchedAt }
const CACHE_TTL_MS = 1000 * 60 * 60; // 1 hour

async function fetchYoutubeVideos(channelId) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey || !channelId) return null;

  const cached = youtubeCache.get(channelId);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.videos;

  const searchUrl = `https://www.googleapis.com/youtube/v3/search?key=${encodeURIComponent(apiKey)}&channelId=${encodeURIComponent(channelId)}&part=snippet,id&order=date&maxResults=6&type=video`;
  const resp = await fetch(searchUrl);
  if (!resp.ok) return null;
  const data = await resp.json();
  const videos = (data.items || []).map((item) => ({
    video_url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
    title: item.snippet.title,
    thumbnail_url: item.snippet.thumbnails?.medium?.url,
    published_at: item.snippet.publishedAt,
    source: 'youtube_api',
  }));
  youtubeCache.set(channelId, { videos, fetchedAt: Date.now() });
  return videos;
}

function withDetails(profile) {
  const user = db.prepare('SELECT id, display_name, avatar_path FROM users WHERE id = ?').get(profile.user_id);
  const manualVideos = db
    .prepare('SELECT * FROM founder_videos WHERE founder_id = ? ORDER BY created_at DESC')
    .all(profile.id);
  return { ...profile, user, manualVideos };
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM founder_profiles ORDER BY created_at ASC').all();
  res.json({ founders: rows.map(withDetails) });
});

router.get('/:id', async (req, res) => {
  const profile = db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Founder not found.' });
  const details = withDetails(profile);

  let liveVideos = null;
  try {
    liveVideos = await fetchYoutubeVideos(profile.youtube_channel_id);
  } catch {
    liveVideos = null;
  }

  res.json({
    founder: details,
    videos: liveVideos && liveVideos.length ? liveVideos : details.manualVideos,
    videoSource: liveVideos && liveVideos.length ? 'youtube_api' : 'manual',
  });
});

router.post('/', requireRole(...MANAGE_ROLES), (req, res) => {
  const { role_title, bio, instagram_url, tiktok_url, x_url, facebook_url, youtube_channel_id } = req.body || {};
  const existing = db.prepare('SELECT id FROM founder_profiles WHERE user_id = ?').get(req.user.id);
  if (existing) return res.status(409).json({ error: 'Profile already exists. Use PUT to update it.' });

  const profileId = id();
  db.prepare(
    `INSERT INTO founder_profiles (id, user_id, role_title, bio, instagram_url, tiktok_url, x_url, facebook_url, youtube_channel_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(profileId, req.user.id, role_title, bio, instagram_url, tiktok_url, x_url, facebook_url, youtube_channel_id);

  res.status(201).json({ founder: withDetails(db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(profileId)) });
});

router.put('/:id', requireRole(...MANAGE_ROLES), (req, res) => {
  const profile = db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Founder not found.' });
  const canManageAny = req.user.role === 'admin' || OWNER_ROLES.includes(req.user.role);
  if (profile.user_id !== req.user.id && !canManageAny) {
    return res.status(403).json({ error: 'You can only edit your own profile.' });
  }
  const fields = ['role_title', 'bio', 'instagram_url', 'tiktok_url', 'x_url', 'facebook_url', 'youtube_channel_id'];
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
    db.prepare(`UPDATE founder_profiles SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }
  res.json({ founder: withDetails(db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(req.params.id)) });
});

router.post('/:id/videos', requireRole(...MANAGE_ROLES), (req, res) => {
  const profile = db.prepare('SELECT * FROM founder_profiles WHERE id = ?').get(req.params.id);
  if (!profile) return res.status(404).json({ error: 'Founder not found.' });
  const canManageAny = req.user.role === 'admin' || OWNER_ROLES.includes(req.user.role);
  if (profile.user_id !== req.user.id && !canManageAny) {
    return res.status(403).json({ error: 'You can only add videos to your own profile.' });
  }
  const { video_url, title, thumbnail_url } = req.body || {};
  if (!video_url) return res.status(400).json({ error: 'video_url is required.' });
  const videoId = id();
  db.prepare(
    `INSERT INTO founder_videos (id, founder_id, video_url, title, thumbnail_url, source) VALUES (?, ?, ?, ?, ?, 'manual')`
  ).run(videoId, profile.id, video_url, title || null, thumbnail_url || null);
  res.status(201).json({ video: db.prepare('SELECT * FROM founder_videos WHERE id = ?').get(videoId) });
});

// "About Overtime Mens Health" company blurb, editable without a code change.
router.get('/about/company', (req, res) => {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'about_overtime'").get();
  res.json({
    about:
      row?.value ||
      'Overtime Mens Health helps men optimize hormones, performance, and longevity through personalized, physician-guided protocols.',
    shopUrl: process.env.SHOPIFY_STORE_URL || 'https://overtimemenshealth.com/shop',
  });
});

router.put('/about/company', requireRole('admin', 'founder', ...OWNER_ROLES), (req, res) => {
  const { about } = req.body || {};
  if (!about) return res.status(400).json({ error: 'about text is required.' });
  db.prepare("INSERT INTO settings (key, value) VALUES ('about_overtime', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(about);
  res.json({ ok: true });
});

module.exports = router;
