import express from 'express';
import {
  enrichProduct,
  getDb,
  logInventoryChange,
  recordPriceHistory,
  saveDb,
} from '../db.js';
import { requireAdmin, requireAuth, sanitizeUser } from '../utils/auth.js';
import { makeId, nowIso, safeNumber } from '../utils/ids.js';
import { syncExternalCatalog } from '../catalogSync.js';
import { removeProductFromImageIndex } from '../ai/imageSimilarity.js';

const router = express.Router();

// Enforce authentication + administrator role on ALL admin routes
router.use(requireAuth, requireAdmin);

// Sync real market products with genuine images from DummyJSON & FakeStoreAPI
router.post('/sync-catalog', async (_req, res) => {
  try {
    const db = getDb();
    const result = await syncExternalCatalog(db);
    saveDb(db);
    res.json({
      ...result,
      message: `Catalog synced! Added ${result.addedProducts} real product(s) & ${result.addedReviews} review(s). Total: ${result.totalProducts}.`,
    });
  } catch (err) {
    res.status(502).json({ error: `Sync failed: ${err.message}` });
  }
});

// Dashboard Overview KPIs
router.get('/overview', (_req, res) => {
  const db = getDb();
  const activeProducts = db.products.filter((p) => p.active);
  const lowStockProducts = db.products
    .filter((p) => p.active && p.stock <= 8)
    .sort((a, b) => a.stock - b.stock)
    .map(enrichProduct);

  const nonCancelled = db.orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = nonCancelled.reduce((s, o) => s + safeNumber(o.totals?.total, 0), 0);

  const categoryRevenue = {};
  for (const order of nonCancelled) {
    for (const item of order.items || []) {
      const cat = item.category || 'other';
      categoryRevenue[cat] = (categoryRevenue[cat] || 0) + safeNumber(item.lineTotal, 0);
    }
  }

  const pendingReviews = db.reviews.filter((r) => r.status === 'pending').length;
  const openRequests = db.orders.filter(
    (o) =>
      o.cancellationRequest?.status === 'requested' ||
      o.returnRequest?.status === 'requested'
  ).length;

  res.json({
    stats: {
      totalUsers: db.users.length,
      totalProducts: activeProducts.length,
      totalOrders: db.orders.length,
      totalRevenue,
      lowStockCount: lowStockProducts.length,
      pendingReviews,
      openRequests,
      savedMissions: db.missions.length,
    },
    recentOrders: db.orders.slice(0, 6),
    lowStockProducts,
    categoryRevenue: Object.entries(categoryRevenue)
      .map(([category, revenue]) => ({ category, revenue }))
      .sort((a, b) => b.revenue - a.revenue),
  });
});

// ========== PRODUCTS MANAGEMENT ==========
router.get('/products', (_req, res) => {
  const db = getDb();
  res.json({ products: db.products.map(enrichProduct) });
});

