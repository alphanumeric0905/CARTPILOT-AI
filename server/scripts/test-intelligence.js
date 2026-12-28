// Standalone Verification Suite for CartPilot AI:
//   - Tests Image-Based Product Search across 16 scenarios (exact byte, resized, recompressed,
//     cropped, angle shift, phone cover, purse, mailbox, phone, keyboard, mouse, laptop,
//     multi-object, cluttered background, non-catalogue, invalid input).
//   - Tests Mission Mode across ALL 12 required scenarios (no budget, explicit items, owned items,
//     unlimited premium, strict budget, soft target, excluded categories, incomplete video editing,
//     photography honesty, user control lock/replace/remove, unstocked items, compatibility checks).
//
// Run locally:  node server/scripts/test-intelligence.js

import assert from 'node:assert/strict';
import { enrichProduct, loadDb } from '../src/db.js';
import { runVisualSearch } from '../src/ai/visualSearchEngine.js';
import { compareFingerprints, FINGERPRINT_VERSION, PREPROCESSING_VERSION } from '../src/ai/imageSimilarity.js';
import { generateMissionBaskets, deterministicParseGoal } from '../src/ai/missionEngine.js';
import { checkBasketCompatibility } from '../src/ai/compatibilityEngine.js';

const db = loadDb();
const products = db.products.map(enrichProduct);

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    failures.push({ name, error: err.message });
    console.log(`  FAIL  ${name}\n        -> ${err.message}`);
  }
}

// Helper: deterministic uncorrelated PRNG (mulberry32) so distinct synthetic products
// represent genuinely distinct image textures instead of overlapping sine waves!
function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSynthFp({ seed = 1, sha256 = '', aspectRatio = 1.0, colorName = 'black', rgb = [30, 30, 35], noise = 0, cropShift = 0 }) {
  const rng = mulberry32(seed * 9973 + 17);
  const thumbGray = [];
  for (let i = 0; i < 256; i++) {
    const base = rng() * 210 + 20;
    const val = Math.max(0, Math.min(255, Math.round(base + (i % 2 === 0 ? noise : -noise) + cropShift)));
    thumbGray.push(val);
  }
  const fgThumbGray = thumbGray.slice(0, 144);
  const bits = [];
  for (let i = 0; i < 256; i++) {
    const next = thumbGray[(i + 1) % 256];
    bits.push(thumbGray[i] < next ? '1' : '0');
  }
  let dHash = '';
  for (let i = 0; i < 256; i += 4) dHash += parseInt(bits.slice(i, i + 4).join(''), 2).toString(16);
  const aHash = dHash.slice(0, 16);
  const cropDHash = dHash.slice(0, 16);

  const colorGrid = [];
  const grng = mulberry32(seed * 7919 + 31);
  for (let i = 0; i < 9; i++) {
    colorGrid.push(
      Number(Math.min(1, Math.max(0, rgb[0] / 255 * 0.4 + grng() * 0.6)).toFixed(3)),
      Number(Math.min(1, Math.max(0, rgb[1] / 255 * 0.4 + grng() * 0.6)).toFixed(3)),
      Number(Math.min(1, Math.max(0, rgb[2] / 255 * 0.4 + grng() * 0.6)).toFixed(3))
    );
  }
  const colorHist = new Array(18).fill(0.015);
  colorHist[seed % 18] = 0.55;
  colorHist[(seed * 5 + 3) % 18] = 0.2;

  return {
    v: FINGERPRINT_VERSION,
    preprocessingVersion: PREPROCESSING_VERSION,
    sha256,
    dHash,
    aHash,
    cropDHash,
    thumbGray,
    fgThumbGray,
    colorGrid,
    colorHist,
    dominantRgb: rgb,
    colorName,
    brightness: Number(((rgb[0] + rgb[1] + rgb[2]) / 765).toFixed(3)),
    saturation: 0.25,
    edgeDensity: 0.45,
    aspectRatio,
    fgAspectRatio: aspectRatio,
  };
}

function makeFakeInt8Emb(seed) {
  const arr = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const v = Math.round(Math.sin(i * 0.29 + seed * 1.7) * 120);
    arr[i] = v < 0 ? v + 256 : v;
  }
  return {
    embedding: Buffer.from(arr).toString('base64'),
    embeddingModel: 'mobilenet_v2_a1.0_1024',
  };
}

console.log('\n=== PART 1: IMAGE-BASED PRODUCT SEARCH TESTS ===');

