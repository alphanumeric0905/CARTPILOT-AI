import fs from 'fs';
import { compareProductAssets } from './imageSimilarity.js';
import { getActiveImageProviders, runVisionProvider } from './imageProviders.js';
import {
  hasPhrase,
  parseRefinementText,
  productMatchesProductType,
  resolveVisualRecognition,
} from './imageCategoryRules.js';

// Multi-Stage Intelligent Visual Search Pipeline (Stages A -> F):
//   Stage A — Preprocessing & metadata validation (handled client + route)
//   Stage B — Exact & near-duplicate detection across ALL gallery images per product
//   Stage C — Object & category recognition with out-of-catalogue guard & confusable-pair disambiguation
//   Stage D — Category-aware catalogue candidate retrieval (embeddings + metadata + productType)
//   Stage E — Calibrated multi-signal reranking (strict tier separation, text never overrides strong visual)
//   Stage F — Honest final results (distinct match tiers & genuine no-close-match state)

export async function runVisualSearch({
  filePath,
  originalName = '',
  mimeType = 'image/jpeg',
  clientFeatures = null,
  queryFingerprint = null,
  queryEmbedding = null,
  imageIndex = {},
  predictedLabels = [],
  refinement = '',
  categoryFilter = '',
  brandFilter = '',
  maxPriceFilter = null,
  products = [],
}) {
  const parsedRef = parseRefinementText(refinement);
  const effectiveMaxPrice = maxPriceFilter || parsedRef.maxPrice || null;
  const fp = queryFingerprint || (clientFeatures?.dHash ? clientFeatures : null);
  const emb =
    queryEmbedding?.embedding && queryEmbedding?.embeddingModel
      ? queryEmbedding
      : null;

  const stages = {
    preprocessing: {
      ok: Boolean(fp || emb || predictedLabels.length > 0 || refinement || categoryFilter),
      exifNormalized: fp?.preprocessingVersion >= 3,
      hasFingerprint: Boolean(fp?.dHash),
      hasSha256: Boolean(fp?.sha256),
      hasSemanticEmbedding: Boolean(emb),
      embeddingModel: emb?.embeddingModel || null,
    },
    providers: getActiveImageProviders(),
  };

  // =========================================================================
  // STAGE B — EXACT & NEAR-DUPLICATE DETECTION ACROSS ALL GALLERY IMAGES
  // =========================================================================
  const assetScores = new Map();
  let exactHit = null;
  let nearExactHit = null;
  let indexedEvaluated = 0;

  if ((fp?.dHash || fp?.sha256 || emb) && Object.keys(imageIndex || {}).length > 0) {
    for (const p of products) {
      if (!p.active) continue;
      const entry = imageIndex[p.id];
      if (!entry) continue;
      const cmp = compareProductAssets(fp || {}, entry, emb);
      if (!cmp) continue;
      indexedEvaluated += 1;
      assetScores.set(p.id, cmp);

      if (cmp.isExact) {
        if (
          !exactHit ||
          (cmp.matchType === 'byte_exact' && exactHit.cmp.matchType !== 'byte_exact') ||
          cmp.score > exactHit.cmp.score
        ) {
          exactHit = { product: p, cmp };
        }
      } else if (cmp.isNearExact) {
        if (!nearExactHit || cmp.score > nearExactHit.cmp.score) {
          nearExactHit = { product: p, cmp };
        }
      }
    }
  }

  stages.exactDuplicateCheck = {
    indexedProductsChecked: indexedEvaluated,
    exactMatchFound: Boolean(exactHit),
    nearDuplicateFound: Boolean(nearExactHit),
    matchType: exactHit?.cmp?.matchType || nearExactHit?.cmp?.matchType || 'none',
  };

  // =========================================================================
  // STAGE C — OBJECT & CATEGORY RECOGNITION (+ OPTIONAL VISION PROVIDER)
  // =========================================================================
  let visionResult = null;
  if (!exactHit && !nearExactHit && filePath && fs.existsSync(filePath)) {
    try {
      const buf = fs.readFileSync(filePath);
      visionResult = await runVisionProvider({ base64: buf.toString('base64'), mimeType });
    } catch {
      visionResult = null;
    }
  }

  const fileNameClean = String(originalName || '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[-_/]/g, ' ')
    .toLowerCase();

  const recognition = resolveVisualRecognition({
    exactHit,
    nearExactHit,
    visionResult,
    predictedLabels,
    filenameText: fileNameClean,
    parsedRef,
    fingerprint: fp,
    categoryFilter,
  });

  stages.recognition = {
    category: recognition.category,
    productType: recognition.productType?.label || null,
    confidence: recognition.confidence,
    source: recognition.source,
    isOutOfCatalogue: Boolean(recognition.isOutOfCatalogue),
    ambiguous: Boolean(recognition.ambiguous),
    detectedObject: recognition.detectedObject || null,
    notes: recognition.disambiguationNotes || [],
  };

  const targetColorName =
    visionResult?.primaryColor ||
    parsedRef.colors[0] ||
    fp?.colorName ||
    clientFeatures?.colorName ||
    '';

  const extractedProfile = {
    dominantRgb: fp?.dominantRgb || clientFeatures?.dominantRgb || [110, 120, 135],
    colorName: targetColorName || 'auto',
    brightness: Number((fp?.brightness ?? clientFeatures?.brightness ?? 0.5).toFixed(2)),
    aspectRatio: fp?.aspectRatio || null,
  };

  // HONEST OUT-OF-CATALOGUE RESPONSE (e.g., mailbox, fire hydrant, pet, building)
  if (recognition.isOutOfCatalogue && !exactHit && !nearExactHit && !categoryFilter) {
    return {
      engine: 'multi-stage-visual-v3',
      matchTier: 'no_close_match',
      exactMatch: false,
      nearDuplicate: false,
      confident: true,
      isOutOfCatalogue: true,
      inferredCategory: null,
      recognizedObject: recognition.detectedObject || 'Non-catalogue object',
      categoryConfidence: recognition.confidence,
      predictedLabels: (predictedLabels || []).slice(0, 6),
      appliedFilters: { category: null, brand: brandFilter || null, maxPrice: effectiveMaxPrice, refinement: refinement || null },
      extractedProfile,
      stages,
      message: `No close match found. This image appears to show "${recognition.detectedObject || 'an unrelated object'}", which is not a product category in CartPilot's catalogue. Try uploading a product photo or choose a category below if you meant something else.`,
      disclaimer: 'CartPilot avoids showing unrelated products when visual confidence indicates an out-of-catalogue object.',
      matches: [],
    };
  }

  // HONEST UNRESOLVED RESPONSE (no visual or text signal at all)
  const hasAnySignal = Boolean(
    exactHit ||
      nearExactHit ||
      recognition.category ||
      parsedRef.tokens.length > 0 ||
      categoryFilter
  );

  if (!hasAnySignal) {
    return {
      engine: 'multi-stage-visual-v3',
      matchTier: 'no_close_match',
      exactMatch: false,
      nearDuplicate: false,
      confident: false,
      inferredCategory: null,
      recognizedObject: null,
      categoryConfidence: 0,
      predictedLabels: (predictedLabels || []).slice(0, 6),
      appliedFilters: { category: null, brand: brandFilter || null, maxPrice: effectiveMaxPrice, refinement: refinement || null },
      extractedProfile,
      stages,
      message: 'Could not confidently recognize the product category from this photo. Pick a category below or add a short description (e.g. "transparent phone cover" or "running shoes").',
      disclaimer: 'Similarity scores are calibrated strictly against CartPilot’s own catalogue. Always confirm specifications before ordering.',
      matches: [],
    };
  }

  // =========================================================================
  // STAGE D — CATEGORY-AWARE CANDIDATE RETRIEVAL
  // Unrelated categories cannot flood the candidate pool!
  // =========================================================================
  const inferredCategory = recognition.category;
  const recognizedType = recognition.productType;

  const candidates = products.filter((p) => {
    if (!p.active || p.stock <= 0) return false;
    if (brandFilter && p.brand.toLowerCase() !== brandFilter.toLowerCase()) return false;
    if (effectiveMaxPrice && p.price > Number(effectiveMaxPrice)) return false;

    const px = assetScores.get(p.id);
    if (categoryFilter) return p.category === categoryFilter;
    // Exact or near-duplicate ALWAYS survives retrieval!
    if (px?.isExact || px?.isNearExact) return true;

    if (inferredCategory) {
      if (p.category === inferredCategory) return true;
      // Only pull in cross-category items if semantic embedding similarity is genuinely strong
      if (!exactHit && typeof px?.embeddingSim === 'number' && px.embeddingSim >= 0.8) return true;
      return false;
    }

    // Pure refinement text fallback when category wasn't detected
    if (parsedRef.tokens.length > 0) {
      const hay = `${p.name} ${p.brand} ${p.subcategory || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
      return parsedRef.tokens.some((t) => hasPhrase(hay, t));
    }
    return false;
  });

  stages.retrieval = {
    inferredCategory,
    productType: recognizedType?.label || null,
    candidateCount: candidates.length,
  };

  if (candidates.length === 0) {
    return {
      engine: 'multi-stage-visual-v3',
      matchTier: 'no_close_match',
      exactMatch: false,
      nearDuplicate: false,
      confident: true,
      inferredCategory,
      recognizedObject: recognizedType?.label || inferredCategory,
      categoryConfidence: recognition.confidence,
      predictedLabels: (predictedLabels || []).slice(0, 6),
      appliedFilters: { category: inferredCategory, brand: brandFilter || null, maxPrice: effectiveMaxPrice, refinement: refinement || null },
      extractedProfile,
      stages,
      message: effectiveMaxPrice
        ? `No matching ${recognizedType?.label || inferredCategory?.replace(/-/g, ' ') || 'product'} found under ₹${Number(effectiveMaxPrice).toLocaleString('en-IN')}.`
        : `No close matching in-stock ${recognizedType?.label || inferredCategory?.replace(/-/g, ' ') || 'product'} found in our catalogue.`,
      disclaimer: 'Only genuine in-stock catalogue items are shown.',
      matches: [],
    };
  }

  // =========================================================================
  // STAGE E — CALIBRATED MULTI-SIGNAL RERANKING
  // Distinct, non-overlapping bands:
  //   exact_image          : 97–100%  (byte-exact = 100%, perceptual exact = 97–99%)
  //   near_duplicate       : 90–96%   (resize, JPEG recompression, slight crop)
  //   same_product_visual  : 80–88%   (strong semantic embedding + same category)
  //   same_category_visual : 50–79%   (verified same category + visual similarity)
  //   general_resemblance  : 25–49%   (weak visual evidence — flagged honestly!)
  // =========================================================================
  const attrTerms = [...new Set([...(parsedRef.attributes || []), ...(visionResult?.attributes || [])])];
  const colorTerms = [...new Set([...(parsedRef.colors || []), ...(visionResult?.primaryColor ? [visionResult.primaryColor] : [])])];

  const ranked = candidates
    .map((p) => {
      const px = assetScores.get(p.id);
      const reasons = [];
      let finalScore = 0;
      let matchTier = 'general_resemblance';
      const sameCategory = !inferredCategory || p.category === inferredCategory;
      const typeHits = recognizedType ? productMatchesProductType(p, recognizedType) : 0;
      const hay = `${p.name} ${p.brand} ${p.subcategory || ''} ${(p.tags || []).join(' ')} ${p.description || ''}`.toLowerCase();

      if (px?.matchType === 'byte_exact') {
        finalScore = 100;
        matchTier = 'exact_image';
        reasons.push('Identical image file match (SHA-256 verified)');
      } else if (px?.isExact) {
        finalScore = Math.min(99, Math.max(97, Math.round(px.perceptual * 100)));
        matchTier = 'exact_image';
        reasons.push('Exact catalogue image match');
      } else if (px?.isNearExact) {
        finalScore = Math.min(96, Math.max(90, Math.round(Math.max(px.perceptual, px.cropSim || 0) * 100)));
        matchTier = 'near_duplicate';
        reasons.push('Near-duplicate image match (crop/compression resilient)');
      } else {
        // Non-duplicate ranking: calibrated visual score — never inflated cosine*100!
        const visualBase = px
          ? px.embeddingSim !== null
            ? px.embeddingSim * 0.56 + px.perceptual * 0.44
            : px.perceptual
          : 0.35;

        // Category agreement strongly shapes final calibration
        if (sameCategory) {
          let score = 40 + visualBase * 42; // range ~40..82
          if (px?.embeddingSim !== null && px.embeddingSim >= 0.78) {
            reasons.push('Strong visual feature match');
          } else if (px?.pearson >= 0.72) {
            reasons.push('Similar shape & silhouette');
          }
          if (px?.histSim >= 0.75) reasons.push('Matching color palette');

          // Fine-grained product type alignment (e.g. phone cover inside accessories, NOT charger!)
          if (recognizedType) {
            if (typeHits > 0) {
              score += Math.min(7, 3 + typeHits * 2);
              reasons.unshift(`Type: ${recognizedType.label}`);
            } else {
              // Item is in broad parent category (e.g., accessories) but wrong subtype (e.g., charger vs phone cover)
              score -= 14;
            }
          } else if (inferredCategory) {
            reasons.push(`Category: ${inferredCategory.replace(/-/g, ' ')}`);
          }

          // Attribute & color refinements from user text (capped so text cannot beat visual truth!)
          const prodColor = String(p.visualProfile?.colorName || p.specs?.color || '').toLowerCase();
          if (colorTerms.some((c) => (prodColor && hasPhrase(prodColor, c)) || hasPhrase(p.name.toLowerCase(), c))) {
            score += 4;
            reasons.push(`Color match: ${colorTerms[0]}`);
          }
          const attrHits = attrTerms.filter((a) => hasPhrase(hay, a));
          if (attrHits.length > 0) {
            score += Math.min(5, attrHits.length * 3);
            reasons.push(`Attribute: ${attrHits.slice(0, 2).join(', ')}`);
          }

          finalScore = Math.min(88, Math.max(25, Math.round(score)));
          if (finalScore >= 78 && (px?.embeddingSim >= 0.74 || px?.pearson >= 0.74)) {
            matchTier = 'same_product_visual';
          } else if (finalScore >= 52) {
            matchTier = 'same_category_visual';
          } else {
            matchTier = 'general_resemblance';
          }
        } else {
          // Cross-category visual resemblance strictly capped low (never outranks same-category!)
          finalScore = Math.min(48, Math.max(20, Math.round(visualBase * 50)));
          matchTier = 'general_resemblance';
          reasons.push('General visual resemblance only (different category)');
        }
      }

      return {
        product: p,
        similarityScore: finalScore,
        matchTier,
        isExact: Boolean(px?.isExact),
        isNearExact: Boolean(px?.isNearExact),
        matchedImageUrl: px?.matchedImageUrl || p.images?.[0] || null,
        _tierRank:
          matchTier === 'exact_image'
            ? 5
            : matchTier === 'near_duplicate'
            ? 4
            : matchTier === 'same_product_visual'
            ? 3
            : matchTier === 'same_category_visual'
            ? 2
            : 1,
        _rawVisual: px ? px.score : 0,
        _typeHits: typeHits,
        matchReasons: reasons.length > 0 ? reasons.slice(0, 3) : ['Catalogue visual candidate'],
      };
    })
    .sort((a, b) => {
      if (b._tierRank !== a._tierRank) return b._tierRank - a._tierRank;
      if (b.similarityScore !== a.similarityScore) return b.similarityScore - a.similarityScore;
      if (b._typeHits !== a._typeHits) return b._typeHits - a._typeHits;
      return b._rawVisual - a._rawVisual;
    });

  // Stage F — Honest low-confidence pruning when ONLY weak resemblance exists
  const top = ranked[0];
  const noCloseMatch =
    !top ||
    (!top.isExact &&
      !top.isNearExact &&
      top.similarityScore < 45 &&
      recognition.confidence < 0.45);

  const finalMatches = noCloseMatch
    ? []
    : ranked.slice(0, 16).map(({ _tierRank, _rawVisual, _typeHits, ...rest }) => rest);

  // If user requested a specific subtype (e.g. phone cover + transparent) and catalogue lacks exact subtype items
  const subtypeGapNote =
    recognizedType &&
    !exactHit &&
    !nearExactHit &&
    finalMatches.length > 0 &&
    !finalMatches.some((m) => productMatchesProductType(m.product, recognizedType) > 0)
      ? `Note: No exact "${recognizedType.label}" listing was found in our catalogue, so closest items in ${inferredCategory?.replace(/-/g, ' ')} are shown at reduced confidence.`
      : null;

  const overallTier = exactHit
    ? 'exact_image'
    : nearExactHit
    ? 'near_duplicate'
    : noCloseMatch
    ? 'no_close_match'
    : finalMatches[0]?.matchTier || 'same_category_visual';

  return {
    engine: 'multi-stage-visual-v3',
    matchTier: overallTier,
    exactMatch: Boolean(exactHit),
    nearDuplicate: Boolean(nearExactHit && !exactHit),
    confident: !noCloseMatch,
    inferredCategory,
    recognizedObject: recognizedType?.label || (inferredCategory ? inferredCategory.replace(/-/g, ' ') : null),
    categoryConfidence: recognition.confidence,
    ambiguous: Boolean(recognition.ambiguous),
    disambiguationNotes: [
      ...(recognition.disambiguationNotes || []),
      ...(subtypeGapNote ? [subtypeGapNote] : []),
    ],
    predictedLabels: (predictedLabels || []).slice(0, 6),
    appliedFilters: {
      category: inferredCategory,
      brand: brandFilter || null,
      maxPrice: effectiveMaxPrice,
      refinement: refinement || null,
    },
    extractedProfile,
    stages,
    message: noCloseMatch
      ? 'No close visual match was found in our catalogue. Try a clearer photo or pick the matching category below.'
      : null,
    disclaimer:
      'Scores reflect calibrated visual & category alignment against CartPilot’s own catalogue (not a statistical probability). Always verify specifications before ordering.',
    matches: finalMatches,
  };
}
