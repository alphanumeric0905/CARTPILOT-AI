import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  GitCompare,
  Heart,
  PlayCircle,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Truck,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { categoryLabel, formatDate, formatINR, formatSpecValue, humanSpecKey } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import FitScoreCard from '../components/FitScoreCard.jsx';
import SmartImage from '../components/SmartImage.jsx';
import { LoadingState } from '../components/EmptyState.jsx';

export default function ProductDetailPage() {
  const { id } = useParams();
  const { isAuthenticated } = useAuth();
  const {
    addToCart,
    wishlistIds,
    toggleWishlist,
    compareIds,
    toggleCompare,
    openAssistant,
    setAssistantContext,
    addToast,
  } = useStore();

  const [detail, setDetail] = useState(null);
  const [reviewData, setReviewData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState(0);
  const [qty, setQty] = useState(1);

  // Single-product Requirement Fit Score checker
  const [fitGoal, setFitGoal] = useState('Programming laptop under ₹60,000 with 16GB RAM and lightweight design');
  const [fitResult, setFitResult] = useState(null);

  // Review submission
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revBusy, setRevBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [prodRes, revRes] = await Promise.all([
        api.get(`/api/products/${id}`),
        api.get(`/api/reviews/product/${id}`),
      ]);
      setDetail(prodRes);
      setReviewData(revRes);
      setActiveImg(0);
      setQty(1);
      setFitResult(null);
      setAssistantContext((prev) => ({
        ...prev,
        currentProductId: prodRes.product.id,
        currentProductName: prodRes.product.name,
      }));
      if (prodRes.product.category !== 'laptops') {
        setFitGoal(`Best ${prodRes.product.category} for work from home under ₹${prodRes.product.price + 5000}`);
      }
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    return () => {
      setAssistantContext((prev) => ({ ...prev, currentProductId: null, currentProductName: null }));
    };
  }, [id]);

  const checkFit = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post(`/api/products/${id}/fit-score`, { goal: fitGoal });
      setFitResult(res.fit);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      addToast('Please sign in to submit a review.', 'warning');
      return;
    }
    setRevBusy(true);
    try {
      const res = await api.post(`/api/reviews/product/${id}`, {
        rating: revRating,
        title: revTitle,
        comment: revComment,
      });
      addToast(res.message, 'success');
      setRevTitle('');
      setRevComment('');
      const revRes = await api.get(`/api/reviews/product/${id}`);
      setReviewData(revRes);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setRevBusy(false);
    }
  };

  if (loading) return <LoadingState message="Loading product details…" />;
  if (!detail?.product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h2 className="font-display text-2xl font-bold text-ink-900">Product not found</h2>
        <Link to="/products" className="btn-primary mt-4">Back to Catalogue</Link>
      </div>
    );
  }

  const p = detail.product;
  const isWished = wishlistIds.includes(p.id);
  const isCompared = compareIds.includes(p.id);
  const intel = reviewData?.intelligence;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav className="mb-6 flex items-center gap-2 text-xs text-ink-500">
        <Link to="/" className="hover:text-brand-600">Home</Link>
        <span>/</span>
        <Link to={`/products?category=${p.category}`} className="hover:text-brand-600">
          {categoryLabel(p.category)}
        </Link>
        <span>/</span>
        <span className="truncate font-medium text-ink-800">{p.name}</span>
      </nav>

      {/* Main Product Panel */}
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Gallery */}
        <div className="space-y-3">
          <div className="card overflow-hidden bg-white">
            <SmartImage
              src={p.images?.[activeImg] || p.images?.[0]}
              fallbackId={p.id}
              alt={p.name}
              loading="eager"
              className={`aspect-[4/3] w-full ${p.source ? 'object-contain p-4' : 'object-cover'}`}
            />
          </div>
          {p.images?.length > 1 && (
            <div className="flex gap-3">
              {p.images.map((img, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveImg(i)}
                  className={`overflow-hidden rounded-xl border-2 transition ${
                    activeImg === i ? 'border-brand-600' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <SmartImage src={img} fallbackId={p.id} alt={`View ${i + 1}`} className="h-16 w-24 bg-white object-contain p-0.5" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info & Actions */}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge bg-brand-50 text-brand-700">{p.brand}</span>
            <span className="badge bg-ink-100 text-ink-600">{p.subcategory || categoryLabel(p.category)}</span>
            {p.stock > 0 ? (
              <span className="badge bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> In stock ({p.stock} available)
              </span>
            ) : (
              <span className="badge bg-rose-50 text-rose-700">Out of stock</span>
            )}
          </div>

          <h1 className="mt-3 font-display text-2xl font-extrabold text-ink-950 sm:text-3xl">
            {p.name}
          </h1>

          {/* Rating */}
          <div className="mt-3 flex items-center gap-3 text-sm">
            {p.reviewCount > 0 ? (
              <>
                <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 font-bold text-amber-800">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {p.rating} / 5
                </span>
                <a href="#reviews" className="text-xs font-medium text-ink-500 hover:text-brand-600">
                  {p.reviewCount} approved customer review{p.reviewCount !== 1 ? 's' : ''}
                </a>
              </>
            ) : (
              <span className="text-xs text-ink-400">No approved reviews yet</span>
            )}
          </div>

          {/* Pricing */}
          <div className="mt-5 rounded-2xl border border-ink-200 bg-white p-4">
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="font-display text-3xl font-extrabold text-ink-950 tabular-nums">
                {formatINR(p.price)}
              </span>
              {p.mrp > p.price && (
                <>
                  <span className="text-base text-ink-400 line-through tabular-nums">{formatINR(p.mrp)}</span>
                  <span className="badge bg-emerald-600 text-white">{p.discountPercent}% OFF</span>
                </>
              )}
            </div>
            <div className="mt-1 text-xs text-ink-500">
              Inclusive of 18% GST · Free delivery on orders above ₹999
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-ink-600">{p.description}</p>

          {/* Key Highlights */}
          {p.highlights?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {p.highlights.map((h) => (
                <span key={h} className="inline-flex items-center gap-1 rounded-lg bg-ink-100 px-2.5 py-1 text-xs font-semibold text-ink-700">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  {h}
                </span>
              ))}
            </div>
          )}

          {/* Purchase Controls */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <div className="flex items-center rounded-xl border border-ink-200 bg-white">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-3 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50"
              >
                −
              </button>
              <span className="min-w-[36px] text-center text-sm font-bold tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, p.stock), q + 1))}
                className="px-3 py-2.5 text-sm font-bold text-ink-600 hover:bg-ink-50"
              >
                +
              </button>
            </div>

            <button
              type="button"
              disabled={p.stock <= 0}
              onClick={() => addToCart(p.id, qty, p.brand)}
              className="btn-primary flex-1 py-3"
            >
              <ShoppingCart className="h-4 w-4" />
              {p.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
            </button>

            <button
              type="button"
              onClick={() => toggleWishlist(p.id, p.brand)}
              className={`btn-secondary p-3 ${isWished ? 'border-rose-300 bg-rose-50 text-rose-600' : ''}`}
              title="Wishlist"
            >
              <Heart className="h-4 w-4" fill={isWished ? 'currentColor' : 'none'} />
            </button>

            <button
              type="button"
              onClick={() => toggleCompare(p.id, p.brand)}
              className={`btn-secondary p-3 ${isCompared ? 'border-brand-400 bg-brand-50 text-brand-600' : ''}`}
              title="Compare"
            >
              <GitCompare className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {p.videoUrl && (
              <a
                href={p.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary border-rose-200 bg-rose-50 text-xs text-rose-700 hover:bg-rose-100"
              >
                <PlayCircle className="h-4 w-4 text-rose-600" />
                Watch Video &amp; Review on YouTube
                <ExternalLink className="h-3 w-3 opacity-70" />
              </a>
            )}
            <button
              type="button"
              onClick={() =>
                openAssistant({
                  currentProductId: p.id,
                  currentProductName: p.name,
                })
              }
              className="btn-secondary text-xs"
            >
              <Sparkles className="h-3.5 w-3.5 text-brand-600" />
              Ask AI if this fits my setup
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-ink-100 px-3 py-2 text-xs text-ink-600">
              <Truck className="h-3.5 w-3.5" /> Dispatches within 24 hrs
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-ink-100 px-3 py-2 text-xs text-ink-600">
              <ShieldCheck className="h-3.5 w-3.5" /> Quality Assured
            </div>
          </div>

          {/* Interactive Requirement Fit Score Checker */}
          <div className="card mt-6 p-4">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-900">
              <Sparkles className="h-4 w-4 text-brand-600" /> Check Smart Requirement Fit Score
            </h3>
            <form onSubmit={checkFit} className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={fitGoal}
                onChange={(e) => setFitGoal(e.target.value)}
                placeholder="Enter your requirement & budget…"
                className="input-field py-2 text-xs"
              />
              <button type="submit" className="btn-dark shrink-0 px-4 py-2 text-xs">
                Score It
              </button>
            </form>
            {fitResult && (
              <div className="mt-3">
                <FitScoreCard fit={fitResult} title={`Fit Score for Your Goal`} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Product Overview, Video Card & Technical Specifications */}
      <section className="mt-12 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="card p-6">
          <h2 className="font-display text-xl font-bold text-ink-900">
            Detailed Specifications &amp; Overview
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">{p.description}</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {Object.entries(p.specs || {})
              .filter(([k]) => !['cpuTier', 'gpuTier', 'maxResolutionTier'].includes(k))
              .map(([k, v]) => (
                <div key={k} className="rounded-xl border border-ink-100 bg-ink-50 px-4 py-3">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                    {humanSpecKey(k)}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-ink-900">
                    {formatSpecValue(k, v)}
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Dedicated Product Video / YouTube Demo Card */}
        <div className="card flex flex-col justify-between overflow-hidden bg-ink-950 p-6 text-white">
          <div>
            <span className="badge bg-rose-500/20 text-rose-300">
              <PlayCircle className="h-3.5 w-3.5" /> Product Video
            </span>
            <h3 className="mt-3 font-display text-lg font-bold">
              See {p.brand} in Action
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-300">
              Watch hands-on unboxing, real-world usage tests, and detailed reviews for{' '}
              <span className="font-semibold text-white">{p.name}</span> on YouTube before you buy.
            </p>
            <div className="relative mt-4 overflow-hidden rounded-2xl border border-white/10 bg-white/5">
              <SmartImage
                src={p.images?.[0]}
                fallbackId={p.id}
                alt={p.name}
                className="aspect-video w-full object-contain p-3 opacity-80"
              />
              <a
                href={p.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="absolute inset-0 flex items-center justify-center bg-black/35 transition hover:bg-black/45"
                title="Watch review on YouTube"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-xl transition hover:scale-110">
                  <PlayCircle className="h-8 w-8" />
                </div>
              </a>
            </div>
          </div>
          {p.videoUrl && (
            <a
              href={p.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-xs font-bold text-white transition hover:bg-rose-500"
            >
              <PlayCircle className="h-4 w-4" />
              Watch Review &amp; Demo on YouTube
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </section>

      {/* Customer Reviews + AI Review Intelligence */}
      <section id="reviews" className="mt-12 grid gap-8 lg:grid-cols-[1fr_1.5fr]">
        <div className="space-y-5">
          {/* AI Review Intelligence Box */}
          <div className="card border-brand-200 bg-gradient-to-br from-brand-50/60 via-white to-cyan-50/40 p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-brand-600" />
              <h3 className="font-display text-base font-bold text-ink-900">AI Review Intelligence</h3>
            </div>
            <p className="mt-1 text-xs text-ink-600">{intel?.message}</p>

            {intel?.sufficient ? (
              <div className="mt-4 space-y-3 text-xs">
                {intel.pros?.length > 0 && (
                  <div>
                    <div className="mb-1 flex items-center gap-1 font-bold text-emerald-700">
                      <ThumbsUp className="h-3.5 w-3.5" /> Common Advantages
                    </div>
                    <ul className="space-y-1 text-ink-700">
                      {intel.pros.map((x, i) => (
                        <li key={i}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {intel.cons?.length > 0 && (
                  <div>
                    <div className="mb-1 flex items-center gap-1 font-bold text-amber-700">
                      <ThumbsDown className="h-3.5 w-3.5" /> Trade-offs &amp; Complaints
                    </div>
                    <ul className="space-y-1 text-ink-700">
                      {intel.cons.map((x, i) => (
                        <li key={i}>• {x}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {intel.appreciatedFeatures?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {intel.appreciatedFeatures.map((f, i) => (
                      <span key={i} className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-medium text-ink-700 shadow-sm">
                        {f}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>AI Review Intelligence never fabricates reviews or sentiment statistics when data is insufficient.</span>
              </div>
            )}
          </div>

          {/* Submit Review Form */}
          <form onSubmit={submitReview} className="card p-5">
            <h3 className="font-display text-base font-bold text-ink-900">Write a Customer Review</h3>
            <p className="mt-0.5 text-xs text-ink-500">
              Submitted reviews appear in public averages after admin moderation.
            </p>
            <div className="mt-3 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRevRating(star)}
                  className="p-0.5"
                >
                  <Star
                    className={`h-6 w-6 transition ${
                      star <= revRating ? 'fill-amber-400 text-amber-400' : 'text-ink-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-xs font-semibold text-ink-600">{revRating}/5</span>
            </div>
            <input
              type="text"
              required
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              placeholder="Headline (e.g. Great coding performance)"
              className="input-field mt-3 text-xs"
            />
            <textarea
              required
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share real pros, cons, and usage experience…"
              className="input-field mt-2.5 text-xs"
            />
            <button type="submit" disabled={revBusy} className="btn-dark mt-3 w-full text-xs">
              {revBusy ? 'Submitting…' : isAuthenticated ? 'Submit Review' : 'Sign In to Review'}
            </button>
          </form>
        </div>

        {/* Review list */}
        <div className="space-y-4">
          <h3 className="font-display text-xl font-bold text-ink-900">
            Customer Reviews ({reviewData?.stats?.count || 0})
          </h3>
          {(reviewData?.reviews || []).length === 0 ? (
            <div className="card p-8 text-center text-sm text-ink-500">
              No reviews yet. Share your experience with this product!
            </div>
          ) : (
            reviewData.reviews.map((r) => (
              <div key={r.id} className="card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`h-4 w-4 ${
                            n <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-ink-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-sm font-bold text-ink-900">{r.title}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    {r.status !== 'approved' && (
                      <span className="badge bg-amber-100 text-amber-800">Pending Approval</span>
                    )}
                    {r.verifiedPurchase && (
                      <span className="badge bg-emerald-50 text-emerald-700">Verified Buyer</span>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{r.comment}</p>
                <div className="mt-3 text-xs text-ink-400">
                  By <span className="font-semibold text-ink-600">{r.userName}</span> · {formatDate(r.createdAt)}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Related & Complementary */}
      {detail.related?.length > 0 && (
        <section className="mt-14">
          <h2 className="font-display text-xl font-bold text-ink-900">Related Products</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {detail.related.map((rp) => (
              <ProductCard key={rp.id} product={rp} />
            ))}
          </div>
        </section>
      )}
      {detail.complementary?.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold text-ink-900">Complete Your Setup</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {detail.complementary.map((cp) => (
              <ProductCard key={cp.id} product={cp} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