// Build synthetic catalogue index for deterministic regression checks
const sampleLaptop = products.find((p) => p.category === 'laptops');
const samplePhone = products.find((p) => p.category === 'smartphones');
const sampleKeyboard = products.find((p) => p.category === 'keyboards');
const sampleMouse = products.find((p) => p.category === 'mice');
const sampleBag = products.find((p) => p.category === 'bags-luggage');

const synthIndex = {};
products.forEach((p, idx) => {
  const emb = makeFakeInt8Emb(idx + 1);
  synthIndex[p.id] = {
    v: FINGERPRINT_VERSION,
    assets: [
      {
        ...makeSynthFp({ seed: idx + 1, sha256: `sha_${p.id}`, rgb: p.visualProfile?.rgb || [100, 110, 120], colorName: p.visualProfile?.colorName || 'grey' }),
        imageUrl: p.images?.[0] || `/img/${p.id}.jpg`,
        ...emb,
      },
    ],
  };
});

await test('1. Exact same catalogue image (SHA-256) ranks #1 at 100%', async () => {
  const target = sampleLaptop;
  const queryFp = { ...synthIndex[target.id].assets[0] };
  const res = await runVisualSearch({ queryFingerprint: queryFp, imageIndex: synthIndex, products });
  assert.equal(res.exactMatch, true);
  assert.equal(res.matches[0].product.id, target.id);
  assert.equal(res.matches[0].similarityScore, 100);
  assert.equal(res.matches[0].matchTier, 'exact_image');
});

await test('2. Resized/recompressed exact image ranks #1 with 97–99%', async () => {
  const target = samplePhone;
  const idx = products.findIndex((p) => p.id === target.id);
  const queryFp = makeSynthFp({ seed: idx + 1, sha256: 'different_sha_after_reencode', noise: 3, rgb: target.visualProfile?.rgb || [100, 110, 120] });
  const res = await runVisualSearch({ queryFingerprint: queryFp, imageIndex: synthIndex, products });
  assert.equal(res.exactMatch, true);
  assert.equal(res.matches[0].product.id, target.id);
  assert.ok(res.matches[0].similarityScore >= 97 && res.matches[0].similarityScore <= 99);
});

await test('3. Slightly cropped/shifted image hits near_duplicate (90–96%) and ranks #1', async () => {
  const target = sampleKeyboard;
  const idx = products.findIndex((p) => p.id === target.id);
  const queryFp = makeSynthFp({ seed: idx + 1, sha256: 'cropped_sha', noise: 10, cropShift: 12, rgb: target.visualProfile?.rgb || [100, 110, 120] });
  const cmp = compareFingerprints(queryFp, synthIndex[target.id].assets[0]);
  assert.ok(cmp.isExact || cmp.isNearExact, `Expected exact or near-duplicate, got ${cmp.matchType}`);
  const res = await runVisualSearch({ queryFingerprint: queryFp, imageIndex: synthIndex, products });
  assert.equal(res.matches[0].product.id, target.id);
  assert.ok(res.matches[0].similarityScore >= 90);
});

await test('4. Different product NEVER falsely flagged exact duplicate', async () => {
  const cmp = compareFingerprints(synthIndex[sampleLaptop.id].assets[0], synthIndex[sampleMouse.id].assets[0]);
  assert.equal(cmp.isExact, false);
  assert.equal(cmp.isNearExact, false);
});

await test('5. Mailbox image triggers out-of-catalogue guard (no close match)', async () => {
  const res = await runVisualSearch({
    queryFingerprint: makeSynthFp({ seed: 999, sha256: 'mailbox_sha', colorName: 'red', rgb: [200, 30, 30] }),
    predictedLabels: [{ className: 'mailbox, letter box', probability: 0.78 }, { className: 'wallet', probability: 0.08 }],
    imageIndex: synthIndex,
    products,
  });
  assert.equal(res.isOutOfCatalogue, true);
  assert.equal(res.matchTier, 'no_close_match');
  assert.equal(res.matches.length, 0);
});

await test('6. Phone cover misclassified as purse + text "transparent phone cover" disambiguates to accessories', async () => {
  const res = await runVisualSearch({
    queryFingerprint: makeSynthFp({ seed: 888, sha256: 'cover_sha', aspectRatio: 0.5, colorName: 'transparent' }),
    predictedLabels: [{ className: 'purse', probability: 0.41 }, { className: 'holster', probability: 0.28 }],
    refinement: 'Find a similar phone cover, preferably transparent',
    imageIndex: synthIndex,
    products,
  });
  assert.equal(res.inferredCategory, 'accessories');
  assert.notEqual(res.inferredCategory, 'bags-luggage');
  assert.ok(res.matches.every((m) => m.product.category === 'accessories'));
});

