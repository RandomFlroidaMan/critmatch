const express = require('express');
const db = require('../db');
const { requireAuth, requireRole } = require('../middleware/requireAuth');
const { id, MEDICAL_DISCLAIMER, MODERATOR_ROLES } = require('../utils');
const { matchShopifyProducts } = require('./shopify');

const router = express.Router();
const CATEGORIES = new Set(['experience', 'stack', 'encouragement']);

function withExtras(post) {
  const author = db.prepare('SELECT display_name, avatar_path, role FROM users WHERE id = ?').get(post.user_id);
  const comments = db
    .prepare(
      `SELECT c.*, u.display_name, u.avatar_path FROM comments c JOIN users u ON u.id = c.user_id
       WHERE c.post_id = ? ORDER BY c.created_at ASC`
    )
    .all(post.id);
  const shopMatches = post.category === 'stack' ? matchShopifyProducts(`${post.title} ${post.body} ${post.compounds || ''}`) : [];
  return { ...post, author, comments, disclaimer: MEDICAL_DISCLAIMER, shopMatches };
}

// Public: only approved posts. Nothing goes live until a moderator reviews it (no
// nudity/inappropriate-content check is automatic - this is the human gate for that).
router.get('/', (req, res) => {
  const category = req.query.category;
  let rows;
  if (category && CATEGORIES.has(category)) {
    rows = db.prepare("SELECT * FROM community_posts WHERE status = 'approved' AND category = ? ORDER BY created_at DESC").all(category);
  } else {
    rows = db.prepare("SELECT * FROM community_posts WHERE status = 'approved' ORDER BY created_at DESC").all();
  }
  res.json({ posts: rows.map(withExtras), disclaimer: MEDICAL_DISCLAIMER });
});

// The logged-in user's own posts, including pending/rejected, so they can see review status.
router.get('/mine', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM community_posts WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ posts: rows.map(withExtras) });
});

router.get('/moderation/queue', requireRole(...MODERATOR_ROLES), (req, res) => {
  const rows = db.prepare("SELECT * FROM community_posts WHERE status = 'pending' ORDER BY created_at ASC").all();
  res.json({ posts: rows.map(withExtras) });
});

router.get('/:id', (req, res) => {
  const post = db.prepare('SELECT * FROM community_posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const isModerator = req.user && MODERATOR_ROLES.includes(req.user.role);
  const isOwner = req.user && req.user.id === post.user_id;
  if (post.status !== 'approved' && !isModerator && !isOwner) {
    return res.status(404).json({ error: 'Post not found.' });
  }
  res.json({ post: withExtras(post) });
});

router.post('/', requireAuth, (req, res) => {
  const { category, title, body, compounds } = req.body || {};
  if (!category || !CATEGORIES.has(category)) return res.status(400).json({ error: 'Invalid category.' });
  if (!title || !body) return res.status(400).json({ error: 'Title and body are required.' });

  const postId = id();
  db.prepare(
    `INSERT INTO community_posts (id, user_id, category, title, body, compounds, status) VALUES (?, ?, ?, ?, ?, ?, 'pending')`
  ).run(postId, req.user.id, category, title.slice(0, 200), body.slice(0, 5000), (compounds || '').slice(0, 500));

  const post = db.prepare('SELECT * FROM community_posts WHERE id = ?').get(postId);
  res.status(201).json({
    post: withExtras(post),
    message: 'Submitted! Your post is awaiting staff review and will appear once approved.',
  });
});

router.post('/:id/moderate', requireRole(...MODERATOR_ROLES), (req, res) => {
  const post = db.prepare('SELECT * FROM community_posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  if (post.status !== 'pending') return res.status(409).json({ error: 'This post has already been reviewed.' });

  const { action, reason } = req.body || {};
  if (action === 'approve') {
    db.prepare(`UPDATE community_posts SET status = 'approved', moderated_by = ?, moderated_at = datetime('now') WHERE id = ?`).run(req.user.id, post.id);
  } else if (action === 'reject') {
    db.prepare(
      `UPDATE community_posts SET status = 'rejected', moderated_by = ?, moderated_at = datetime('now'), rejection_reason = ? WHERE id = ?`
    ).run(req.user.id, (reason || '').slice(0, 500), post.id);
  } else {
    return res.status(400).json({ error: "action must be 'approve' or 'reject'." });
  }
  res.json({ post: withExtras(db.prepare('SELECT * FROM community_posts WHERE id = ?').get(post.id)) });
});

router.post('/:id/comments', requireAuth, (req, res) => {
  const post = db.prepare('SELECT id FROM community_posts WHERE id = ?').get(req.params.id);
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  const { body } = req.body || {};
  if (!body) return res.status(400).json({ error: 'Comment cannot be empty.' });

  const commentId = id();
  db.prepare(`INSERT INTO comments (id, post_id, user_id, body) VALUES (?, ?, ?, ?)`).run(
    commentId,
    post.id,
    req.user.id,
    body.slice(0, 2000)
  );
  const fullPost = db.prepare('SELECT * FROM community_posts WHERE id = ?').get(post.id);
  res.status(201).json({ post: withExtras(fullPost) });
});

module.exports = router;
