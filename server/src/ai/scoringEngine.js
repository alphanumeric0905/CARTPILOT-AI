import { clamp, formatINR } from '../utils/ids.js';

// Deterministic, transparent Requirement Fit Score engine (0–100).
// Mandatory constraints are HARD constraints — violations mark product as unsuitable.
// Supports optional budget modes: 'none' | 'unlimited' | 'soft_target' | 'strict'.

export function scoreProductFit(product, req = {}, categoryBudgetShare = null) {
  const specs = product.specs || {};
  const tags = (product.tags || []).map((t) => String(t).toLowerCase());
  const text = `${product.name} ${product.description} ${product.subcategory || ''} ${tags.join(' ')}`.toLowerCase();

  const satisfied = [];
  const partial = [];
  const missingInfo = [];
  const mismatches = [];
  const hardViolations = [];
  const breakdown = [];

  const requiredSpecs = req.requiredSpecs || {};
  const preferredFeatures = (req.preferredFeatures || []).map((f) => String(f).toLowerCase());
  const preferredBrands = (req.preferredBrands || []).map((b) => String(b).toLowerCase());
  const excludedTerms = (req.excludedTerms || []).map((e) => String(e).toLowerCase());
  const useCase = req.useCase ? String(req.useCase).toLowerCase() : null;

  const budgetMode = req.budgetMode || (req.maxBudget ? 'strict' : req.targetBudget ? 'soft_target' : 'none');
  const strictMaxBudget = budgetMode === 'strict' && Number(req.maxBudget) > 0 ? Number(req.maxBudget) : null;
  const softTargetBudget = budgetMode === 'soft_target' && Number(req.targetBudget) > 0 ? Number(req.targetBudget) : null;

  // 1. Excluded Terms (Hard constraint)
  for (const term of excludedTerms) {
    if (term && text.includes(term)) {
      hardViolations.push(`Contains excluded term/brand "${term}"`);
      mismatches.push(`Matches excluded preference: ${term}`);
    }
  }

  // 2. Mandatory Specifications (30 pts max, HARD constraints)
  let specScore = 30;
  let specChecks = 0;

  if (product.category === 'laptops') {
    if (requiredSpecs.minRamGb) {
      specChecks += 1;
      if ((specs.ramGb || 0) >= requiredSpecs.minRamGb) {
        satisfied.push(`RAM: ${specs.ramGb}GB meets ≥${requiredSpecs.minRamGb}GB requirement`);
      } else {
        hardViolations.push(`RAM is ${specs.ramGb || '?'}GB (requires ≥${requiredSpecs.minRamGb}GB)`);
        mismatches.push(`Insufficient RAM (${specs.ramGb || 'unknown'}GB vs ${requiredSpecs.minRamGb}GB needed)`);
      }
    }
    if (requiredSpecs.minStorageGb) {
      specChecks += 1;
      if ((specs.storageGb || 0) >= requiredSpecs.minStorageGb) {
        satisfied.push(`Storage: ${specs.storageGb}GB meets ≥${requiredSpecs.minStorageGb}GB`);
      } else {
        hardViolations.push(`Storage is ${specs.storageGb || '?'}GB (requires ≥${requiredSpecs.minStorageGb}GB)`);
        mismatches.push(`Storage below minimum (${specs.storageGb || '?'}GB)`);
      }
    }
    if (requiredSpecs.maxWeightKg) {
      specChecks += 1;
      if (typeof specs.weightKg !== 'number') {
        missingInfo.push('Exact laptop weight not listed');
      } else if (specs.weightKg <= requiredSpecs.maxWeightKg) {
        satisfied.push(`Lightweight: ${specs.weightKg} kg (≤${requiredSpecs.maxWeightKg} kg)`);
      } else {
        partial.push(`Weight is ${specs.weightKg} kg (slightly heavier than ${requiredSpecs.maxWeightKg} kg ideal)`);
        specScore -= 10;
      }
    }
    if (requiredSpecs.minBatteryHrs) {
      specChecks += 1;
      if (typeof specs.batteryHrs !== 'number') {
        missingInfo.push('Battery backup estimate missing');
      } else if (specs.batteryHrs >= requiredSpecs.minBatteryHrs) {
        satisfied.push(`Battery: ~${specs.batteryHrs} hrs meets ≥${requiredSpecs.minBatteryHrs} hrs target`);
      } else {
        partial.push(`Battery (~${specs.batteryHrs} hrs) is below ideal ${requiredSpecs.minBatteryHrs} hrs`);
        specScore -= 8;
      }
    }
    if (requiredSpecs.dedicatedGpu) {
      specChecks += 1;
      if ((specs.gpuTier || 0) >= 3) {
        satisfied.push(`Dedicated GPU: ${specs.gpu}`);
      } else {
        hardViolations.push(`No dedicated GPU (${specs.gpu || 'integrated'})`);
        mismatches.push('Lacks dedicated graphics required for your goal');
      }
    }
  }

  if (product.category === 'monitors') {
    if (requiredSpecs.minRefreshHz) {
      specChecks += 1;
      if ((specs.refreshHz || 0) >= requiredSpecs.minRefreshHz) {
        satisfied.push(`Refresh rate: ${specs.refreshHz}Hz meets ≥${requiredSpecs.minRefreshHz}Hz`);
      } else {
        partial.push(`Refresh rate is ${specs.refreshHz || 60}Hz (target ${requiredSpecs.minRefreshHz}Hz)`);
        specScore -= 12;
      }
    }
    if (requiredSpecs.usbCMonitor) {
      specChecks += 1;
      if ((specs.inputs || []).includes('usbC')) {
        satisfied.push(`USB-C input supported (${specs.usbCPowerW || 0}W PD)`);
      } else {
        hardViolations.push('Monitor lacks USB-C input');
        mismatches.push('Missing requested USB-C monitor input');
      }
    }
  }

  if (product.category === 'webcams' && requiredSpecs.minWebcamRes === '1080p') {
    specChecks += 1;
    if (String(specs.resolution || '').includes('1920') || String(specs.resolution || '').includes('3840')) {
      satisfied.push(`Crisp ${specs.resolution} webcam resolution`);
    } else {
      hardViolations.push(`Webcam resolution is ${specs.resolution} (requires ≥1080p)`);
      mismatches.push('Below 1080p minimum webcam resolution');
    }
  }

  if (specChecks > 0 && hardViolations.length > 0) {
    specScore = Math.max(0, specScore - 22);
  } else if (specChecks === 0) {
    specScore = 26;
    satisfied.push(`Meets ${product.category} category requirements`);
  }
  specScore = clamp(Math.round(specScore), 0, 30);
  breakdown.push({ label: 'Mandatory Specifications', score: specScore, max: 30 });

  // 3. Intended Usage Suitability (20 pts max)
  let usageScore = 15;
  if (useCase) {
    if ((product.useCases || []).includes(useCase)) {
      usageScore = 20;
      satisfied.push(`Well-suited for ${useCase.replace(/_/g, ' ')} use`);
    } else if (tags.includes(useCase) || (useCase === 'video_editing' && (product.useCases || []).includes('creator'))) {
      usageScore = 18;
      satisfied.push(`Suitable for ${useCase.replace(/_/g, ' ')}`);
    } else {
      usageScore = 12;
      partial.push(`Primarily tuned for ${(product.useCases || ['general']).join(', ')} rather than ${useCase.replace(/_/g, ' ')}`);
    }
  } else {
    usageScore = 17;
  }
  breakdown.push({ label: 'Usage Suitability', score: usageScore, max: 20 });

  // 4. Performance, Quality & Verified Ratings (20 pts max)
  const tierPts = clamp((product.qualityTier || 3) * 2.6, 5, 13);
  const ratingPts = product.reviewCount > 0 ? clamp((product.rating / 5) * 7, 2, 7) : 4.5;
  const qualityScore = clamp(Math.round(tierPts + ratingPts), 0, 20);
  if (product.reviewCount > 0) {
    satisfied.push(`Customer rating: ${product.rating}/5 (${product.reviewCount} verified reviews)`);
  } else {
    missingInfo.push('No approved customer reviews yet');
  }
  breakdown.push({ label: 'Quality & Verified Ratings', score: qualityScore, max: 20 });

  // 5. Budget Suitability & Value for Money (20 pts max)
  // NEVER invent a penalty or hard violation when budgetMode is 'none' or 'unlimited'!
  let budgetScore = 17;
  if (budgetMode === 'none' || budgetMode === 'unlimited') {
    const valueBonus = (product.discountPercent || 0) >= 20 ? 3 : (product.discountPercent || 0) >= 10 ? 1 : 0;
    budgetScore = clamp(16 + valueBonus, 0, 20);
    satisfied.push(
      budgetMode === 'unlimited'
        ? `No spending cap applied — prioritized suitability & value (${formatINR(product.price)})`
        : `No budget limit set — evaluated on quality & value (${formatINR(product.price)})`
    );
  } else if (budgetMode === 'soft_target') {
    const targetCap = categoryBudgetShare || softTargetBudget || null;
    if (targetCap && product.price <= targetCap) {
      const valueBonus = (product.discountPercent || 0) >= 20 ? 3 : (product.discountPercent || 0) >= 10 ? 1 : 0;
      budgetScore = clamp(17 + valueBonus, 0, 20);
      satisfied.push(`Price ${formatINR(product.price)} aligns well with soft target`);
    } else if (targetCap) {
      const overPct = ((product.price - targetCap) / targetCap) * 100;
      budgetScore = clamp(Math.round(14 - overPct * 0.25), 6, 14);
      partial.push(`Above soft target share (${formatINR(Math.round(targetCap))}) — trade-off for higher specs`);
    }
  } else {
    // Strict budget mode
    const targetCap = categoryBudgetShare || strictMaxBudget || null;
    if (targetCap) {
      if (product.price <= targetCap) {
        const ratio = product.price / targetCap;
        const valueBonus = (product.discountPercent || 0) >= 20 ? 3 : (product.discountPercent || 0) >= 10 ? 1 : 0;
        budgetScore = clamp(Math.round(14 + (ratio >= 0.5 ? 3 : 2) + valueBonus), 0, 20);
        satisfied.push(`Price ${formatINR(product.price)} fits inside budget limit`);
      } else {
        const overPct = ((product.price - targetCap) / targetCap) * 100;
        budgetScore = clamp(Math.round(12 - overPct * 0.4), 0, 12);
        if (strictMaxBudget && product.price > strictMaxBudget) {
          hardViolations.push(`Exceeds strict budget limit of ${formatINR(strictMaxBudget)}`);
          mismatches.push(`Priced ${formatINR(product.price - strictMaxBudget)} over max budget`);
        } else {
          partial.push(`Slightly above ideal category share (${formatINR(Math.round(targetCap))})`);
        }
      }
    }
  }
  breakdown.push({ label: 'Value for Money', score: budgetScore, max: 20 });

  // 6. Preferred Features, Colors, Keywords & Brands (10 pts max)
  let prefScore = 6;
  const keywordHits = [];
  const allPrefs = [
    ...preferredFeatures,
    ...(req.preferredColors || []).map((c) => String(c).toLowerCase()),
    ...(req.customKeywords || []).map((k) => String(k).toLowerCase()),
  ].filter(Boolean);
  const uniqPrefs = [...new Set(allPrefs)];

  if (uniqPrefs.length > 0) {
    for (const f of uniqPrefs) {
      if (
        text.includes(f) ||
        (f === 'wireless' && specs.wireless) ||
        (f === 'ergonomic' && specs.ergonomic) ||
        (f === 'lightweight' && typeof specs.weightKg === 'number' && specs.weightKg <= 1.5)
      ) {
        keywordHits.push(f);
        satisfied.push(`Matches preference: ${f}`);
      }
    }
    prefScore = clamp(Math.round(2 + (keywordHits.length / uniqPrefs.length) * 6), 0, 8);
  }
  if (req.audience && (req.audience === 'men' || req.audience === 'women')) {
    const prodGender = String(specs.gender || '').toLowerCase();
    if (prodGender === req.audience || prodGender === 'unisex' || text.includes(req.audience)) {
      satisfied.push(`Suited for ${req.audience}`);
    } else if (prodGender && prodGender !== req.audience && prodGender !== 'unisex') {
      partial.push(`Listed primarily for ${specs.gender}`);
      prefScore = Math.max(0, prefScore - 4);
    }
  }
  if (preferredBrands.length > 0) {
    if (preferredBrands.includes(String(product.brand).toLowerCase())) {
      prefScore = clamp(prefScore + 2, 0, 10);
      satisfied.push(`Matches preferred brand: ${product.brand}`);
    } else {
      partial.push(`Different brand (${product.brand})`);
    }
  } else {
    prefScore = clamp(prefScore + 2, 0, 10);
  }
  breakdown.push({ label: 'Preferences & Brand Fit', score: prefScore, max: 10 });

  const totalScore = clamp(
    breakdown.reduce((acc, b) => acc + b.score, 0),
    0,
    100
  );
  const suitable = hardViolations.length === 0;
  const grade = !suitable
    ? 'Unsuitable'
    : totalScore >= 88
    ? 'Excellent Fit'
    : totalScore >= 76
    ? 'Strong Fit'
    : totalScore >= 62
    ? 'Good Fit'
    : 'Fair Fit';

  return {
    score: totalScore,
    suitable,
    grade,
    hardViolations,
    breakdown,
    satisfied: [...new Set(satisfied)],
    partial: [...new Set(partial)],
    missingInfo: [...new Set(missingInfo)],
    mismatches: [...new Set(mismatches)],
    reasons: satisfied.slice(0, 3),
  };
}