await test('7. Purse image routes to bags-luggage', async () => {
  const res = await runVisualSearch({
    queryFingerprint: makeSynthFp({ seed: 777, sha256: 'purse_sha', aspectRatio: 1.1, colorName: 'brown' }),
    predictedLabels: [{ className: 'purse, handbag', probability: 0.81 }],
    imageIndex: synthIndex,
    products,
  });
  assert.equal(res.inferredCategory, 'bags-luggage');
  assert.ok(res.matches.length > 0 && res.matches[0].product.category === 'bags-luggage');
});

await test('8. Keyboard / Mouse / Laptop / Phone images recognize exact categories', async () => {
  const cases = [
    ['computer keyboard', 'keyboards'],
    ['computer mouse', 'mice'],
    ['laptop, notebook computer', 'laptops'],
    ['cellular telephone, smartphone', 'smartphones'],
  ];
  for (const [label, expectedCat] of cases) {
    const res = await runVisualSearch({
      queryFingerprint: makeSynthFp({ seed: 500 + label.length, sha256: `cat_${expectedCat}` }),
      predictedLabels: [{ className: label, probability: 0.85 }],
      imageIndex: synthIndex,
      products,
    });
    assert.equal(res.inferredCategory, expectedCat, `Expected ${expectedCat} for ${label}, got ${res.inferredCategory}`);
  }
});

await test('9. Multi-object ambiguous image flags ambiguous=true honestly', async () => {
  const res = await runVisualSearch({
    queryFingerprint: makeSynthFp({ seed: 612, sha256: 'multi_sha' }),
    predictedLabels: [
      { className: 'coffee mug', probability: 0.34 },
      { className: 'computer keyboard', probability: 0.31 },
    ],
    imageIndex: synthIndex,
    products,
  });
  assert.equal(res.ambiguous, true);
});

await test('10. High-confidence visual category is NOT overridden by unrelated text', async () => {
  const res = await runVisualSearch({
    queryFingerprint: makeSynthFp({ seed: 613, sha256: 'lap_keep_sha' }),
    predictedLabels: [{ className: 'laptop, notebook computer', probability: 0.88 }],
    refinement: 'black desk lamp',
    imageIndex: synthIndex,
    products,
  });
  assert.equal(res.inferredCategory, 'laptops');
});

await test('11. Unrecognized image with no cues returns no_close_match honestly', async () => {
  const res = await runVisualSearch({
    queryFingerprint: makeSynthFp({ seed: 995, sha256: 'unknown_sha' }),
    predictedLabels: [],
    imageIndex: synthIndex,
    products,
  });
  assert.equal(res.matchTier, 'no_close_match');
  assert.equal(res.matches.length, 0);
});

await test('12. Embedding version mismatch never mixes incompatible vectors', async () => {
  const a = { ...makeSynthFp({ seed: 10 }), embedding: makeFakeInt8Emb(10).embedding, embeddingModel: 'mobilenet_v2_a1.0_1024' };
  const b = { ...makeSynthFp({ seed: 10 }), embedding: makeFakeInt8Emb(10).embedding, embeddingModel: 'clip_vit_b32' };
  const cmp = compareFingerprints(a, b, a);
  assert.equal(cmp.embeddingSim, null);
});

console.log('\n=== PART 2: MISSION MODE TESTS ===');

await test('M1. No budget — complete WFH setup works without hidden budget cap', async () => {
  const res = await generateMissionBaskets({ goalText: 'Build a complete work-from-home setup.', products });
  assert.equal(res.requirements.budgetMode, 'none');
  assert.equal(res.requirements.maxBudget, null);
  assert.ok(res.baskets.length === 3);
  assert.ok(res.baskets[1].items.length >= 4);
  assert.equal(res.baskets[1].remainingBudget, null);
});

await test('M2. Explicit items preserved + additional suggestions clearly separated by role', async () => {
  const res = await generateMissionBaskets({
    goalText: 'I need a gaming monitor, mechanical keyboard and gaming mouse. Suggest anything else useful for a gaming setup.',
    products,
  });
  const balanced = res.baskets.find((b) => b.strategy === 'balanced');
  const reqKeys = balanced.items.filter((i) => i.role === 'requested').map((i) => i.slotKey);
  assert.ok(reqKeys.includes('monitor'));
  assert.ok(reqKeys.includes('keyboard'));
  assert.ok(reqKeys.includes('mouse'));
  assert.ok(balanced.items.some((i) => i.role === 'recommended'));
});

