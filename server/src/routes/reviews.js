import express from 'express';
import { enrichProduct, getDb, saveDb } from '../db.js';
import { optionalAuth, requireAuth } from '../utils/auth.js';
import { makeId, nowIso } from '../utils/ids.js';
import { analyzeProductReviews } from '../ai/reviewIntelligence.js';

const router = express.Router();

// Get approved reviews + author's own pending review + AI Review Intelligence
router.get('/product/:productId', optionalAuth, async (req, res) => {
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.productId);
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const approved = db.reviews
    .filter((r) => r.productId === product.id && r.status === 'approved')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const ownPending = req.user
    ? db.reviews.filter(
        (r) => r.productId === product.id && r.userId === req.user.id && r.status !== 'approved'
      )
    : [];

  const enriched = enrichProduct(product);
  const intelligence = await analyzeProductReviews(enriched, approved);

  res.json({
    stats: {
      average: enriched.rating,
      count: enriched.reviewCount,
      distribution: enriched.ratingDistribution,
    },
    reviews: [...ownPending, ...approved],
    intelligence,
  });
});

// Submit a genuine review (defaults to pending for admin moderation)
router.post('/product/:productId', requireAuth, (req, res) => {
  const { rating, title, comment } = req.body || {};
  const db = getDb();
  const product = db.products.find((p) => p.id === req.params.productId);
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const numRating = Math.round(Number(rating));
  if (!Number.isFinite(numRating) || numRating < 1 || numRating > 5) {
    return res.status(400).json({ error: 'Please select a star rating from 1 to 5.' });
  }
  if (!title || String(title).trim().length < 3) {
    return res.status(400).json({ error: 'Please enter a short review headline.' });
  }
  if (!comment || String(comment).trim().length < 10) {
    return res.status(400).json({ error: 'Please write at least 10 characters describing your experience.' });
  }

  const existing = db.reviews.find(
    (r) => r.productId === product.id && r.userId === req.user.id
  );
  if (existing) {
    return res.status(409).json({
      error: 'You have already reviewed this product. You can edit your existing review instead.',
    });
  }

  const hasPurchased = db.orders.some(
    (o) =>
      o.userId === req.user.id &&
      o.status !== 'cancelled' &&
      o.items.some((i) => i.productId === product.id)
  );

  const review = {
    id: makeId('rev'),
    productId: product.id,
    userId: req.user.id,
    userName: req.user.name,
    rating: numRating,
    title: String(title).trim().slice(0, 120),
    comment: String(comment).trim().slice(0, 1200),
    verifiedPurchase: hasPurchased,
    status: 'pending', // Admin approves in dashboard before public aggregate
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  db.reviews.unshift(review);
  saveDb();

  res.status(201).json({
    review,
    message:
      'Review submitted! It is visible to you now and will join public ratings once approved by an administrator.',
  });
});

// Edit own review
router.put('/:reviewId', requireAuth, (req, res) => {
  const db = getDb();
  const review = db.reviews.find((r) => r.id === req.params.reviewId);
  if (!review) return res.status(404).json({ error: 'Review not found.' });
  if (review.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'You can only edit your own reviews.' });
  }

  const { rating, title, comment } = req.body || {};
  if (rating !== undefined) {
    const n = Math.round(Number(rating));
    if (n >= 1 && n <= 5) review.rating = n;
  }
  if (typeof title === 'string' && title.trim().length >= 3) review.title = title.trim().slice(0, 120);
  if (typeof comment === 'string' && comment.trim().length >= 10) review.comment = comment.trim().slice(0, 1200);
  review.updatedAt = nowIso();
  if (req.user.role !== 'admin') review.status = 'pending';
  saveDb();

  res.json({ review, message: 'Review updated.' });
});

export default router;
