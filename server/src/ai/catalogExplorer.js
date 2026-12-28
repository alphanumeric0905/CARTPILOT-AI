// General-Purpose Dynamic Catalogue Explorer for CartPilot AI Mission Mode
// Works universally across EVERY existing and future catalogue category and subcategory
// without relying on hardcoded per-request recommendation lists.

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'your', 'about', 'have',
  'some', 'more', 'most', 'need', 'want', 'give', 'show', 'help', 'make', 'build', 'create',
  'suggest', 'recommend', 'find', 'good', 'best', 'nice', 'great', 'please', 'also', 'too',
  'like', 'other', 'else', 'useful', 'really', 'just', 'only', 'very', 'items', 'item',
  'products', 'product', 'things', 'stuff', 'list', 'under', 'below', 'above', 'around',
  'within', 'budget', 'price', 'cost', 'keep', 'max', 'min', 'without', 'skip', 'exclude',
  'excluding', 'already', 'own', 'got', 'set', 'setup', 'pack', 'kit', 'bundle', 'combo',
  'collection', 'complete', 'full', 'entire', 'everything', 'suitable', 'perfect', 'my', 'me',
  'to', 'of', 'in', 'on', 'at', 'by', 'or', 'an', 'a', 'is', 'are', 'be', 'do', 'not', 'no',
  'can', 'you', 'will', 'would', 'should', 'could', 'what', 'which', 'how', 'prepare', 'improve',
  'organize', 'decorate', 'furnish', 'upgrade', 'shopping', 'basket', 'cart', 'buy', 'purchase',
  'accessories', 'essentials', 'options', 'ideas', 'few', 'several', 'multiple', 'various',
  'different', 'related', 'relevant', 'available', 'new', 'modern', 'quality', 'daily', 'routine',
]);

