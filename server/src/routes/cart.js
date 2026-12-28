import express from 'express';
import { enrichProduct, getDb, getProductsMap, saveDb } from '../db.js';
import { requireAuth } from '../utils/auth.js';
import { calculateOrderTotals, COUPONS } from '../utils/pricing.js';
import { checkBasketCompatibility } from '../ai/compatibilityEngine.js';

const router = express.Router();

function buildCartResponse(userId, couponCode = null) {
  const db = getDb();
  const items = db.carts[userId] || [];
  const saved = db.savedForLater[userId] || [];
  const productsMap = getProductsMap();
  const enrichedMap = new Map();
  for (const [id, p] of productsMap.entries()) {
    enrichedMap.set(id, enrichProduct(p));
  }

  const totals = calculateOrderTotals(items, enrichedMap, couponCode);
  const cartProducts = totals.lineItems.map((li) => enrichedMap.get(li.productId)).filter(Boolean);
  const compatibility = checkBasketCompatibility(cartProducts, [...enrichedMap.values()]);

  const savedProducts = saved
    .map((id) => enrichedMap.get(id))
    .filter(Boolean);

  return {
    items: totals.lineItems,
    totals,
    compatibility,
    savedForLater: savedProducts,
    availableCoupons: Object.values(COUPONS),
  };
}

// Public compatibility check & quote for guest carts
router.post('/quote', (req, res) => {
  const { items = [], couponCode = null } = req.body || {};
  const db = getDb();
  const enrichedMap = new Map(db.products.map((p) => [p.id, enrichProduct(p)]));
  const totals = calculateOrderTotals(items, enrichedMap, couponCode);
  const cartProducts = totals.lineItems.map((li) => enrichedMap.get(li.productId)).filter(Boolean);
  const compatibility = checkBasketCompatibility(cartProducts, [...enrichedMap.values()]);
  res.json({
    items: totals.lineItems,
    totals,
    compatibility,
    availableCoupons: Object.values(COUPONS),
  });
});

// Get authenticated user cart
router.get('/', requireAuth, (req, res) => {
  res.json(buildCartResponse(req.user.id, req.query.coupon || null));
});

// Merge guest items into user cart on login
router.post('/merge', requireAuth, (req, res) => {
  const incoming = Array.isArray(req.body?.items) ? req.body.items : [];
  const db = getDb();
  const current = db.carts[req.user.id] || [];
  const productsMap = getProductsMap();

  for (const item of incoming) {
    const p = productsMap.get(item.productId);
    if (!p || !p.active || p.stock <= 0) continue;
    const qty = Math.max(1, Math.min(p.stock, Math.floor(Number(item.quantity) || 1)));
    const existing = current.find((c) => c.productId === p.id);
    if (existing) {
      existing.quantity = Math.min(p.stock, Math.max(existing.quantity, qty));
    } else {
      current.push({ productId: p.id, quantity: qty });
    }
  }
  db.carts[req.user.id] = current;
  saveDb();
  res.json(buildCartResponse(req.user.id));
});

// Add / increment product in cart
router.post('/items', requireAuth, (req, res) => {
  const { productId, quantity = 1 } = req.body || {};
  const db = getDb();
  const product = db.products.find((p) => p.id === productId && p.active);
  if (!product) return res.status(404).json({ error: 'Product not found or inactive.' });
  if (product.stock <= 0) return res.status(400).json({ error: `${product.name} is currently out of stock.` });

  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const cart = db.carts[req.user.id] || [];
  const existing = cart.find((c) => c.productId === productId);
  if (existing) {
    existing.quantity = Math.min(product.stock, existing.quantity + qty);
  } else {
    cart.push({ productId, quantity: Math.min(product.stock, qty) });
  }
  db.carts[req.user.id] = cart;
  // Remove from saved for later if re-added
  if (db.savedForLater[req.user.id]) {
    db.savedForLater[req.user.id] = db.savedForLater[req.user.id].filter((id) => id !== productId);
  }
  saveDb();
  res.json(buildCartResponse(req.user.id));
});

