import { generateText } from './llmClient.js';

const ASPECT_RULES = [
  {
    key: 'performance',
    label: 'Performance & Speed',
    positive: ['fast', 'snappy', 'smooth', 'responsive', 'powerful', 'effortless', 'lag', 'fluid', '144fps', '165hz', '100hz', 'swiftly'],
    negative: ['slow', 'stutter', 'sluggish', 'laggy', 'freezes'],
  },
  {
    key: 'build',
    label: 'Build Quality & Design',
    positive: ['solid', 'sturdy', 'aluminium', 'aluminum', 'premium', 'sleek', 'compact', 'lightweight', 'durable', 'clean', 'borderless', 'rock-solid'],
    negative: ['plastic', 'flex', 'cheap', 'flimsy', 'wobbly', 'stiff', 'heavy'],
  },
  {
    key: 'battery',
    label: 'Battery Life',
    positive: ['all-day', 'battery lasts', 'hours', 'long battery', 'weeks', 'month', '40 hours', '8–9 hours'],
    negative: ['modest', 'short battery', 'drains', '5 hours'],
  },
  {
    key: 'display',
    label: 'Display & Visual Clarity',
    positive: ['sharp', 'crisp', 'vivid', 'accurate', 'natural', 'calibrated', 'anti-glare', 'clarity', 'eye strain', 'colors pop'],
    negative: ['dim', 'glare', 'washed out', 'dead pixel'],
  },
  {
    key: 'comfort',
    label: 'Ergonomics & Comfort',
    positive: ['comfortable', 'ergonomic', 'lumbar', 'breathable', 'quiet', 'silent', 'whisper', 'comfy', 'soft', 'posture'],
    negative: ['firm', 'loud', 'noisy', 'warm', 'small', 'pain', 'no height adjustment', 'tilt-only'],
  },
  {
    key: 'value',
    label: 'Value for Money',
    positive: ['value', 'worth', 'steal', 'unbeatable', 'fair price', 'budget', 'affordable'],
    negative: ['expensive', 'overpriced'],
  },
];

export async function analyzeProductReviews(product, approvedReviews = []) {
  const count = approvedReviews.length;
  if (count === 0) {
    return {
      sufficient: false,
      reviewCount: 0,
      averageRating: 0,
      message: 'No approved customer reviews yet. Be the first verified buyer to share feedback.',
      pros: [],
      cons: [],
      appreciatedFeatures: [],
      considerations: [],
      sentiment: { positive: 0, neutral: 0, negative: 0 },
      source: 'deterministic',
    };
  }

  const dist = { positive: 0, neutral: 0, negative: 0 };
  let sum = 0;
  for (const r of approvedReviews) {
    sum += r.rating;
    if (r.rating >= 4) dist.positive += 1;
    else if (r.rating === 3) dist.neutral += 1;
    else dist.negative += 1;
  }
  const avg = Number((sum / count).toFixed(1));

  if (count < 2) {
    return {
      sufficient: false,
      reviewCount: count,
      averageRating: avg,
      message: `Only ${count} approved review exists so far — insufficient data for a reliable AI pattern summary. Read the review below directly.`,
      pros: [],
      cons: [],
      appreciatedFeatures: [],
      considerations: ['More verified customer reviews are needed to identify recurring patterns.'],
      sentiment: dist,
      source: 'deterministic',
    };
  }

  // Deterministic sentence & aspect mining strictly from stored reviews
  const aspectCounts = {};
  const prosSet = new Set();
  const consSet = new Set();

  for (const r of approvedReviews) {
    const full = `${r.title}. ${r.comment}`;
    const sentences = full.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 10);

    for (const rule of ASPECT_RULES) {
      const lower = full.toLowerCase();
      if (!aspectCounts[rule.key]) {
        aspectCounts[rule.key] = { label: rule.label, pos: 0, neg: 0 };
      }
      if (rule.positive.some((kw) => lower.includes(kw))) aspectCounts[rule.key].pos += 1;
      if (rule.negative.some((kw) => lower.includes(kw))) aspectCounts[rule.key].neg += 1;
    }

    for (const s of sentences) {
      const sl = s.toLowerCase();
      const isCaveat = /\b(however|though|but|downside|slightly|average|could be|would love|only tilts|loud|warm|heavy|short|stiff)\b/.test(sl);
      if (isCaveat && s.length <= 140) {
        consSet.add(s);
      } else if (r.rating >= 4 && s.length <= 125 && prosSet.size < 4) {
        prosSet.add(s);
      }
    }
  }

  const appreciatedFeatures = Object.values(aspectCounts)
    .filter((a) => a.pos > 0)
    .sort((a, b) => b.pos - a.pos)
    .slice(0, 4)
    .map((a) => `${a.label} (${a.pos}/${count} reviews mention positively)`);

  const considerations = Object.values(aspectCounts)
    .filter((a) => a.neg > 0)
    .sort((a, b) => b.neg - a.neg)
    .slice(0, 3)
    .map((a) => `Watch out for: ${a.label.toLowerCase()} (${a.neg}/${count} reviews note trade-offs)`);

  const base = {
    sufficient: true,
    reviewCount: count,
    averageRating: avg,
    message: `Based strictly on ${count} approved customer review(s) averaging ${avg}/5.`,
    pros: Array.from(prosSet).slice(0, 4),
    cons: Array.from(consSet).slice(0, 3),
    appreciatedFeatures,
    considerations:
      considerations.length > 0
        ? considerations
        : ['No major recurring defects appear in the current approved reviews.'],
    sentiment: dist,
    source: 'deterministic',
  };

  // Optional LLM refinement grounded strictly in the provided review text
  const llmSummary = await generateText({
    json: true,
    system:
      'Summarize ONLY the supplied customer reviews in JSON: {"pros":[string],"cons":[string],"considerations":[string]}. Never invent facts, ratings, or issues not present in the reviews.',
    prompt: `Product: ${product.name}\nReviews:\n${approvedReviews
      .map((r) => `- [${r.rating}/5] ${r.title}: ${r.comment}`)
      .join('\n')}`,
  });

  if (llmSummary && Array.isArray(llmSummary.pros)) {
    return {
      ...base,
      pros: llmSummary.pros.slice(0, 4),
      cons: Array.isArray(llmSummary.cons) ? llmSummary.cons.slice(0, 3) : base.cons,
      considerations: Array.isArray(llmSummary.considerations)
        ? llmSummary.considerations.slice(0, 3)
        : base.considerations,
      source: 'llm-grounded',
    };
  }

  return base;
}