router.post('/products', (req, res) => {
  const body = req.body || {};
  if (!body.name || !body.category || !body.brand || !body.price) {
    return res.status(400).json({ error: 'Name, brand, category, and price are required.' });
  }
  const db = getDb();
  const id = body.id ? String(body.id).trim() : makeId(body.category.slice(0, 3));
  const price = Math.max(1, Math.round(Number(body.price)));
  const mrp = Math.max(price, Math.round(Number(body.mrp || price)));
  const stock = Math.max(0, Math.floor(Number(body.stock || 0)));

  const product = {
    id,
    name: String(body.name).trim(),
    brand: String(body.brand).trim(),
    category: String(body.category).trim().toLowerCase(),
    subcategory: String(body.subcategory || body.category).trim(),
    price,
    mrp,
    stock,
    shortTag: String(body.shortTag || body.category.toUpperCase()).trim(),
    description: String(body.description || '').trim(),
    highlights: Array.isArray(body.highlights)
      ? body.highlights
      : String(body.highlights || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    tags: Array.isArray(body.tags)
      ? body.tags
      : String(body.tags || '')
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
    specs: typeof body.specs === 'object' && body.specs ? body.specs : {},
    compat: typeof body.compat === 'object' && body.compat ? body.compat : { type: body.category },
    qualityTier: Math.min(5, Math.max(1, Number(body.qualityTier || 3))),
    popularity: Number(body.popularity || 75),
    useCases: Array.isArray(body.useCases) ? body.useCases : ['wfh'],
    images:
      Array.isArray(body.images) && body.images.length > 0
        ? body.images
        : [`/api/assets/product/${id}.svg`],
    visualProfile: body.visualProfile || {
      colorName: 'slate',
      bodyHex: '#334155',
      accentHex: '#4F46E5',
      rgb: [51, 65, 85],
      brightness: 0.35,
      saturation: 0.2,
      aspect: 1.33,
      edgeDensity: 0.5,
    },
    active: body.active !== false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  db.products.unshift(product);
  recordPriceHistory(id, price);
  logInventoryChange({
    productId: id,
    productName: product.name,
    delta: stock,
    newStock: stock,
    reason: 'Initial product creation',
    actorEmail: req.user.email,
  });
  saveDb();
  res.status(201).json({ product: enrichProduct(product), message: 'Product created.' });
});

router.put('/products/:id', (req, res) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const b = req.body || {};
  const oldStock = product.stock;

  if (typeof b.name === 'string' && b.name.trim()) product.name = b.name.trim();
  if (typeof b.brand === 'string' && b.brand.trim()) product.brand = b.brand.trim();
  if (typeof b.category === 'string' && b.category.trim()) product.category = b.category.trim().toLowerCase();
  if (typeof b.subcategory === 'string') product.subcategory = b.subcategory.trim();
  if (typeof b.description === 'string') product.description = b.description.trim();
  if (typeof b.shortTag === 'string') product.shortTag = b.shortTag.trim();
  if (b.price !== undefined) {
    product.price = Math.max(1, Math.round(Number(b.price)));
    recordPriceHistory(product.id, product.price);
  }
  if (b.mrp !== undefined) product.mrp = Math.max(product.price, Math.round(Number(b.mrp)));
  if (b.stock !== undefined) {
    product.stock = Math.max(0, Math.floor(Number(b.stock)));
    if (product.stock !== oldStock) {
      logInventoryChange({
        productId: product.id,
        productName: product.name,
        delta: product.stock - oldStock,
        newStock: product.stock,
        reason: b.stockReason || 'Admin inventory update',
        actorEmail: req.user.email,
      });
    }
  }
  if (b.qualityTier !== undefined) product.qualityTier = Math.min(5, Math.max(1, Number(b.qualityTier)));
  if (typeof b.active === 'boolean') product.active = b.active;
  if (b.specs && typeof b.specs === 'object') product.specs = b.specs;
  if (Array.isArray(b.images) && b.images.length > 0) {
    const changed = JSON.stringify(product.images || []) !== JSON.stringify(b.images);
    product.images = b.images;
    if (changed) removeProductFromImageIndex(product.id);
  }
  if (Array.isArray(b.highlights)) product.highlights = b.highlights;
  product.updatedAt = nowIso();

  saveDb();
  res.json({ product: enrichProduct(product), message: 'Product updated.' });
});

router.delete('/products/:id', (req, res) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  // Soft deactivate to preserve order/snapshot history
  product.active = false;
  product.updatedAt = nowIso();
  removeProductFromImageIndex(product.id);
  saveDb();
  res.json({ product: enrichProduct(product), message: 'Product deactivated.' });
});

// ========== INVENTORY ==========
router.get('/inventory/logs', (_req, res) => {
  const db = getDb();
  res.json({ logs: db.inventoryLogs.slice(0, 100) });
});

// ========== ORDERS MANAGEMENT ==========
router.get('/orders', (_req, res) => {
  const db = getDb();
  res.json({
    orders: [...db.orders].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
  });
});

