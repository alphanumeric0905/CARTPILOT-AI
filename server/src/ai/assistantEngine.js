import { formatINR } from '../utils/ids.js';
import { checkBasketCompatibility } from './compatibilityEngine.js';
import { deterministicParseGoal } from './missionEngine.js';
import { scoreProductFit } from './scoringEngine.js';
import { generateText } from './llmClient.js';

const STOP = new Set([
  'the', 'is', 'are', 'am', 'be', 'a', 'an', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'at', 'by',
  'with', 'without', 'under', 'below', 'within', 'above', 'over', 'less', 'more', 'than', 'around',
  'about', 'show', 'me', 'find', 'give', 'tell', 'suggest', 'recommend', 'can', 'you', 'could',
  'what', 'which', 'where', 'best', 'good', 'great', 'nice', 'top', 'cheap', 'cheapest', 'affordable',
  'budget', 'max', 'maximum', 'price', 'rs', 'inr', 'rupees', 'buy', 'get', 'want', 'need', 'looking',
  'please', 'product', 'products', 'item', 'items', 'something', 'some', 'any', 'have', 'do', 'does',
  'that', 'this', 'my', 'your', 'our', 'from', 'available', 'stock', 'option', 'options', 'one', 'ones',
]);

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(haystack, word) {
  if (!word || word.length < 2) return false;
  return new RegExp(`\\b${escapeRegExp(word)}\\b`, 'i').test(haystack);
}

function parseExplicitBudget(text) {
  const lower = String(text || '').toLowerCase().replace(/,/g, '');
  const lakh = lower.match(/(?:under|below|within|less\s+than|max(?:imum)?|budget(?:\s+of|\s+is|:)?|around|₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(?:lakh|lakhs|lac)\b/);
  if (lakh) return Math.round(Number(lakh[1]) * 100000);
  const k = lower.match(/(?:under|below|within|less\s+than|max(?:imum)?|budget(?:\s+of|\s+is|:)?|around|₹|rs\.?|inr|\b)\s*(\d+(?:\.\d+)?)\s*k\b/);
  if (k) return Math.round(Number(k[1]) * 1000);
  const num = lower.match(/(?:under|below|within|less\s+than|max(?:imum)?|budget(?:\s+of|\s+is|:)?|around|₹|rs\.?|inr)\s*(\d{2,7})/);
  if (num) return Math.round(Number(num[1]));
  const trail = lower.match(/\b(\d{2,7})\s*(?:rs|inr|rupees|₹)\b/);
  if (trail) return Math.round(Number(trail[1]));
  return null;
}

function extractCoreTokens(text) {
  const cleaned = String(text || '')
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:k|lakh|lakhs|lac|rs|inr|rupees|gb|tb|hz|kg|mm|ml|g|w)\b/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ');
  return [...new Set(
    cleaned
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !STOP.has(t) && !/^\d+$/.test(t))
  )];
}