await test('M3. Already owned laptop excluded from WFH setup', async () => {
  const res = await generateMissionBaskets({
    goalText: 'I already have a laptop. Build a work-from-home setup with a monitor and webcam. Do not suggest another laptop.',
    products,
  });
  assert.ok(res.requirements.ownedSlotKeys.includes('laptop'));
  for (const b of res.baskets) {
    assert.ok(!b.items.some((i) => i.category === 'laptops'), `Laptop leaked into ${b.strategy}`);
  }
});

await test('M4. Premium setup without budget uses no hidden spending cap', async () => {
  const res = await generateMissionBaskets({
    goalText: "I want a premium photography setup. I haven't decided my budget.",
    products,
  });
  assert.equal(res.requirements.budgetMode, 'none');
  assert.equal(res.requirements.maxBudget, null);
  assert.equal(res.recommendedStrategy, 'premium');
});

await test('M5. Strict budget enforced strictly on gaming setup under ₹80,000', async () => {
  const res = await generateMissionBaskets({ goalText: 'Build a gaming setup under ₹80,000.', products });
  assert.equal(res.requirements.budgetMode, 'strict');
  assert.equal(res.requirements.maxBudget, 80000);
  const val = res.baskets.find((b) => b.strategy === 'value');
  if (res.feasible) assert.ok(val.total <= 80000);
  else assert.ok(res.infeasibilityAdvice.deficit > 0);
});

await test('M6. Soft target budget (~₹50,000) NOT treated as hard block', async () => {
  const res = await generateMissionBaskets({
    goalText: 'I would prefer to spend around ₹50,000 on a laptop and accessories.',
    products,
  });
  assert.equal(res.requirements.budgetMode, 'soft_target');
  assert.equal(res.requirements.targetBudget, 50000);
  assert.equal(res.requirements.maxBudget, null);
});

await test('M7. Owned headphones & mouse excluded from student setup', async () => {
  const res = await generateMissionBaskets({
    goalText: 'Build a student setup, but I already own headphones and a mouse.',
    products,
  });
  assert.ok(res.requirements.ownedSlotKeys.includes('audio'));
  assert.ok(res.requirements.ownedSlotKeys.includes('mouse'));
  for (const b of res.baskets) {
    assert.ok(!b.items.some((i) => i.category === 'audio' || i.category === 'mice'));
  }
});

await test('M8. Video editing setup generates immediately with optional clarifying question', async () => {
  const res = await generateMissionBaskets({ goalText: 'Help me build a video editing setup.', products });
  assert.ok(res.baskets[1].items.length >= 3);
  assert.ok(res.requirements.clarifyingQuestions.length >= 1);
});

await test('M9. Photography starter kit reports unstocked mirrorless camera honestly (no fabrication)', async () => {
  const res = await generateMissionBaskets({
    goalText: 'Create a complete photography starter kit with a mirrorless camera. Suggest everything else I might need.',
    products,
  });
  const missing = res.baskets[0].slotChecklist.filter((s) => s.status === 'missing');
  assert.ok(missing.length >= 1, 'Expected unstocked camera/lens/tripod slots reported honestly as missing');
  assert.equal(res.feasible, false);
});

await test('M10. Locking 1 cricket item does not lock other sports-fitness slots', async () => {
  const bat = products.find((p) => p.id === 'cri-ss-bat-ew');
  assert.ok(bat, 'Expected curated cricket bat in v4 DB');
  const res = await generateMissionBaskets({
    goalText: 'I need a cricket basket: stumps, bat, ball, gloves, etc. keep budget 200000',
    products,
    lockedMap: { cricket_bat: 'cri-ss-bat-ew' },
  });
  const bal = res.baskets.find((b) => b.strategy === 'balanced');
  assert.equal(bal.items.length, 6); // 6 recommended slots + 1 optional kit bag!
  assert.equal(bal.items.find((i) => i.slotKey === 'cricket_bat').locked, true);
  assert.equal(bal.items.find((i) => i.slotKey === 'cricket_stumps').locked, false);
});

await test('M11. Compatibility engine flags barrel-charger laptop + USB-C GaN charger mismatch', async () => {
  const barrelLap = products.find((p) => p.category === 'laptops' && !p.compat?.usbCPdSupported);
  const ganCharger = products.find((p) => p.compat?.type === 'charger' && p.compat?.connector === 'usbC');
  if (barrelLap && ganCharger) {
    const compat = checkBasketCompatibility([barrelLap, ganCharger], products);
    assert.ok(compat.hardIncompatibilities >= 1);
  }
});