router.put('/orders/:id/status', (req, res) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const allowed = ['confirmed', 'packed', 'shipped', 'out_for_delivery', 'delivered', 'cancelled'];
  const { status, note, handleRequest } = req.body || {};

  if (handleRequest?.type === 'cancel') {
    if (order.cancellationRequest) {
      order.cancellationRequest.status = handleRequest.decision;
      if (handleRequest.decision === 'approved' && order.status !== 'cancelled') {
        order.status = 'cancelled';
        order.timeline.push({ status: 'cancelled', label: 'Cancellation Approved by Admin', at: nowIso() });
        for (const li of order.items) {
          const p = db.products.find((pr) => pr.id === li.productId);
          if (p) {
            p.stock += li.quantity;
            logInventoryChange({
              productId: p.id,
              productName: p.name,
              delta: li.quantity,
              newStock: p.stock,
              reason: `Admin approved cancel ${order.orderNumber}`,
              actorEmail: req.user.email,
            });
          }
        }
      }
    }
  } else if (handleRequest?.type === 'return') {
    if (order.returnRequest) {
      order.returnRequest.status = handleRequest.decision;
      order.timeline.push({
        status: order.status,
        label: `Return request ${handleRequest.decision} by Admin`,
        at: nowIso(),
      });
    }
  } else if (status && allowed.includes(status)) {
    order.status = status;
    const labelMap = {
      confirmed: 'Order Confirmed',
      packed: 'Packed & Quality Checked',
      shipped: 'Shipped via Express Courier',
      out_for_delivery: 'Out for Delivery',
      delivered: 'Delivered Successfully',
      cancelled: 'Cancelled by Administrator',
    };
    order.timeline.push({
      status,
      label: note ? `${labelMap[status]} — ${note}` : labelMap[status],
      at: nowIso(),
    });
  }

  order.updatedAt = nowIso();
  saveDb();
  res.json({ order, message: 'Order updated.' });
});

// ========== CUSTOMERS MANAGEMENT ==========
router.get('/users', (_req, res) => {
  const db = getDb();
  const users = db.users.map((u) => {
    const orderCount = db.orders.filter((o) => o.userId === u.id).length;
    const totalSpend = db.orders
      .filter((o) => o.userId === u.id && o.status !== 'cancelled')
      .reduce((s, o) => s + safeNumber(o.totals?.total, 0), 0);
    return {
      ...sanitizeUser(u),
      orderCount,
      totalSpend,
    };
  });
  res.json({ users });
});

router.put('/users/:id/status', (req, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
  }
  const { status } = req.body || {};
  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status.' });
  }
  user.status = status;
  saveDb();
  res.json({ user: sanitizeUser(user), message: `User status updated to ${status}.` });
});

// ========== REVIEWS MODERATION ==========
router.get('/reviews', (_req, res) => {
  const db = getDb();
  const prodMap = new Map(db.products.map((p) => [p.id, p.name]));
  const reviews = db.reviews
    .map((r) => ({ ...r, productName: prodMap.get(r.productId) || r.productId }))
    .sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  res.json({ reviews });
});

router.put('/reviews/:id', (req, res) => {
  const db = getDb();
  const review = db.reviews.find((r) => r.id === req.params.id);
  if (!review) return res.status(404).json({ error: 'Review not found.' });
  const { status } = req.body || {};
  if (!['approved', 'rejected', 'pending'].includes(status)) {
    return res.status(400).json({ error: 'Invalid review status.' });
  }
  review.status = status;
  review.updatedAt = nowIso();
  saveDb();
  res.json({ review, message: `Review marked as ${status}.` });
});

router.delete('/reviews/:id', (req, res) => {
  const db = getDb();
  const idx = db.reviews.findIndex((r) => r.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
  db.reviews.splice(idx, 1);
  saveDb();
  res.json({ deleted: true, message: 'Review deleted.' });
});

export default router;