function findProductsByMention(text, products) {
  const lower = String(text || '').toLowerCase();
  const hits = [];
  for (const p of products) {
    if (!p.active) continue;
    const shortTokens = p.name.toLowerCase().split(/[\s(/,-]+/).filter((t) => t.length >= 4);
    const idMatch = lower.includes(p.id.toLowerCase());
    const nameMatch = shortTokens.filter((t) => hasWord(lower, t)).length >= 2;
    const brandUniqueMatch =
      p.brand.length >= 4 &&
      hasWord(lower, p.brand.toLowerCase()) &&
      shortTokens.some((t) => t !== p.brand.toLowerCase() && hasWord(lower, t));
    if (idMatch || nameMatch || brandUniqueMatch) hits.push(p);
  }
  return hits.slice(0, 4);
}

// Strict keyword & category search across the entire catalogue.
// Returns matching products (WITHOUT price filter) so we can distinguish:
//   - Not carried in catalogue at all
//   - Carried, but out of stock
//   - Carried & in stock, but above user's requested budget
//   - Carried, in stock & within budget!
function strictSearchCatalog(coreTokens, products) {
  if (!coreTokens.length) return [];
  const results = [];

  for (const p of products) {
    if (!p.active) continue;
    const nameL = String(p.name || '').toLowerCase();
    const brandL = String(p.brand || '').toLowerCase();
    const catL = String(p.category || '').replace(/-/g, ' ').toLowerCase();
    const subL = String(p.subcategory || '').toLowerCase();
    const tagsL = (p.tags || []).map((t) => String(t).toLowerCase()).join(' ');
    const descL = String(p.description || '').toLowerCase();

    let score = 0;
    let strongHits = 0;
    for (const tok of coreTokens) {
      // Allow simple plural stripping e.g. "shoes" -> "shoe", "laptops" -> "laptop"
      const stem = tok.length > 3 && tok.endsWith('s') ? tok.slice(0, -1) : tok;
      const inName = hasWord(nameL, tok) || hasWord(nameL, stem);
      const inCat = hasWord(catL, tok) || hasWord(catL, stem) || hasWord(subL, tok) || hasWord(subL, stem);
      const inBrand = hasWord(brandL, tok);
      const inTags = hasWord(tagsL, tok) || hasWord(tagsL, stem);
      const inDesc = hasWord(descL, tok) || hasWord(descL, stem);

      if (inName) {
        score += 7;
        strongHits += 1;
      } else if (inCat || inBrand) {
        score += 6;
        strongHits += 1;
      } else if (inTags) {
        score += 4;
        strongHits += 1;
      } else if (inDesc) {
        score += 1.5;
      }
    }

    // Require at least one strong word-boundary hit in name/category/brand/tags
    // so unrelated products never sneak in via incidental description words!
    if (strongHits >= 1 && score >= 4) {
      // If user named multiple specific tokens (e.g. "PlayStation 5" or "Sony camera"), require good coverage
      const coverage = strongHits / coreTokens.length;
      if (coreTokens.length >= 2 && coverage < 0.4 && score < 10) continue;
      results.push({ p, score, strongHits, coverage });
    }
  }

  return results.sort(
    (a, b) =>
      b.score - a.score ||
      b.coverage - a.coverage ||
      (b.p.rating || 0) - (a.p.rating || 0) ||
      (b.p.popularity || 0) - (a.p.popularity || 0)
  );
}

export async function runShoppingAssistant({
  message,
  history = [],
  context = {},
  products = [],
}) {
  const text = String(message || '').trim();
  const lower = text.toLowerCase();

  const activeProducts = products.filter((p) => p.active);
  const prodMap = new Map(activeProducts.map((p) => [p.id, p]));

  const currentProduct = context.currentProductId ? prodMap.get(context.currentProductId) : null;
  const cartProducts = (context.cartProductIds || []).map((id) => prodMap.get(id)).filter(Boolean);
  const comparedProducts = (context.comparedProductIds || []).map((id) => prodMap.get(id)).filter(Boolean);
  const lastRecommended = (context.lastRecommendedIds || []).map((id) => prodMap.get(id)).filter(Boolean);

  let reply = '';
  let recommended = [];
  let suggestedAction = null;
  let compatReport = null;

  // 1. Greetings & help
  if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening)|help|what can you do)\b/.test(lower) && text.length < 40) {
    const cats = [...new Set(activeProducts.map((p) => p.category))];
    reply =
      `Hi! I’m **CartPilot AI**, connected to **${activeProducts.length} products** across **${cats.length} departments**.\n\nTry asking:\n` +
      `• "Laptop for programming under ₹60,000"\n` +
      `• "Breakfast groceries under ₹1,000"\n` +
      `• "Men's white sneakers under ₹3,000"\n` +
      `• "Is my cart compatible?"\n` +
      `• "What can I buy under ₹1,500?"`;
    suggestedAction = { label: 'Open Mission Mode', type: 'navigate', to: '/mission' };
  }
  // 2. Store categories overview
  else if (/\b(what categor|what do you sell|all categor|which department|what products do you have)\b/.test(lower)) {
    const counts = {};
    for (const p of activeProducts) counts[p.category] = (counts[p.category] || 0) + 1;
    const summary = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 14)
      .map(([c, n]) => `• **${c.replace(/-/g, ' ')}** (${n} items)`)
      .join('\n');
    reply = `We stock **${activeProducts.length} products** across **${Object.keys(counts).length} departments**:\n${summary}`;
    suggestedAction = { label: 'Browse All Products', type: 'navigate', to: '/products' };
  }
  // 3. Follow-up references ("why did you recommend this?", "tell me more about the first one")
  else if (/\b(why.*recommend|first one|second one|third one|more about it|details of)\b/.test(lower) && (lastRecommended.length > 0 || currentProduct)) {
    let target = currentProduct || lastRecommended[0];
    if (lower.includes('second') && lastRecommended[1]) target = lastRecommended[1];
    if (lower.includes('third') && lastRecommended[2]) target = lastRecommended[2];
    reply =
      `**${target.name}** by **${target.brand}**\n` +
      `• Price: **${formatINR(target.price)}**` + (target.mrp > target.price ? ` (MRP ${formatINR(target.mrp)}, ${target.discountPercent}% off)` : '') + `\n` +
      `• Stock: ${target.stock > 0 ? `${target.stock} available` : 'Currently out of stock'}\n` +
      `• Rating: ${target.reviewCount > 0 ? `${target.rating}/5 (${target.reviewCount} reviews)` : 'No customer reviews yet'}\n` +
      `• Highlights: ${(target.highlights || []).join(' · ') || 'See product page for specs'}`;
    recommended = target.stock > 0 ? [target] : [];
    suggestedAction = { label: 'View Product Details', type: 'navigate', to: `/products/${target.id}` };
  }
  // 4. Compatibility check
  else if (/\b(compatib|work together|connect|fit together|same port|wattage|dock.*work)\b/.test(lower)) {
    const mentioned = findProductsByMention(text, activeProducts);
    const targetList =
      mentioned.length >= 2
        ? mentioned
        : currentProduct && cartProducts.length > 0
        ? [currentProduct, ...cartProducts.filter((c) => c.id !== currentProduct.id)]
        : cartProducts.length >= 2
        ? cartProducts
        : mentioned.length === 1 && cartProducts.length > 0
        ? [mentioned[0], ...cartProducts]
        : [];

    if (targetList.length >= 2) {
      compatReport = checkBasketCompatibility(targetList, activeProducts);
      reply =
        `Compatibility check across ${targetList.length} item(s): **${compatReport.summary}**\n` +
        (compatReport.checksPassed.length
          ? `\nPassed:\n${compatReport.checksPassed.slice(0, 3).map((c) => `• ${c}`).join('\n')}`
          : '') +
        (compatReport.issues.length
          ? `\n\nAdvisory / Issues:\n${compatReport.issues
              .slice(0, 3)
              .map((i) => `• [${i.severity.replace(/_/g, ' ')}] ${i.title}: ${i.detail}`)
              .join('\n')}`
          : '');
      recommended = targetList.slice(0, 3);
    } else {
      reply = 'Add at least two products to your cart (or name two products) so I can check port, wattage, and USB compatibility.';
    }
  }
  // 5. Compare two products
  else if (/\b(difference|compare|vs\b|better between)\b/.test(lower)) {
    const mentioned = findProductsByMention(text, activeProducts);
    const pair =
      mentioned.length >= 2
        ? mentioned.slice(0, 2)
        : comparedProducts.length >= 2
        ? comparedProducts.slice(0, 2)
        : lastRecommended.length >= 2
        ? lastRecommended.slice(0, 2)
        : [];
    if (pair.length >= 2) {
      const [a, b] = pair;
      const diffKeys = Object.keys({ ...(a.specs || {}), ...(b.specs || {}) }).filter(
        (k) => JSON.stringify(a.specs?.[k]) !== JSON.stringify(b.specs?.[k]) && !['ports', 'videoOut', 'cpuTier', 'gpuTier', 'maxResolutionTier'].includes(k)
      );
      reply =
        `Comparing **${a.name}** (${formatINR(a.price)}) vs **${b.name}** (${formatINR(b.price)}):\n` +
        `• Price difference: **${formatINR(Math.abs(a.price - b.price))}** (${a.price < b.price ? a.brand : b.brand} costs less).\n` +
        `• Rating: ${a.reviewCount > 0 ? `${a.rating}/5` : 'New'} vs ${b.reviewCount > 0 ? `${b.rating}/5` : 'New'}.\n` +
        diffKeys
          .slice(0, 5)
          .map((k) => `• ${k}: ${a.specs?.[k] ?? '—'} vs ${b.specs?.[k] ?? '—'}`)
          .join('\n');
      recommended = [a, b];
      suggestedAction = { label: 'Open Full Comparison', type: 'navigate', to: '/compare' };
    } else {
      reply = 'Select two products to compare (or mention their names) and I will break down their exact differences.';
    }
  }
  // 6. Cheaper alternative
  else if (/\b(cheaper|less expensive|affordable alternative|save money|budget alternative)\b/.test(lower)) {
    const target =
      findProductsByMention(text, activeProducts)[0] ||
      currentProduct ||
      lastRecommended[0] ||
      cartProducts[0];
    if (target) {
      const cheaper = activeProducts
        .filter((p) => p.category === target.category && p.price < target.price && p.stock > 0)
        .sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.qualityTier - a.qualityTier)
        .slice(0, 3);
      if (cheaper.length > 0) {
        reply =
          `Cheaper in-stock alternatives to **${target.name}** (${formatINR(target.price)}):\n` +
          cheaper
            .map((p) => `• **${p.name}** — **${formatINR(p.price)}** (saves ${formatINR(target.price - p.price)})`)
            .join('\n');
        recommended = cheaper;
      } else {
        reply = `**${target.name}** (${formatINR(target.price)}) is currently our lowest-priced in-stock option in **${target.category.replace(/-/g, ' ')}**.`;
      }
    } else {
      reply = 'Open a product page or tell me which product you are looking at so I can check for cheaper alternatives.';
    }
  }
  // 7. Review / improve current cart
  else if (/\b(improve.*basket|improve.*cart|review my cart|optimize my cart|upgrade my cart|what.*in my cart)\b/.test(lower)) {
    if (cartProducts.length === 0) {
      reply = 'Your cart is currently empty. Add products or launch Mission Mode to build an optimized basket.';
      suggestedAction = { label: 'Open Mission Mode', type: 'navigate', to: '/mission' };
    } else {
      compatReport = checkBasketCompatibility(cartProducts, activeProducts);
      const total = cartProducts.reduce((s, p) => s + p.price, 0);
      const upgradeHints = [];
      for (const item of cartProducts) {
        const better = activeProducts.find(
          (p) => p.category === item.category && p.stock > 0 && p.qualityTier > item.qualityTier && p.price - item.price <= 5000
        );
        if (better) {
          upgradeHints.push(`Swap ${item.name} → **${better.name}** (+${formatINR(better.price - item.price)})`);
          recommended.push(better);
        }
      }
      reply =
        `Your cart has **${cartProducts.length} item(s)** totaling **${formatINR(total)}**.\n` +
        `Compatibility: **${compatReport.summary}**\n` +
        (upgradeHints.length
          ? `\nOptional upgrades:\n${upgradeHints.slice(0, 3).map((u) => `• ${u}`).join('\n')}`
          : '\nNo obvious low-cost upgrades found — your selection is well balanced.');
      suggestedAction = { label: 'Go to Cart', type: 'navigate', to: '/cart' };
    }
  }
  // 8. STRICT Availability & Budget-Honest Product Search
  else {
    const explicitBudget = parseExplicitBudget(text);
    const coreTokens = extractCoreTokens(text);

    // Broad "what can I buy under ₹X?" discovery query
    const isBroadBudget =
      explicitBudget !== null &&
      coreTokens.filter((t) => !['gift', 'gifts', 'present', 'cool', 'fun'].includes(t)).length === 0;

    if (isBroadBudget) {
      const within = activeProducts
        .filter((p) => p.stock > 0 && p.price <= explicitBudget)
        .sort((a, b) => (b.rating || 0) * 15 + (b.popularity || 0) - ((a.rating || 0) * 15 + (a.popularity || 0)))
        .slice(0, 4);

      if (within.length > 0) {
        recommended = within;
        reply =
          `Top-rated in-stock products available under **${formatINR(explicitBudget)}**:\n` +
          within.map((p) => `• **${p.name}** (${p.category.replace(/-/g, ' ')}) — **${formatINR(p.price)}**`).join('\n');
        suggestedAction = { label: 'Build a Basket in Mission Mode', type: 'mission', goal: text };
      } else {
        const cheapest = [...activeProducts].filter((p) => p.stock > 0).sort((a, b) => a.price - b.price)[0];
        recommended = [];
        reply =
          `We currently do not have any in-stock products priced under **${formatINR(explicitBudget)}**.` +
          (cheapest ? ` Our lowest-priced available item starts at **${formatINR(cheapest.price)}** (**${cheapest.name}**).` : '');
      }
    } else {
      // Strict search first!
      const matches = strictSearchCatalog(coreTokens, activeProducts);

      if (matches.length === 0) {
        // HONEST NOT AVAILABLE RESPONSE — ZERO unrelated fallbacks!
        recommended = [];
        reply = `Sorry, **${text}** is not currently available in the CartPilot AI catalogue. We never recommend unrelated products as substitutes — please browse our departments to see what is in stock.`;
        suggestedAction = { label: 'Browse Available Catalogue', type: 'navigate', to: '/products' };
      } else {
        const inStockMatches = matches.filter((m) => m.p.stock > 0);
        if (inStockMatches.length === 0) {
          recommended = [];
          reply = `We carry matching item(s) such as **${matches[0].p.name}**, but they are **currently out of stock**. Please check back later.`;
        } else if (explicitBudget !== null) {
          const underBudget = inStockMatches.filter((m) => m.p.price <= explicitBudget);
          if (underBudget.length === 0) {
            // HONEST OVER-BUDGET RESPONSE — DO NOT return products above budget!
            const cheapest = [...inStockMatches].sort((a, b) => a.p.price - b.p.price)[0].p;
            recommended = [];
            reply =
              `No matching **${coreTokens.slice(0, 3).join(' ')}** products are available under **${formatINR(explicitBudget)}**.\n\n` +
              `Our lowest-priced matching in-stock option is **${cheapest.name}** at **${formatINR(cheapest.price)}** (**${formatINR(cheapest.price - explicitBudget)}** above your budget).`;
            suggestedAction = {
              label: `View ${cheapest.brand} Option (${formatINR(cheapest.price)})`,
              type: 'navigate',
              to: `/products/${cheapest.id}`,
            };
          } else {
            const parsed = deterministicParseGoal(text, activeProducts);
            const scored = underBudget
              .slice(0, 6)
              .map(({ p }) => ({
                p,
                fit: scoreProductFit(p, { ...parsed, maxBudget: explicitBudget }, explicitBudget),
              }))
              .filter((x) => x.fit.suitable)
              .sort((a, b) => b.fit.score - a.fit.score);

            if (scored.length === 0) {
              const bestCand = underBudget[0].p;
              recommended = [];
              reply = `Matching items exist under **${formatINR(explicitBudget)}**, but none satisfy all strict requirements you specified (closest option: **${bestCand.name}** at ${formatINR(bestCand.price)}).`;
              suggestedAction = { label: 'View Closest Product', type: 'navigate', to: `/products/${bestCand.id}` };
            } else {
              recommended = scored.slice(0, 3).map((s) => s.p);
              reply =
                `Verified in-stock matches under **${formatINR(explicitBudget)}**:\n` +
                scored
                  .slice(0, 3)
                  .map((s) => `• **${s.p.name}** — **${formatINR(s.p.price)}** | Fit **${s.fit.score}/100** | ${s.p.stock} in stock`)
                  .join('\n');
              suggestedAction = { label: 'Build Optimized Basket', type: 'mission', goal: text };
            }
          }
        } else {
          // Matching products exist, no explicit budget cap
          const top = inStockMatches.slice(0, 3).map((m) => m.p);
          recommended = top;
          reply =
            `Found **${inStockMatches.length}** matching in-stock product(s):\n` +
            top
              .map((p) => `• **${p.name}** — **${formatINR(p.price)}** | ${p.stock} in stock`)
              .join('\n');
          suggestedAction = { label: 'Compare in Mission Mode', type: 'mission', goal: text };
        }
      }
    }
  }

  // Optional LLM conversational polish — ONLY when grounded products exist
  if (recommended.length > 0 || compatReport) {
    const factPayload = recommended.map((p) => ({
      name: p.name,
      brand: p.brand,
      category: p.category,
      priceINR: p.price,
      stock: p.stock,
      rating: p.rating,
      reviewCount: p.reviewCount,
    }));
    const llmReply = await generateText({
      system:
        'You are CartPilot AI Shopping Assistant. Summarize ONLY the exact verified products and facts provided. NEVER invent products, prices, ratings, specs, or availability. Never recommend products not in the provided JSON. Keep under 130 words.',
      prompt: `User question: "${text}"\nVerified facts:\n${reply}\nCatalog JSON:\n${JSON.stringify(factPayload)}\nRecent chat: ${JSON.stringify(history.slice(-4))}`,
    });
    if (llmReply) reply = llmReply;
  }

  return {
    reply,
    recommendedProducts: recommended.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      price: p.price,
      mrp: p.mrp,
      stock: p.stock,
      rating: p.rating,
      reviewCount: p.reviewCount,
      image: p.images?.[0],
      source: p.source || null,
      shortTag: p.shortTag,
    })),
    compatibility: compatReport,
    suggestedAction,
    grounded: true,
    timestamp: new Date().toISOString(),
  };
}
