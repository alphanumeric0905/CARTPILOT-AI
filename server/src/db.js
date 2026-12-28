import fs from 'fs';
import path from 'path';
import { DATA_FILE } from './config.js';
import { buildSeedData } from './seed.js';
import { makeExtraIndianProducts, makeExtraReviews } from './extraCatalogSeed.js';

let dbCache = null;
const CURRENT_SCHEMA_VERSION = 4;

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function mergeExtraIndianCatalog(parsed) {
  const extras = makeExtraIndianProducts();
  const extraReviews = makeExtraReviews();
  const pIds = new Set(parsed.products.map((p) => p.id));
  const rIds = new Set(parsed.reviews.map((r) => r.id));
  let added = 0;

  for (const p of extras) {
    if (!pIds.has(p.id)) {
      parsed.products.push(p);
      pIds.add(p.id);
      added += 1;
    }
  }
  for (const r of extraReviews) {
    if (!rIds.has(r.id)) {
      parsed.reviews.push(r);
      rIds.add(r.id);
    }
  }
  parsed.meta = { ...(parsed.meta || {}), version: CURRENT_SCHEMA_VERSION };
  return added;
}

export function saveDb(data = dbCache) {
  if (!data) return;
  ensureDir(DATA_FILE);
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
  dbCache = data;
}

export function loadDb({ forceReseed = false } = {}) {
  ensureDir(DATA_FILE);
  if (!forceReseed && fs.existsSync(DATA_FILE)) {
    try {
      const raw = fs.readFileSync(DATA_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.users)) {
        // Ensure newer collections exist if migrating
        parsed.carts = parsed.carts || {};
        parsed.wishlists = parsed.wishlists || {};
        parsed.savedForLater = parsed.savedForLater || {};
        parsed.missions = parsed.missions || [];
        parsed.orders = parsed.orders || [];
        parsed.reviews = parsed.reviews || [];
        parsed.inventoryLogs = parsed.inventoryLogs || [];
        parsed.activityLogs = parsed.activityLogs || [];
        parsed.priceHistory = parsed.priceHistory || {};

        // Non-destructively upgrade v1 -> v2 with expanded multi-category Indian catalog
        if ((parsed.meta?.version || 1) < CURRENT_SCHEMA_VERSION) {
          const added = mergeExtraIndianCatalog(parsed);
          console.log(`Upgraded CartPilot DB schema to v${CURRENT_SCHEMA_VERSION} (+${added} multi-category products).`);
          saveDb(parsed);
        }
        dbCache = parsed;
        return dbCache;
      }
    } catch (err) {
      console.error('Failed to parse db.json, recreating seed:', err.message);
    }
  }
  const seeded = buildSeedData();
  mergeExtraIndianCatalog(seeded);
  saveDb(seeded);
  return dbCache;
}

export function getDb() {
  if (!dbCache) {
    return loadDb();
  }
  return dbCache;
}

export function getProductsMap() {
  const db = getDb();
  const map = new Map();
  for (const p of db.products) {
    map.set(p.id, p);
  }
  return map;
}

export function getProductRatingStats(productId) {
  const db = getDb();
  const approved = db.reviews.filter(
    (r) => r.productId === productId && r.status === 'approved'
  );
  if (approved.length === 0) {
    return { average: 0, count: 0, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
  }
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of approved) {
    const rating = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0)));
    dist[rating] += 1;
    sum += rating;
  }
  return {
    average: Number((sum / approved.length).toFixed(1)),
    count: approved.length,
    distribution: dist,
  };
}

export function enrichProduct(product) {
  if (!product) return null;
  const stats = getProductRatingStats(product.id);
  const mrp = Math.max(product.price, product.mrp || product.price);
  const discountPercent = mrp > product.price ? Math.round(((mrp - product.price) / mrp) * 100) : 0;

  // Targeted YouTube product review/demo redirect so every single product has a working video link
  const ytQuery = encodeURIComponent(`${product.brand || ''} ${product.name || ''} review demo`.trim());
  const videoUrl =
    product.videoUrl || `https://www.youtube.com/results?search_query=${ytQuery}`;

  // Ensure every product always has rich, helpful structured specifications
  const baseSpecs = { ...(product.specs || {}) };
  if (!baseSpecs.brand && product.brand) baseSpecs.brand = product.brand;
  if (!baseSpecs.category && product.category) {
    baseSpecs.category = String(product.category)
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  if (!baseSpecs.warranty && ['laptops', 'smartphones', 'tablets', 'monitors', 'keyboards', 'mice', 'webcams', 'docks', 'audio', 'watches', 'kitchen', 'accessories'].includes(product.category)) {
    baseSpecs.warranty = '1 Year Manufacturer Warranty';
  }
  if (!baseSpecs.returnPolicy) {
    baseSpecs.returnPolicy = product.category === 'groceries' ? 'Non-returnable (freshness guaranteed)' : '7-Day Easy Replacement / Return';
  }
  if (!baseSpecs.shipping) {
    baseSpecs.shipping = 'Free express delivery above ₹999';
  }
  if (!baseSpecs.inTheBox && ['laptops', 'smartphones', 'tablets', 'monitors', 'keyboards', 'mice', 'webcams', 'audio', 'kitchen'].includes(product.category)) {
    baseSpecs.inTheBox = `${product.brand} ${product.subcategory || 'Unit'}, User Manual & Standard Cable/Accessories`;
  }

  return {
    ...product,
    specs: baseSpecs,
    videoUrl,
    mrp,
    discountPercent,
    rating: stats.average,
    reviewCount: stats.count,
    ratingDistribution: stats.distribution,
  };
}

export function recordPriceHistory(productId, price) {
  const db = getDb();
  if (!db.priceHistory[productId]) {
    db.priceHistory[productId] = [];
  }
  const list = db.priceHistory[productId];
  const last = list[list.length - 1];
  if (!last || last.price !== price) {
    list.push({ price, at: new Date().toISOString() });
    if (list.length > 20) list.shift();
  }
}

export function logInventoryChange({ productId, productName, delta, newStock, reason, actorEmail }) {
  const db = getDb();
  db.inventoryLogs.unshift({
    id: `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    productId,
    productName,
    delta,
    newStock,
    reason,
    actorEmail: actorEmail || 'system',
    at: new Date().toISOString(),
  });
  if (db.inventoryLogs.length > 300) {
    db.inventoryLogs.length = 300;
  }
}
