const express = require('express');
const db = require('../db');
const { requireRole } = require('../middleware/requireAuth');
const { id, OWNER_ROLES } = require('../utils');
const MANAGE_ROLES = ['admin', 'staff', 'founder', ...OWNER_ROLES];

const router = express.Router();

function matchShopifyProducts(text) {
  if (!text) return [];
  const haystack = text.toLowerCase();
  const products = db.prepare('SELECT * FROM shopify_products').all();
  return products.filter((p) => haystack.includes(p.keyword.toLowerCase()));
}

router.get('/', (req, res) => {
  res.json({ products: db.prepare('SELECT * FROM shopify_products ORDER BY created_at DESC').all() });
});

router.get('/store-url', (req, res) => {
  res.json({ url: process.env.SHOPIFY_STORE_URL || 'https://overtimemenshealth.com/shop' });
});

// Admin-maintained keyword -> product mapping so "Shop this stack" CTAs stay current without a code change.
router.post('/', requireRole(...MANAGE_ROLES), (req, res) => {
  const { keyword, title, product_url, image_url } = req.body || {};
  if (!keyword || !title || !product_url) {
    return res.status(400).json({ error: 'keyword, title, and product_url are required.' });
  }
  const productId = id();
  db.prepare(
    `INSERT INTO shopify_products (id, keyword, title, product_url, image_url) VALUES (?, ?, ?, ?, ?)`
  ).run(productId, keyword.toLowerCase().trim(), title, product_url, image_url || null);
  res.status(201).json({ product: db.prepare('SELECT * FROM shopify_products WHERE id = ?').get(productId) });
});

router.delete('/:id', requireRole(...MANAGE_ROLES), (req, res) => {
  db.prepare('DELETE FROM shopify_products WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
module.exports.matchShopifyProducts = matchShopifyProducts;
