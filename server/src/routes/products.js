import express from 'express';
import { enrichProduct, getDb, saveDb } from '../db.js';
import { optionalAuth } from '../utils/auth.js';
import { checkBasketCompatibility } from '../ai/compatibilityEngine.js';
import { scoreProductFit } from '../ai/scoringEngine.js';
import { deterministicParseGoal } from '../ai/missionEngine.js';

const router = express.Router();

// List categories & brands facets
router.get('/meta/facets', (_req, res) => {
  const db = getDb();
  const active = db.products.filter((p) => p.active);
  const categories = {};
  const brands = new Set();
  let minPrice = Infinity;
  let maxPrice = 0;

  for (const p of active) {
    categories[p.category] = (categories[p.category] || 0) + 1;
    brands.add(p.brand);
    if (p.price < minPrice) minPrice = p.price;
    if (p.price > maxPrice) maxPrice = p.price;
  }

  res.json({
    categories: Object.entries(categories).map(([slug, count]) => ({ slug, count })),
    brands: [...brands].sort(),
    priceRange: { min: Number.isFinite(minPrice) ? minPrice : 0, max: maxPrice },
    totalProducts: active.length,
  });
});

// Product catalogue listing with search, filters, sorting, pagination
router.get('/', optionalAuth, (req, res) => {
  const db = getDb();
  const {
    q = '',
    category = '',
    brand = '',
    minPrice,
    maxPrice,
    inStock,
    minRating,
    ramGb,
    wireless,
    sort = 'popular',
    page = '1',
    limit = '12',
  } = req.query;

  let list = db.products.filter((p) => p.active).map(enrichProduct);

  const query = String(q || '').trim().toLowerCase();
  if (query) {
    const terms = query.split(/\s+/).filter(Boolean);
    list = list.filter((p) => {
      const hay = `${p.name} ${p.brand} ${p.category} ${p.subcategory || ''} ${p.description} ${(p.tags || []).join(' ')} ${(p.highlights || []).join(' ')} ${JSON.stringify(p.specs || {})}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    // Record search for logged-in user if personalization enabled
    if (req.user && req.user.preferences?.personalizationEnabled !== false) {
      req.user.activity = req.user.activity || { viewedProductIds: [], comparedProductIds: [], recentSearches: [] };
      const rs = req.user.activity.recentSearches;
      if (!rs.includes(query)) {
        rs.unshift(query);
        if (rs.length > 10) rs.length = 10;
        saveDb();
      }
    }
  }

  if (category && category !== 'all') {
    const cats = String(category).split(',').map((c) => c.trim().toLowerCase());
    list = list.filter((p) => cats.includes(p.category.toLowerCase()));
  }
  if (brand && brand !== 'all') {
    const brs = String(brand).split(',').map((b) => b.trim().toLowerCase());
    list = list.filter((p) => brs.includes(p.brand.toLowerCase()));
  }
  if (minPrice !== undefined && minPrice !== '') {
    list = list.filter((p) => p.price >= Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== '') {
    list = list.filter((p) => p.price <= Number(maxPrice));
  }
  if (inStock === 'true' || inStock === '1') {
    list = list.filter((p) => p.stock > 0);
  }
  if (minRating !== undefined && minRating !== '') {
    list = list.filter((p) => p.rating >= Number(minRating));
  }
  if (ramGb) {
    list = list.filter((p) => (p.specs?.ramGb || 0) >= Number(ramGb));
  }
  if (wireless === 'true') {
    list = list.filter((p) => Boolean(p.specs?.wireless));
  }

  // Sorting
  switch (sort) {
    case 'price_asc':
      list.sort((a, b) => a.price - b.price);
      break;
    case 'price_desc':
      list.sort((a, b) => b.price - a.price);
      break;
    case 'rating':
      list.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case 'discount':
      list.sort((a, b) => b.discountPercent - a.discountPercent);
      break;
    case 'newest':
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      break;
    default:
      list.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
      break;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(48, Math.max(1, parseInt(limit, 10) || 12));
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const items = list.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  res.json({
    items,
    pagination: { page: pageNum, limit: limitNum, total, totalPages },
  });
});

// Personalized recommendations with explainable reasons
router.get('/personalized/for-you', optionalAuth, (req, res) => {
  const db = getDb();
  const active = db.products.filter((p) => p.active && p.stock > 0).map(enrichProduct);
  const user = req.user;

  if (!user || user.preferences?.personalizationEnabled === false) {
    const trending = [...active]
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 6)
      .map((p) => ({
        ...p,
        recommendationReason: 'Popular & highly rated across CartPilot AI shoppers.',
      }));
    return res.json({
      personalized: false,
      items: trending,
      note: user
        ? 'Personalization is disabled in your Account Privacy settings.'
        : 'Sign in for recommendations tailored to your missions, budget, and purchases.',
    });
  }

  const userOrders = db.orders.filter((o) => o.userId === user.id);
  const ownedIds = new Set(userOrders.flatMap((o) => o.items.map((i) => i.productId)));
  const ownedCats = new Set(userOrders.flatMap((o) => o.items.map((i) => i.category)));
  const userMissions = db.missions.filter((m) => m.userId === user.id);
  const missionCats = new Set(
    userMissions.flatMap((m) => m.requirements?.mandatoryCategories || [])
  );
  const prefBrands = new Set((user.preferences?.preferredBrands || []).map((b) => b.toLowerCase()));
  const prefCats = new Set((user.preferences?.interestedCategories || []).map((c) => c.toLowerCase()));
  const viewedIds = user.activity?.viewedProductIds || [];

  const scored = active
    .filter((p) => !ownedIds.has(p.id))
    .map((p) => {
      let score = (p.popularity || 50) * 0.35 + p.rating * 8;
      const reasons = [];

      if (prefBrands.has(p.brand.toLowerCase())) {
        score += 22;
        reasons.push(`Matches your preferred brand ${p.brand}`);
      }
      if (prefCats.has(p.category.toLowerCase())) {
        score += 18;
        reasons.push(`In your saved interest category (${p.category})`);
      }
      if (missionCats.has(p.category)) {
        score += 20;
        reasons.push('Aligned with your saved Shopping Missions');
      }
      if (ownedCats.size > 0 && !ownedCats.has(p.category)) {
        score += 12;
        reasons.push('Complements items from your previous orders');
      }
      if (viewedIds.includes(p.id)) {
        score += 10;
        reasons.push('Recently viewed by you');
      }

      return {
        ...p,
        _score: score,
        recommendationReason:
          reasons[0] || `Top-rated ${p.category} pick (${p.rating || 'New'}★)`,
      };
    })
    .sort((a, b) => b._score - a._score)
    .slice(0, 6)
    .map(({ _score, ...rest }) => rest);

  res.json({ personalized: true, items: scored });
});

// Compare multiple products + compatibility report
router.get('/compare/batch', (req, res) => {
  const ids = String(req.query.ids || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);
  const db = getDb();
  const selected = ids
    .map((id) => db.products.find((p) => p.id === id))
    .filter(Boolean)
    .map(enrichProduct);

  const compatibility = checkBasketCompatibility(selected, db.products.map(enrichProduct));
  res.json({ products: selected, compatibility });
});

// Requirement Fit Score for a single product against a goal string
router.post('/:id/fit-score', (req, res) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.id && p.active);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  const enriched = enrichProduct(product);
  const goalText = String(req.body?.goal || '');
  const parsed = deterministicParseGoal(goalText || `${product.category} under ${product.price + 10000}`);
  const fit = scoreProductFit(enriched, parsed, parsed.maxBudget);
  res.json({ productId: product.id, parsedRequirements: parsed, fit });
});

// Single product detail + related products
router.get('/:id', optionalAuth, (req, res) => {
  const db = getDb();
  const raw = db.products.find((p) => p.id === req.params.id);
  if (!raw) return res.status(404).json({ error: 'Product not found.' });

  if (req.user && req.user.preferences?.personalizationEnabled !== false) {
    req.user.activity = req.user.activity || { viewedProductIds: [], comparedProductIds: [], recentSearches: [] };
    req.user.activity.viewedProductIds = [
      raw.id,
      ...req.user.activity.viewedProductIds.filter((x) => x !== raw.id),
    ].slice(0, 20);
    saveDb();
  }

  const product = enrichProduct(raw);
  const related = db.products
    .filter(
      (p) =>
        p.active &&
        p.id !== raw.id &&
        (p.category === raw.category || (p.useCases || []).some((u) => (raw.useCases || []).includes(u)))
    )
    .sort((a, b) => {
      const sameCatA = a.category === raw.category ? 10 : 0;
      const sameCatB = b.category === raw.category ? 10 : 0;
      return sameCatB + (b.popularity || 0) * 0.1 - (sameCatA + (a.popularity || 0) * 0.1);
    })
    .slice(0, 4)
    .map(enrichProduct);

  const complementary = db.products
    .filter((p) => p.active && p.stock > 0 && p.category !== raw.category)
    .filter((p) => {
      if (raw.category === 'laptops') return ['monitors', 'keyboards', 'mice', 'docks', 'accessories'].includes(p.category);
      if (raw.category === 'monitors') return ['keyboards', 'mice', 'webcams', 'chairs'].includes(p.category);
      return true;
    })
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0))
    .slice(0, 4)
    .map(enrichProduct);

  res.json({
    product,
    related,
    complementary,
    priceHistory: db.priceHistory[raw.id] || [],
  });
});

export default router;