export function scoreBasketFit({
  items,
  total,
  maxBudget = null,
  targetBudget = null,
  budgetMode = null,
  req = {},
  compatibility,
  missingCategories = [],
}) {
  if (!items.length) {
    return {
      score: 0,
      grade: 'Incomplete',
      budgetUsedPercent: null,
      summary: 'No matching in-stock products available in our catalogue for this request.',
    };
  }
  const effectiveMode = budgetMode || req.budgetMode || (maxBudget ? 'strict' : targetBudget ? 'soft_target' : 'none');
  const avgProductScore = items.reduce((s, it) => s + (it.fit?.score || 70), 0) / items.length;
  const budgetPenalty = effectiveMode === 'strict' && maxBudget && total > maxBudget ? 30 : 0;
  const softOverage =
    effectiveMode === 'soft_target' && targetBudget && total > targetBudget * 1.15
      ? Math.min(8, Math.round(((total - targetBudget) / targetBudget) * 10))
      : 0;
  const compatPenalty = (compatibility?.hardIncompatibilities || 0) * 18 + (compatibility?.warnings || 0) * 4;
  const missingPenalty = missingCategories.length * 14;
  const hasUnsuitable = items.some((it) => it.fit && !it.fit.suitable);

  const finalScore = clamp(
    Math.round(avgProductScore - budgetPenalty - softOverage - compatPenalty - missingPenalty - (hasUnsuitable ? 12 : 0)),
    0,
    100
  );

  const budgetUsedPercent =
    effectiveMode === 'strict' && maxBudget
      ? Math.round((total / maxBudget) * 100)
      : effectiveMode === 'soft_target' && targetBudget
      ? Math.round((total / targetBudget) * 100)
      : null;

  const budgetSummary =
    effectiveMode === 'strict' && maxBudget
      ? `${budgetUsedPercent}% of max budget used`
      : effectiveMode === 'soft_target' && targetBudget
      ? `${budgetUsedPercent}% of ~${formatINR(targetBudget)} target`
      : 'No budget cap applied';

  return {
    score: finalScore,
    grade:
      hasUnsuitable || budgetPenalty > 0 || missingCategories.length > 0
        ? 'Needs Attention'
        : finalScore >= 88
        ? 'Excellent Match'
        : finalScore >= 76
        ? 'Strong Match'
        : 'Good Match',
    budgetUsedPercent,
    summary: `Average item fit ${Math.round(avgProductScore)}/100 · ${
      compatibility?.hardIncompatibilities === 0 ? 'Fully compatible' : 'Compatibility issue detected'
    } · ${budgetSummary}.`,
  };
}