// Bulk add Mission Basket to cart with server stock validation
router.post('/bulk-add', requireAuth, (req, res) => {
  const { items = [], replaceExisting = false } = req.body || {};
  const db = getDb();
  const productsMap = getProductsMap();
  const cart = replaceExisting ? [] : [...(db.carts[req.user.id] || [])];
  const warnings = [];

  for (const item of items) {
    const p = productsMap.get(item.productId);
    if (!p || !p.active || p.stock <= 0) {
      warnings.push(`${item.productId} is unavailable and was skipped.`);
      continue;
    }
    const qty = Math.max(1, Math.min(p.stock, Math.floor(Number(item.quantity) || 1)));
    const existing = cart.find((c) => c.productId === p.id);
    if (existing) existing.quantity = Math.min(p.stock, qty);
    else cart.push({ productId: p.id, quantity: qty });
  }

  db.carts[req.user.id] = cart;
  saveDb();
  res.json({ ...buildCartResponse(req.user.id), warnings });
});

// Update item quantity
router.put('/items/:productId', requireAuth, (req, res) => {
  const qty = Math.floor(Number(req.body?.quantity));
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.productId);
  let cart = db.carts[req.user.id] || [];

  if (!Number.isFinite(qty) || qty <= 0) {
    cart = cart.filter((c) => c.productId !== req.params.productId);
  } else {
    if (!product || !product.active) {
      return res.status(404).json({ error: 'Product unavailable.' });
    }
    if (qty > product.stock) {
      return res.status(400).json({ error: `Only ${product.stock} unit(s) available in stock.` });
    }
    const existing = cart.find((c) => c.productId === req.params.productId);
    if (existing) existing.quantity = qty;
    else cart.push({ productId: req.params.productId, quantity: qty });
  }
  db.carts[req.user.id] = cart;
  saveDb();
  res.json(buildCartResponse(req.user.id, req.body?.couponCode || null));
});

// Remove item
router.delete('/items/:productId', requireAuth, (req, res) => {
  const db = getDb();
  db.carts[req.user.id] = (db.carts[req.user.id] || []).filter(
    (c) => c.productId !== req.params.productId
  );
  saveDb();
  res.json(buildCartResponse(req.user.id));
});

// Move item to Save For Later
router.post('/save-for-later/:productId', requireAuth, (req, res) => {
  const db = getDb();
  const pid = req.params.productId;
  db.carts[req.user.id] = (db.carts[req.user.id] || []).filter((c) => c.productId !== pid);
  const saved = db.savedForLater[req.user.id] || [];
  if (!saved.includes(pid)) saved.unshift(pid);
  db.savedForLater[req.user.id] = saved;
  saveDb();
  res.json(buildCartResponse(req.user.id));
});

router.delete('/save-for-later/:productId', requireAuth, (req, res) => {
  const db = getDb();
  db.savedForLater[req.user.id] = (db.savedForLater[req.user.id] || []).filter(
    (id) => id !== req.params.productId
  );
  saveDb();
  res.json(buildCartResponse(req.user.id));
});

// Wishlist endpoints
router.get('/wishlist', requireAuth, (req, res) => {
  const db = getDb();
  const ids = db.wishlists[req.user.id] || [];
  const items = ids
    .map((id) => db.products.find((p) => p.id === id))
    .filter(Boolean)
    .map(enrichProduct);
  res.json({ ids, items });
});

router.post('/wishlist/toggle', requireAuth, (req, res) => {
  const { productId } = req.body || {};
  const db = getDb();
  const ids = db.wishlists[req.user.id] || [];
  const exists = ids.includes(productId);
  db.wishlists[req.user.id] = exists ? ids.filter((id) => id !== productId) : [productId, ...ids];
  saveDb();
  res.json({
    ids: db.wishlists[req.user.id],
    added: !exists,
  });
});

export default router;