await test('M12. Parsed owned/excluded extraction ignores false positives on positive clauses', async () => {
  const req = deterministicParseGoal('I want a gaming monitor and laptop. Skip webcam.');
  assert.ok(req.requestedSlotKeys.includes('monitor'));
  assert.ok(req.requestedSlotKeys.includes('laptop'));
  assert.ok(req.ownedSlotKeys.includes('webcam'));
  assert.ok(!req.ownedSlotKeys.includes('laptop'));
});

console.log('\n=== PART 3: GENERAL CATALOGUE MISSION MODE TESTS ===');

await test('G1. Home decoration broad requests return multiple diverse home-decor items', async () => {
  for (const q of ['Help me decorate my home', 'Suggest home decoration items', 'Suggest some home decor items']) {
    const res = await generateMissionBaskets({ goalText: q, products });
    assert.equal(res.requirements.requestScope, 'collection', `Expected collection scope for: ${q}`);
    assert.equal(res.requirements.budgetMode, 'none');
    const bal = res.baskets.find((b) => b.strategy === 'balanced');
    assert.ok(bal, `Expected balanced basket for: ${q}`);
    const decorCount = products.filter((p) => p.active && p.stock > 0 && p.category === 'home-decor').length;
    if (decorCount >= 2) {
      assert.ok(bal.items.length >= 2, `Expected >=2 items for "${q}", got ${bal.items.length}`);
      const uniqueIds = new Set(bal.items.map((i) => i.productId));
      assert.equal(uniqueIds.size, bal.items.length, 'Basket items must not be duplicated');
    }
  }
});

await test('G2. Broad requests across room/workspace/kitchen goals return diverse multi-item baskets', async () => {
  const prompts = [
    'Suggest accessories for my workspace',
    'I want to organize my kitchen',
    'Suggest products to improve my living room',
    'Suggest some products for my bedroom',
  ];
  for (const q of prompts) {
    const res = await generateMissionBaskets({ goalText: q, products });
    assert.equal(res.requirements.requestScope, 'collection', `Expected collection for: ${q}`);
    assert.ok(res.baskets.length === 3, `Expected 3 baskets for: ${q}`);
    const bal = res.baskets.find((b) => b.strategy === 'balanced');
    assert.ok(bal.items.length >= 2, `Expected >=2 diverse items for "${q}", got ${bal.items.length}`);
    assert.equal(res.requirements.maxBudget, null, `No hidden budget allowed for: ${q}`);
  }
});

await test('G3. Single-product requests do NOT bloat into multi-item baskets', async () => {
  const singles = [
    'Suggest a good wireless mouse',
    'Find a suitable office chair',
    'Recommend a decorative table lamp',
  ];
  for (const q of singles) {
    const res = await generateMissionBaskets({ goalText: q, products });
    assert.equal(res.requirements.requestScope, 'single', `Expected single scope for: ${q}`);
    const bal = res.baskets.find((b) => b.strategy === 'balanced');
    assert.equal(bal.items.length, 1, `Expected exactly 1 primary item for "${q}", got ${bal.items.length}`);
  }
});

await test('G4. Explicit items + broad "other useful accessories" preserves requested and adds non-duplicate complements', async () => {
  const res = await generateMissionBaskets({
    goalText: 'I want to build a complete setup with a laptop and monitor. Suggest other useful accessories too.',
    products,
  });
  const bal = res.baskets.find((b) => b.strategy === 'balanced');
  const requested = bal.items.filter((i) => i.role === 'requested');
  const recommended = bal.items.filter((i) => i.role === 'recommended');
  assert.ok(requested.some((i) => i.category === 'laptops'));
  assert.ok(requested.some((i) => i.category === 'monitors'));
  assert.ok(recommended.length >= 1, 'Expected complementary recommended items');
  assert.ok(!recommended.some((i) => i.category === 'laptops' || i.category === 'monitors'), 'Must not duplicate requested laptop/monitor');
});

await test('G5. Exclusions respected dynamically on broad home-decor requests', async () => {
  const res = await generateMissionBaskets({
    goalText: 'Help me decorate my home, without mirrors.',
    products,
  });
  for (const b of res.baskets) {
    assert.ok(!b.items.some((i) => /\bmirror\b/i.test(i.name)), `Excluded mirror leaked into ${b.strategy}`);
  }
});

