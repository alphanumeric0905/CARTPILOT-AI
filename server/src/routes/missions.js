import express from 'express';
import { enrichProduct, getDb, saveDb } from '../db.js';
import { optionalAuth, requireAuth } from '../utils/auth.js';
import { makeId, nowIso } from '../utils/ids.js';
import { checkBasketCompatibility } from '../ai/compatibilityEngine.js';
import { generateMissionBaskets, revalidateMissionSnapshot } from '../ai/missionEngine.js';
import { scoreProductFit, scoreBasketFit } from '../ai/scoringEngine.js';

const router = express.Router();

// Generate Value, Balanced, and Premium baskets for any goal (text/voice/refined)
router.post('/generate', optionalAuth, async (req, res) => {
  const { goal = '', overrides = {}, lockedMap = {}, quantityMap = {} } = req.body || {};
  if (!String(goal || '').trim() && !overrides?.mandatoryCategories?.length) {
    return res.status(400).json({ error: 'Please describe your shopping goal and budget.' });
  }

  const db = getDb();
  const products = db.products.map(enrichProduct);
  const result = await generateMissionBaskets({
    goalText: goal,
    products,
    overrides,
    lockedMap,
    quantityMap,
  });

  res.json(result);
});

// Re-score & validate a customized basket after replacing items, removing items, or changing qty
router.post('/validate-basket', optionalAuth, (req, res) => {
  const { items = [], requirements = {} } = req.body || {};
  const db = getDb();
  const allProducts = db.products.map(enrichProduct);
  const map = new Map(allProducts.map((p) => [p.id, p]));

  const validatedItems = [];
  const selectedProds = [];

  const budgetMode = requirements.budgetMode || (requirements.maxBudget ? 'strict' : requirements.targetBudget ? 'soft_target' : 'none');
  const strictMax = budgetMode === 'strict' && Number(requirements.maxBudget) > 0 ? Number(requirements.maxBudget) : null;
  const softTarget = budgetMode === 'soft_target' && Number(requirements.targetBudget) > 0 ? Number(requirements.targetBudget) : null;

  const hasWord = (hay, phrase) =>
    new RegExp(`\\b${String(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(hay);
  const slotMap = new Map([
    ...(requirements.plannedSlots || []).map((s) => [s.key, s]),
    ...(requirements.optionalSlots || []).map((s) => [s.key, s]),
  ]);

  for (const it of items) {
    const p = map.get(it.productId);
    if (!p || !p.active) continue;
    const qty = Math.max(1, Math.min(Math.max(1, p.stock), Math.floor(Number(it.quantity) || 1)));
    const fit = scoreProductFit(p, requirements, strictMax || softTarget || null);
    selectedProds.push(p);

    const slot = it.slotKey ? slotMap.get(it.slotKey) : null;
    const alternatives = allProducts
      .filter((c) => {
        if (!c.active || c.stock <= 0 || c.category !== p.category || c.id === p.id) return false;
        if (slot) {
          const metaHay = `${c.name} ${c.subcategory || ''} ${(c.tags || []).join(' ')}`.toLowerCase();
          if (slot.domain === 'cricket') {
            if (!hasWord(metaHay, 'cricket') && !hasWord(metaHay, 'willow') && !hasWord(metaHay, 'stump') && !hasWord(metaHay, 'stumps') && !hasWord(metaHay, 'wicket')) {
              return false;
            }
          }
          if (Array.isArray(slot.mustMatch) && slot.mustMatch.length > 0) {
            if (!slot.mustMatch.some((m) => hasWord(metaHay, m))) return false;
          }
        }
        return true;
      })
      .map((c) => ({
        productId: c.id,
        name: c.name,
        brand: c.brand,
        price: c.price,
        image: c.images?.[0],
        source: c.source || null,
        rating: c.rating,
        stock: c.stock,
        fitScore: scoreProductFit(c, requirements, strictMax || softTarget || null).score,
        suitable: scoreProductFit(c, requirements, strictMax || softTarget || null).suitable,
        highlights: c.highlights?.slice(0, 3) || [],
        priceDelta: c.price - p.price,
      }))
      .sort((a, b) => b.fitScore - a.fitScore)
      .slice(0, 6);

    validatedItems.push({
      ...it,
      slotKey: it.slotKey || null,
      slotLabel: it.slotLabel || slot?.label || null,
      role: it.role || slot?.role || 'requested',
      originLabel:
        it.originLabel ||
        (it.role === 'optional' ? 'Optional' : it.role === 'recommended' ? 'Recommended by CartPilot' : 'Requested by you'),
      whySuggested: it.whySuggested || slot?.whySuggested || '',
      productId: p.id,
      category: p.category,
      name: p.name,
      brand: p.brand,
      image: p.images?.[0],
      source: p.source || null,
      price: p.price,
      mrp: p.mrp,
      stock: p.stock,
      quantity: qty,
      lineTotal: p.price * qty,
      rating: p.rating,
      reviewCount: p.reviewCount,
      specs: p.specs,
      highlights: p.highlights || [],
      fit,
      alternatives,
    });
  }

  const total = validatedItems.reduce((s, x) => s + x.lineTotal, 0);
  const mrpTotal = validatedItems.reduce((s, x) => s + (x.mrp || x.price) * x.quantity, 0);
  const compatibility = checkBasketCompatibility(selectedProds, allProducts);

  const plannedSlots = Array.isArray(requirements.plannedSlots) ? requirements.plannedSlots : [];
  let slotChecklist = [];
  let missingLabels = [];
  if (plannedSlots.length > 0) {
    const bySlotKey = new Map(validatedItems.filter((i) => i.slotKey).map((i) => [i.slotKey, i]));
    slotChecklist = plannedSlots.map((s) => {
      const hit = bySlotKey.get(s.key);
      return {
        slotKey: s.key,
        label: s.label,
        role: s.role,
        originLabel: s.originLabel,
        status: hit ? 'fulfilled' : 'missing',
        productName: hit ? hit.name : null,
      };
    });
    missingLabels = slotChecklist.filter((s) => s.status === 'missing').map((s) => s.label);
  } else {
    const presentCats = new Set(validatedItems.map((i) => i.category));
    missingLabels = (requirements.mandatoryCategories || []).filter((c) => !presentCats.has(c));
  }

  const basketFit = scoreBasketFit({
    items: validatedItems,
    total,
    maxBudget: strictMax,
    targetBudget: softTarget,
    budgetMode,
    req: requirements,
    compatibility,
    missingCategories: missingLabels,
  });

  res.json({
    items: validatedItems,
    slotChecklist,
    budgetMode,
    total,
    mrpTotal,
    savings: Math.max(0, mrpTotal - total),
    maxBudget: strictMax,
    targetBudget: softTarget,
    withinBudget: strictMax ? total <= strictMax : true,
    remainingBudget: strictMax ? strictMax - total : null,
    targetDelta: softTarget ? total - softTarget : null,
    compatibility,
    basketFit,
    missingRequirements: missingLabels.map((lbl) =>
      plannedSlots.length > 0 ? `Missing item: ${lbl}` : `Missing mandatory category: ${lbl}`
    ),
  });
});

// List saved missions for current user
router.get('/saved', requireAuth, (req, res) => {
  const db = getDb();
  const list = db.missions
    .filter((m) => m.userId === req.user.id)
    .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
  res.json({ missions: list });
});

// Save a new mission with immutable original basket snapshot
router.post('/saved', requireAuth, (req, res) => {
  const { name, goalText, requirements, basket } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Please provide a name for this shopping mission.' });
  }
  if (!basket || !Array.isArray(basket.items) || basket.items.length === 0) {
    return res.status(400).json({ error: 'Cannot save an empty basket.' });
  }

  const db = getDb();
  // Deep-clone snapshot so future catalogue updates NEVER mutate the original snapshot
  const snapshot = JSON.parse(JSON.stringify(basket));
  const mission = {
    id: makeId('mis'),
    userId: req.user.id,
    name: String(name).trim().slice(0, 100),
    goalText: String(goalText || requirements?.originalGoal || '').trim(),
    requirements: JSON.parse(JSON.stringify(requirements || {})),
    savedBasket: snapshot,
    snapshotCreatedAt: nowIso(),
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  db.missions.unshift(mission);
  saveDb();
  res.status(201).json({ mission, message: 'Mission saved with immutable basket snapshot!' });
});

// Reopen a saved mission + run LIVE price, stock, and compatibility revalidation
router.get('/saved/:id', requireAuth, (req, res) => {
  const db = getDb();
  const mission = db.missions.find((m) => m.id === req.params.id && m.userId === req.user.id);
  if (!mission) return res.status(404).json({ error: 'Saved mission not found.' });

  const currentProducts = db.products.map(enrichProduct);
  const revalidation = revalidateMissionSnapshot(mission, currentProducts, db.priceHistory);

  res.json({
    mission,
    revalidation,
  });
});

// Edit mission name/goal/budget (keeps original snapshot intact!)
router.put('/saved/:id', requireAuth, (req, res) => {
  const db = getDb();
  const mission = db.missions.find((m) => m.id === req.params.id && m.userId === req.user.id);
  if (!mission) return res.status(404).json({ error: 'Saved mission not found.' });

  const { name, goalText, maxBudget, budgetMode } = req.body || {};
  if (typeof name === 'string' && name.trim()) mission.name = name.trim().slice(0, 100);
  if (typeof goalText === 'string') mission.goalText = goalText.trim();
  if (maxBudget === null || budgetMode === 'none' || budgetMode === 'unlimited') {
    mission.requirements = {
      ...mission.requirements,
      budgetMode: budgetMode === 'unlimited' ? 'unlimited' : 'none',
      maxBudget: null,
      targetBudget: null,
    };
  } else if (budgetMode === 'soft_target' && Number(maxBudget) >= 100) {
    mission.requirements = {
      ...mission.requirements,
      budgetMode: 'soft_target',
      targetBudget: Math.round(Number(maxBudget)),
      maxBudget: null,
    };
  } else if (maxBudget !== undefined && Number(maxBudget) >= 100) {
    mission.requirements = {
      ...mission.requirements,
      budgetMode: 'strict',
      maxBudget: Math.round(Number(maxBudget)),
      targetBudget: null,
    };
  }
  mission.updatedAt = nowIso();
  saveDb();
  res.json({ mission, message: 'Mission updated (original snapshot preserved).' });
});

// Delete saved mission
router.delete('/saved/:id', requireAuth, (req, res) => {
  const db = getDb();
  const idx = db.missions.findIndex((m) => m.id === req.params.id && m.userId === req.user.id);
  if (idx === -1) return res.status(404).json({ error: 'Saved mission not found.' });
  db.missions.splice(idx, 1);
  saveDb();
  res.json({ deleted: true, message: 'Mission deleted.' });
});

export default router;