// General domain-concept -> catalogue category affinity map (guides discovery when the user
// describes a room, activity, or broad phrase instead of naming raw category slugs).
// Dynamically matches ANY real category present in `products` as well!
const CONCEPT_TO_CATEGORIES = [
  { re: /\b(decorate|decoration|decor|interior|aesthetic|accent|wall[-\s]+art|home[-\s]+decor)\b/i, cats: ['home-decor', 'home-furniture'] },
  { re: /\b(living[-\s]+room|lounge|drawing[-\s]+room)\b/i, cats: ['home-furniture', 'home-decor'] },
  { re: /\b(bedroom|bed[-\s]+room|sleep|cozy[-\s]+room)\b/i, cats: ['home-furniture', 'home-decor'] },
  { re: /\b(my[-\s]+home|home[-\s]+upgrade|home[-\s]+essentials|house|apartment|flat|room)\b/i, cats: ['home-decor', 'home-furniture', 'kitchen'] },
  { re: /\b(workspace|workstation|desk|computer|pc[-\s]+accessories|laptop[-\s]+accessories|office[-\s]+accessories|setup)\b/i, cats: ['monitors', 'keyboards', 'mice', 'docks', 'accessories', 'chairs', 'webcams', 'audio'] },
  { re: /\b(kitchen|cooking|culinary|dining|cookware|pantry|utensil|organize[-\s]+my[-\s]+kitchen)\b/i, cats: ['kitchen', 'groceries'] },
  { re: /\b(grocery|groceries|food|breakfast|snack|snacks|ration|kirana|eat|edible)\b/i, cats: ['groceries'] },
  { re: /\b(men'?s?|menswear|gentleman|guy|boy|him)\b/i, cats: ['mens-fashion', 'footwear', 'watches', 'accessories'] },
  { re: /\b(women'?s?|womenswear|ladies|girl|her)\b/i, cats: ['womens-fashion', 'ethnic-wear', 'jewellery', 'bags-luggage', 'footwear', 'beauty'] },
  { re: /\b(casual[-\s]+wear|clothing|clothes|apparel|fashion|wardrobe|outfit|garments?)\b/i, cats: ['mens-fashion', 'womens-fashion', 'ethnic-wear', 'footwear'] },
  { re: /\b(ethnic|traditional|festive|wedding|kurta|kurti|saree|lehenga)\b/i, cats: ['ethnic-wear', 'jewellery', 'footwear'] },
  { re: /\b(shoe|shoes|sneaker|sneakers|footwear|sandals?|boots?|loafers?)\b/i, cats: ['footwear'] },
  { re: /\b(bag|bags|backpack|handbag|purse|luggage|suitcase|travel[-\s]+bag|tote)\b/i, cats: ['bags-luggage'] },
  { re: /\b(watch|watches|smartwatch|timepiece)\b/i, cats: ['watches'] },
  { re: /\b(jewel+ery|necklace|earring|bracelet|ring|bangle|pendant)\b/i, cats: ['jewellery'] },
  { re: /\b(sunglass|sunglasses|eyewear|shades)\b/i, cats: ['sunglasses'] },
  { re: /\b(beauty|skincare|skin[-\s]+care|makeup|cosmetic|cosmetics|grooming|self[-\s]+care)\b/i, cats: ['beauty', 'fragrances'] },
  { re: /\b(perfume|perfumes|fragrance|fragrances|scent|cologne|deodorant)\b/i, cats: ['fragrances'] },
  { re: /\b(audio|sound|music|headphones?|earbuds?|earphones?|speakers?)\b/i, cats: ['audio'] },
  { re: /\b(phone|phones|smartphone|smartphones|mobile|mobiles)\b/i, cats: ['smartphones', 'accessories'] },
  { re: /\b(tablet|tablets|ipad)\b/i, cats: ['tablets', 'accessories'] },
  { re: /\b(sport|sports|fitness|gym|workout|exercise|training|yoga)\b/i, cats: ['sports-fitness'] },
  { re: /\b(auto|automotive|car|bike|motorcycle|vehicle|riding)\b/i, cats: ['automotive'] },
  { re: /\b(tech|electronic|electronics|gadgets?|accessories)\b/i, cats: ['accessories', 'audio', 'keyboards', 'mice', 'docks', 'watches'] },
];

// Complementary category graph so open-ended goals also know related departments
// (without forcing unrelated items!)
const RELATED_CATEGORIES = {
  'home-decor': ['home-furniture'],
  'home-furniture': ['home-decor'],
  laptops: ['mice', 'docks', 'bags-luggage', 'accessories', 'monitors', 'keyboards'],
  monitors: ['keyboards', 'mice', 'docks', 'webcams', 'chairs'],
  keyboards: ['mice', 'accessories', 'monitors'],
  mice: ['keyboards', 'accessories'],
  webcams: ['audio', 'monitors'],
  smartphones: ['accessories', 'audio', 'watches'],
  tablets: ['accessories', 'audio'],
  'mens-fashion': ['footwear', 'watches', 'sunglasses', 'bags-luggage'],
  'womens-fashion': ['footwear', 'bags-luggage', 'jewellery', 'sunglasses'],
  'ethnic-wear': ['jewellery', 'footwear'],
  beauty: ['fragrances'],
  fragrances: ['beauty'],
  kitchen: ['groceries'],
  'sports-fitness': ['kitchen'],
};

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function singularize(word) {
  const w = String(word || '').toLowerCase();
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('es') && w.length > 4 && /(sh|ch|x|z|s)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && w.length > 3 && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(hay, phrase) {
  return new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i').test(hay);
}

// Build a live taxonomy index directly from whatever products exist in the DB right now.
// Automatically works for future categories & subcategories added later!
export function buildCatalogTaxonomy(products = []) {
  const byCategory = new Map();

  for (const p of products) {
    if (!p || !p.active || (p.stock || 0) <= 0) continue;
    const cat = String(p.category || '').trim().toLowerCase();
    if (!cat) continue;
    if (!byCategory.has(cat)) {
      byCategory.set(cat, {
        category: cat,
        label: cat.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
        products: [],
        subcategories: new Map(),
        tokens: new Set(),
      });
    }
    const bucket = byCategory.get(cat);
    bucket.products.push(p);

    const subRaw = String(p.subcategory || cat).trim();
    const subKey = subRaw.toLowerCase();
    if (!bucket.subcategories.has(subKey)) {
      bucket.subcategories.set(subKey, { key: subKey, label: subRaw, products: [] });
    }
    bucket.subcategories.get(subKey).products.push(p);

    for (const tok of [
      ...tokenize(cat.replace(/-/g, ' ')),
      ...tokenize(subRaw),
      ...tokenize((p.tags || []).join(' ')),
    ]) {
      bucket.tokens.add(tok);
      bucket.tokens.add(singularize(tok));
    }
  }

  return byCategory;
}

// Detect whether the customer wants ONE specific product vs a MULTI-PRODUCT collection/basket
export function classifyRequestScope(goalText = '', requestedSlots = []) {
  const lower = String(goalText || '').toLowerCase().trim();

  // Strong collection / plural / broad-intent signals
  const collectionVerbRe = /\b(decorate|decoration|organize|furnish|improve|upgrade|prepare|build|create|complete|full|entire|bundle|kit|basket|collection|setup|set\s+up|list|pack|combo|routine|wardrobe|essentials|everything|shopping\s+list|look|makeover|starter)\b/;
  const pluralRequestRe = /\b(some|few|several|multiple|various|different|many|other|more|additional)\s+[a-z][a-z\s-]{2,}|\b(items|products|things|accessories|essentials|gadgets|utensils|supplies|decorations|appliances|ornaments|clothes|wear|furniture|groceries|snacks|watches|shoes|sneakers|bags|gifts|perfumes|fragrances|lamps|cushions|chairs|shirts|dresses|products\s+for|ideas\s+for|options\s+for)\b/;
  const roomOrRoutineRe = /\b(my\s+home|my\s+room|living\s+room|bedroom|kitchen|workspace|desk|office|college|hostel|daily\s+routine|home\s+decor|home\s+decoration|casual\s+wear|ethnic\s+wear|festive\s+wear)\b/;
  const suggestExtraRe = /\b(suggest\s+(?:anything|other|more|some|useful|extra|additional)|what\s+else|along\s+with|and\s+more|etc)\b/;

  // Strong single-product request signals (only when NOT overridden by plural/collection cues)
  const singleProductRe = /^(?:suggest|recommend|find|show|give|get|i\s+(?:want|need)|looking\s+for)\s+(?:me\s+)?(?:a|an|one|the\s+best)\s+(?:good\s+|best\s+|suitable\s+|great\s+|cheap\s+|budget\s+|premium\s+|affordable\s+|nice\s+|compact\s+|wireless\s+|ergonomic\s+|decorative\s+|smart\s+|portable\s+|lightweight\s+)?[a-z0-9-]+(?:\s+[a-z0-9-]+){0,3}[.!?]?$/;

  const hasPluralOrCollection =
    collectionVerbRe.test(lower) ||
    pluralRequestRe.test(lower) ||
    roomOrRoutineRe.test(lower) ||
    suggestExtraRe.test(lower);

  if (requestedSlots.length >= 2) return 'collection';
  if (singleProductRe.test(lower) && !hasPluralOrCollection) return 'single';
  if (hasPluralOrCollection) return 'collection';
  if (requestedSlots.length === 1) return 'single';
  return 'collection';
}

// Match the user's goal dynamically against ALL categories in the live catalogue
// (works for both existing categories AND any future category added to DB!)
export function discoverRelevantCategories(goalText, taxonomy, { audience = null, excludedCategoryHints = new Set() } = {}) {
  const lower = String(goalText || '').toLowerCase();
  const queryTokens = tokenize(lower);
  const querySingulars = new Set(queryTokens.map(singularize));
  const scores = new Map();

  const bump = (cat, pts) => {
    if (!taxonomy.has(cat)) return;
    if (excludedCategoryHints.has(cat)) return;
    // Respect explicit audience filter so "men's casual wear" never pulls womens-fashion!
    if (audience === 'men' && cat === 'womens-fashion') return;
    if (audience === 'women' && cat === 'mens-fashion') return;
    scores.set(cat, (scores.get(cat) || 0) + pts);
  };

  // 1. Direct slug & readable label match (works automatically for ANY future category!)
  for (const [cat, bucket] of taxonomy.entries()) {
    const slugWords = cat.replace(/-/g, ' ');
    if (hasWord(lower, slugWords) || lower.includes(slugWords)) {
      bump(cat, 10);
    }
    const slugTokens = tokenize(slugWords).map(singularize);
    const slugHits = slugTokens.filter((t) => querySingulars.has(t)).length;
    if (slugHits > 0 && slugTokens.length > 0) {
      bump(cat, 5 * (slugHits / slugTokens.length));
    }

    // Subcategory label match
    for (const sub of bucket.subcategories.values()) {
      const subClean = sub.label.toLowerCase();
      if (subClean.length >= 4 && (hasWord(lower, subClean) || lower.includes(subClean))) {
        bump(cat, 8);
      }
    }

    // Live token overlap with actual catalogue products (future-proof!)
    let tokHits = 0;
    for (const qt of querySingulars) {
      if (qt.length >= 4 && bucket.tokens.has(qt)) tokHits += 1;
    }
    if (tokHits >= 2) bump(cat, Math.min(6, tokHits * 1.4));
    else if (tokHits === 1 && scores.size === 0) bump(cat, 1.5);
  }

  // 2. General domain-concept affinity boost (handles "decorate my home", "organize kitchen", etc.)
  for (const entry of CONCEPT_TO_CATEGORIES) {
    if (entry.re.test(lower)) {
      entry.cats.forEach((cat, idx) => {
        bump(cat, idx === 0 ? 9 : idx === 1 ? 5.5 : 3.5);
      });
    }
  }

  return [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .filter(([, score]) => score >= 2.5)
    .map(([category, score]) => ({ category, score }));
}

// Compute a clean, readable product-type cluster label so products sharing a single broad
// subcategory (like "Home Decoration") still cluster into distinct types (Vase, Lamp, Plant, Swing, Frame)!
function extractProductTypeSignature(product) {
  const name = String(product.name || '').trim();
  const cleaned = name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  const brandLower = String(product.brand || '').toLowerCase();

  // Prefer the last meaningful non-color/non-size noun (English product titles typically end in the product noun!)
  const ignore = new Set([
    'set', 'pack', 'pcs', 'piece', 'pieces', 'size', 'adult', 'men', 'women', 'mens', 'womens',
    'black', 'white', 'blue', 'red', 'green', 'yellow', 'pink', 'gold', 'silver', 'grey', 'gray',
    'brown', 'beige', 'orange', 'purple', 'navy', 'cream', 'ivory', 'new', 'pro', 'plus', 'mini',
    'max', 'ultra', 'edition', 'series', 'classic', 'modern', 'wooden', 'metal', 'steel', 'cotton',
    'leather', 'plastic', 'glass', 'decorative', 'natural', 'fresh', 'pure', 'organic', 'small',
    'large', 'medium', 'inch', 'with', 'for', 'and', 'the', 'home', 'decor', 'decoration',
  ]);

  const candidates = words
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && w !== brandLower && !ignore.has(w) && !STOP_WORDS.has(w));

  if (candidates.length === 0) {
    return { key: singularize(product.subcategory || product.category), label: product.subcategory || product.category, anchorTokens: [] };
  }

  const headNoun = singularize(candidates[candidates.length - 1]);
  const qualifier = candidates.length >= 2 ? candidates[candidates.length - 2] : null;
  const label = qualifier && qualifier !== headNoun
    ? `${qualifier.charAt(0).toUpperCase() + qualifier.slice(1)} ${headNoun.charAt(0).toUpperCase() + headNoun.slice(1)}`
    : `${headNoun.charAt(0).toUpperCase() + headNoun.slice(1)}`;

  return {
    key: headNoun,
    label,
    anchorTokens: [...new Set([headNoun, qualifier].filter(Boolean))],
  };
}

function productMatchesAudience(product, audience) {
  if (!audience) return true;
  const g = String(product.specs?.gender || '').toLowerCase();
  const hay = `${product.name} ${product.subcategory || ''} ${product.category}`.toLowerCase();
  if (audience === 'men') {
    if (g === 'women' || g === 'female') return false;
    if (/\b(women|womens|woman|ladies|girl|girls|saree|kurti|lehenga|anarkali|dress|midi|lipstick|mascara|handbag|tote|jewellery|heels)\b/.test(hay)) return false;
  }
  if (audience === 'women') {
    if (g === 'men' || g === 'male') return false;
    if (product.category === 'mens-fashion' || /\b(men's|mens|gents|ceo man|sherwani|men classic)\b/.test(hay)) return false;
  }
  return true;
}

function productIsExcluded(product, excludedTerms = [], ownedSlotKeywords = []) {
  const hay = `${product.name} ${product.brand} ${product.subcategory || ''} ${(product.tags || []).join(' ')}`.toLowerCase();
  if (excludedTerms.some((ex) => ex && hasWord(hay, ex))) return true;
  if (ownedSlotKeywords.some((kw) => kw && hasWord(hay, kw))) return true;
  return false;
}

// Score relevance of a live product to the customer's natural-language goal
function scoreProductRelevance(product, goalTokens, audience) {
  const titleHay = `${product.name} ${product.subcategory || ''}`.toLowerCase();
  const fullHay = `${titleHay} ${(product.tags || []).join(' ')} ${product.description || ''}`.toLowerCase();
  let rel = 0;
  for (const tok of goalTokens) {
    const s = singularize(tok);
    if (hasWord(titleHay, tok) || hasWord(titleHay, s)) rel += 4;
    else if (hasWord(fullHay, tok) || hasWord(fullHay, s)) rel += 1.5;
  }
  if (audience && productMatchesAudience(product, audience)) rel += 1;
  rel += (product.qualityTier || 3) * 0.6 + (product.rating || 4) * 0.5 + (product.popularity || 75) / 100;
  return rel;
}

// Dynamically build diverse multi-item recommended + optional slots from the REAL catalogue!
// Used whenever:
//   - a customer makes a broad / plural / collection-based request in ANY category, OR
//   - an existing scenario blueprint doesn't cover the request, OR
//   - the user asked "suggest other useful items too" alongside explicit items.
export function generateDynamicCollectionSlots({
  goalText,
  products,
  existingSlots = [],
  ownedSlotKeys = new Set(),
  ownedTerms = [],
  excludedTerms = [],
  audience = null,
  desiredCount = 0,
  targetRecommended = 5,
  targetOptional = 2,
}) {
  const taxonomy = buildCatalogTaxonomy(products);
  const lower = String(goalText || '').toLowerCase();
  const goalTokens = tokenize(lower);
  const usedCats = new Set(existingSlots.map((s) => s.category));
  const usedProductIds = new Set();

  // Discover primary categories directly from goal + live catalogue taxonomy
  const discovered = discoverRelevantCategories(goalText, taxonomy, { audience });
  const primaryCats = discovered.map((d) => d.category);

  // Add closely related complementary categories if user has requested specific items
  // or asked for a broad setup/collection (never add unrelated categories!)
  const poolCats = [...primaryCats];
  if (poolCats.length === 0 && usedCats.size > 0) {
    for (const c of usedCats) {
      for (const rel of RELATED_CATEGORIES[c] || []) {
        if (taxonomy.has(rel) && !poolCats.includes(rel)) poolCats.push(rel);
      }
    }
  } else if (existingSlots.length > 0 && /suggest|other|useful|complete|setup|everything|also|too|else/i.test(lower)) {
    for (const c of [...usedCats, ...primaryCats.slice(0, 2)]) {
      for (const rel of RELATED_CATEGORIES[c] || []) {
        if (taxonomy.has(rel) && !poolCats.includes(rel)) poolCats.push(rel);
      }
    }
  }

  // Fallback: if nothing matched by keyword, check if any category matches audience + slug token
  if (poolCats.length === 0) return { recommendedSlots: [], optionalSlots: [], primaryCats: [] };

  const effectiveTarget = desiredCount >= 2 ? Math.min(8, desiredCount) : targetRecommended;
  const maxTotal = effectiveTarget + targetOptional;
  const isSingleCategoryFocus = primaryCats.length === 1 && existingSlots.length === 0;

  // Build diversity-ordered candidate clusters:
  //   Round 1: 1 best representative per distinct SUBCATEGORY across discovered categories
  //   Round 2: 1 best representative per distinct PRODUCT-TYPE CLUSTER (e.g. Vase vs Lamp vs Plant vs Mirror!)
  //   Round 3: remaining distinct high-quality items only if still below effectiveTarget
  const bucketsBySub = new Map();
  const bucketsByType = new Map();
  const allEligible = [];

  for (const cat of poolCats) {
    const bucket = taxonomy.get(cat);
    if (!bucket) continue;
    // Never recommend a duplicate product in a category the customer already explicitly requested
    // (e.g., if user requested "laptop and monitor" + "other accessories", don't suggest a 2nd laptop/monitor!)
    if (existingSlots.length > 0 && usedCats.has(cat)) continue;

    for (const p of bucket.products) {
      if (!productMatchesAudience(p, audience)) continue;
      if (productIsExcluded(p, excludedTerms, ownedTerms)) continue;
      // Avoid polluting food/grocery lists with non-edible items
      if (cat === 'groceries' && /\b(cat food|dog food|pet food|tissue|toilet|paper towel|napkin|soap|detergent|shampoo)\b/i.test(`${p.name} ${p.description || ''}`)) continue;

      const sig = extractProductTypeSignature(p);
      // Avoid duplicating an explicitly owned slot concept
      if ([...ownedSlotKeys].some((ok) => ok.includes(sig.key) || sig.key.includes(ok.replace(/_/g, ' ')))) continue;

      const rel = scoreProductRelevance(p, goalTokens, audience);
      const item = { product: p, cat, subKey: `${cat}::${(p.subcategory || cat).toLowerCase()}`, subLabel: p.subcategory || bucket.label, sig, rel };
      allEligible.push(item);

      if (!bucketsBySub.has(item.subKey)) bucketsBySub.set(item.subKey, []);
      bucketsBySub.get(item.subKey).push(item);

      const typeBucketKey = `${cat}::${sig.key}`;
      if (!bucketsByType.has(typeBucketKey)) bucketsByType.set(typeBucketKey, []);
      bucketsByType.get(typeBucketKey).push(item);
    }
  }

  // Sort every bucket by relevance desc
  for (const arr of bucketsBySub.values()) arr.sort((a, b) => b.rel - a.rel);
  for (const arr of bucketsByType.values()) arr.sort((a, b) => b.rel - a.rel);
  allEligible.sort((a, b) => b.rel - a.rel);

  const pickedClusters = [];
  const usedTypeKeys = new Set();
  const catCount = new Map();
  const maxPerCat = isSingleCategoryFocus ? maxTotal : Math.max(2, Math.ceil(maxTotal / Math.max(1, Math.min(3, poolCats.length))));

  const canTake = (entry, enforceCatCap = true) => {
    if (usedProductIds.has(entry.product.id)) return false;
    if (enforceCatCap && (catCount.get(entry.cat) || 0) >= maxPerCat) return false;
    return true;
  };

  const take = (entry, reason) => {
    usedProductIds.add(entry.product.id);
    usedTypeKeys.add(`${entry.cat}::${entry.sig.key}`);
    catCount.set(entry.cat, (catCount.get(entry.cat) || 0) + 1);
    pickedClusters.push({ ...entry, reason });
  };

  // Round 1: Interleave 1 product per category + distinct subcategory first (maximizes breadth!)
  const subLists = [...bucketsBySub.values()].sort((a, b) => b[0].rel - a[0].rel);
  for (const list of subLists) {
    if (pickedClusters.length >= maxTotal) break;
    const candidate = list.find((e) => canTake(e, true));
    if (candidate) {
      take(
        candidate,
        primaryCats.includes(candidate.cat)
          ? `Covers the ${candidate.subLabel} subcategory matching your request.`
          : `Complementary addition from ${candidate.subLabel} that pairs well with your selection.`
      );
    }
  }

  // Round 2: Distinct product-type clusters inside the same subcategory (crucial for categories like
  // "home-decor" where 5 different products all share subcategory "Home Decoration"!)
  const typeLists = [...bucketsByType.values()].sort((a, b) => b[0].rel - a[0].rel);
  for (const list of typeLists) {
    if (pickedClusters.length >= maxTotal) break;
    const typeKey = `${list[0].cat}::${list[0].sig.key}`;
    if (usedTypeKeys.has(typeKey)) continue;
    const candidate = list.find((e) => canTake(e, true));
    if (candidate) {
      take(
        candidate,
        `Adds variety (${candidate.sig.label}) across available ${candidate.cat.replace(/-/g, ' ')} options.`
      );
    }
  }

  // Round 3: For single-category collection requests (e.g. "suggest some mice products" or "5 watches"),
  // fill remaining slots up to effectiveTarget with the next distinct high-relevance products so
  // categories sharing a single head noun (e.g. Mouse/Chair/Laptop) still return multiple options!
  if ((desiredCount >= 2 || isSingleCategoryFocus) && pickedClusters.length < effectiveTarget) {
    for (const entry of allEligible) {
      if (pickedClusters.length >= effectiveTarget) break;
      if (!canTake(entry, false)) continue;
      take(entry, `Additional matching option from ${entry.subLabel}.`);
    }
  }

  // Convert clusters into standard Mission Mode slot objects
  const recommendedSlots = [];
  const optionalSlots = [];

  pickedClusters.forEach((entry, idx) => {
    const isOptional = idx >= effectiveTarget;
    const catLabel = entry.cat.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
    const slotLabel =
      entry.sig.label && entry.sig.label.toLowerCase() !== entry.subLabel.toLowerCase()
        ? entry.sig.label
        : entry.subLabel || catLabel;

    const slotObj = {
      key: `dyn_${entry.cat}_${entry.sig.key}_${idx + 1}`,
      label: slotLabel,
      category: entry.cat,
      domain: null,
      dynamic: true,
      anchorProductId: entry.product.id,
      clusterTerms: entry.sig.anchorTokens,
      role: isOptional ? 'optional' : 'recommended',
      originLabel: isOptional ? 'Optional' : 'Recommended by CartPilot',
      whySuggested: entry.reason,
      terms: entry.sig.anchorTokens,
      mustMatch: [], // soft-matched via clusterTerms in findCandidatesForSlot so Replace still works!
    };

    if (isOptional) optionalSlots.push(slotObj);
    else recommendedSlots.push(slotObj);
  });

  return {
    recommendedSlots,
    optionalSlots,
    primaryCats,
  };
}