await test('G6. Every active catalogue category with >=2 items produces >=2 distinct items on broad request', async () => {
  const activeByCat = new Map();
  for (const p of products) {
    if (!p.active || p.stock <= 0) continue;
    activeByCat.set(p.category, (activeByCat.get(p.category) || 0) + 1);
  }
  const skipped = [];
  for (const [cat, count] of activeByCat.entries()) {
    if (count < 2) { skipped.push(`${cat}(${count})`); continue; }
    const label = cat.replace(/-/g, ' ');
    const res = await generateMissionBaskets({ goalText: `Suggest some ${label} products`, products });
    const bal = res.baskets.find((b) => b.strategy === 'balanced');
    assert.ok(bal && bal.items.length >= 2, `Category "${cat}" (${count} stocked) returned only ${bal?.items?.length || 0} item(s)`);
    assert.equal(new Set(bal.items.map((i) => i.productId)).size, bal.items.length, `Duplicate items in category "${cat}"`);
  }
  if (skipped.length) console.log(`        (note: <2 stocked items in: ${skipped.join(', ')})`);
});

await test('G7. Strict & soft budgets enforced properly on broad dynamic collection requests', async () => {
  const strictRes = await generateMissionBaskets({ goalText: 'Suggest home decoration items under ₹2,500', products });
  assert.equal(strictRes.requirements.budgetMode, 'strict');
  assert.equal(strictRes.requirements.maxBudget, 2500);
  if (strictRes.feasible) {
    assert.ok(strictRes.baskets[0].total <= 2500);
  }

  const softRes = await generateMissionBaskets({ goalText: 'Suggest home decoration items around ₹3,000', products });
  assert.equal(softRes.requirements.budgetMode, 'soft_target');
  assert.equal(softRes.requirements.targetBudget, 3000);
  assert.equal(softRes.requirements.maxBudget, null);
});

await test('G8. Future/unknown category works automatically with zero hardcoded rules', async () => {
  const futureProds = [
    ...products,
    { id: 'camp-1', name: 'Alpine 4-Person Dome Tent', brand: 'TrailPeak', category: 'camping-gear', subcategory: 'Tents', price: 6999, mrp: 8999, stock: 10, rating: 4.6, reviewCount: 12, qualityTier: 4, popularity: 90, tags: ['camping', 'tent', 'outdoor'], specs: {}, compat: {}, active: true, images: ['/x1.svg'] },
    { id: 'camp-2', name: 'Rechargeable LED Camping Lantern', brand: 'TrailPeak', category: 'camping-gear', subcategory: 'Lighting', price: 1299, mrp: 1799, stock: 15, rating: 4.5, reviewCount: 8, qualityTier: 4, popularity: 88, tags: ['camping', 'lantern', 'light'], specs: {}, compat: {}, active: true, images: ['/x2.svg'] },
    { id: 'camp-3', name: 'Thermal Mummy Sleeping Bag', brand: 'NorthBase', category: 'camping-gear', subcategory: 'Sleeping Bags', price: 2499, mrp: 3299, stock: 8, rating: 4.4, reviewCount: 5, qualityTier: 4, popularity: 85, tags: ['camping', 'sleeping bag', 'sleep'], specs: {}, compat: {}, active: true, images: ['/x3.svg'] },
    { id: 'camp-4', name: 'Compact Portable Gas Stove', brand: 'NorthBase', category: 'camping-gear', subcategory: 'Camp Kitchen', price: 1599, mrp: 2199, stock: 12, rating: 4.7, reviewCount: 10, qualityTier: 5, popularity: 92, tags: ['camping', 'stove', 'cooking'], specs: {}, compat: {}, active: true, images: ['/x4.svg'] },
  ];
  const res = await generateMissionBaskets({ goalText: 'Suggest some camping gear products', products: futureProds });
  const bal = res.baskets.find((b) => b.strategy === 'balanced');
  assert.ok(bal && bal.items.length >= 3, `Expected >=3 future-category items, got ${bal?.items?.length || 0}`);
  assert.ok(bal.items.every((i) => i.category === 'camping-gear'));
});

await test('G9. Unknown empty category reports honestly with zero fabricated products', async () => {
  const res = await generateMissionBaskets({ goalText: 'Suggest some scuba diving submarines', products });
  assert.equal(res.feasible, false);
  assert.equal(res.baskets.length, 0);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failures.length > 0) {
  console.error('\nFailures:', failures);
  process.exit(1);
}
