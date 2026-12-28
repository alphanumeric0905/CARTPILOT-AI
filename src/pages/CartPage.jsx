import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, ShoppingCart, Sparkles, Tag, Trash2 } from 'lucide-react';
import { formatINR } from '../lib/format.js';
import { useStore } from '../context/StoreContext.jsx';
import CompatibilityBadge from '../components/CompatibilityBadge.jsx';
import SmartImage from '../components/SmartImage.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

export default function CartPage() {
  const navigate = useNavigate();
  const {
    cart,
    couponCode,
    setCouponCode,
    refreshCart,
    updateCartQty,
    removeFromCart,
    saveForLater,
    removeSavedForLater,
    addToCart,
    openAssistant,
  } = useStore();
  const [couponInput, setCouponInput] = useState(couponCode || '');

  const items = cart.items || [];
  const totals = cart.totals || {};

  const applyCoupon = (e) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    setCouponCode(code);
    refreshCart(code);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-ink-900">Shopping Cart</h1>
          <p className="mt-1 text-sm text-ink-500">
            Live pricing, stock availability, and automatic hardware compatibility check.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={() => openAssistant({})}
            className="btn-secondary text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 text-brand-600" />
            Ask AI to review my cart
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={ShoppingCart}
          title="Your shopping cart is empty"
          description="Browse our product catalogue or let AI Mission Mode build a compatible, budget-optimized basket for you."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/mission" className="btn-primary">
                <Sparkles className="h-4 w-4" /> Launch Mission Mode
              </Link>
              <Link to="/products" className="btn-secondary">
                Browse Catalogue
              </Link>
            </div>
          }
        />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            {/* Compatibility report */}
            {items.length >= 2 && cart.compatibility && (
              <CompatibilityBadge compatibility={cart.compatibility} />
            )}

            {/* Line items */}
            <div className="card divide-y divide-ink-100">
              {items.map((item) => (
                <div key={item.productId} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <Link to={`/products/${item.productId}`} className="shrink-0">
                    <SmartImage
                      src={item.image}
                      fallbackId={item.productId}
                      alt={item.name}
                      className="h-24 w-32 rounded-xl bg-white object-contain p-1 border border-ink-100"
                    />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-brand-600">
                      {item.brand}
                    </div>
                    <Link
                      to={`/products/${item.productId}`}
                      className="mt-0.5 block text-sm font-bold text-ink-900 hover:text-brand-600"
                    >
                      {item.name}
                    </Link>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-display text-base font-bold text-ink-900 tabular-nums">
                        {formatINR(item.price)}
                      </span>
                      {item.mrp > item.price && (
                        <span className="text-xs text-ink-400 line-through tabular-nums">
                          {formatINR(item.mrp)}
                        </span>
                      )}
                      <span className="text-[11px] text-emerald-700">
                        {item.stock > 0 ? `${item.stock} in stock` : 'Out of stock'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <div className="flex items-center rounded-lg border border-ink-200 bg-ink-50">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                          className="px-2.5 py-1 text-sm font-bold text-ink-600 hover:bg-ink-100"
                        >
                          −
                        </button>
                        <span className="min-w-[28px] text-center text-xs font-bold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.stock}
                          onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                          className="px-2.5 py-1 text-sm font-bold text-ink-600 hover:bg-ink-100 disabled:opacity-40"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => saveForLater(item.productId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-ink-500 hover:text-brand-600"
                      >
                        <Bookmark className="h-3.5 w-3.5" /> Save for later
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  </div>
                  <div className="text-right font-display text-lg font-extrabold text-ink-900 tabular-nums">
                    {formatINR(item.lineTotal)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Order Summary */}
          <aside className="space-y-4">
            <div className="card sticky top-28 p-6">
              <h2 className="font-display text-lg font-bold text-ink-900">Order Summary</h2>

              {/* Coupon form */}
              <form onSubmit={applyCoupon} className="mt-4 flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value)}
                    placeholder="Coupon (PILOT10)"
                    className="input-field py-2 pl-8 text-xs uppercase"
                  />
                </div>
                <button type="submit" className="btn-secondary px-3 py-2 text-xs">Apply</button>
              </form>
              {totals.couponError && (
                <p className="mt-1.5 text-[11px] font-medium text-rose-600">{totals.couponError}</p>
              )}
              {totals.appliedCoupon && (
                <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                  ✓ {totals.appliedCoupon.code} applied (−{formatINR(totals.couponDiscount)})
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(cart.availableCoupons || []).map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      setCouponInput(c.code);
                      setCouponCode(c.code);
                      refreshCart(c.code);
                    }}
                    className="rounded-md bg-brand-50 px-2 py-0.5 text-[10px] font-bold text-brand-700 hover:bg-brand-100"
                  >
                    {c.code}
                  </button>
                ))}
              </div>

              <div className="mt-5 space-y-2.5 border-t border-ink-100 pt-4 text-sm">
                <div className="flex justify-between text-ink-600">
                  <span>MRP Total</span>
                  <span className="tabular-nums">{formatINR(totals.mrpSubtotal)}</span>
                </div>
                {totals.productSavings > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Product Discount</span>
                    <span className="tabular-nums">−{formatINR(totals.productSavings)}</span>
                  </div>
                )}
                {totals.couponDiscount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Coupon ({totals.appliedCoupon?.code})</span>
                    <span className="tabular-nums">−{formatINR(totals.couponDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-ink-600">
                  <span>Shipping</span>
                  <span className="font-semibold text-emerald-700">
                    {totals.shippingFee === 0 ? 'FREE' : formatINR(totals.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-ink-200 pt-3 font-display text-lg font-extrabold text-ink-950">
                  <span>Total</span>
                  <span className="tabular-nums">{formatINR(totals.total)}</span>
                </div>
                <div className="text-[11px] text-ink-400">
                  Includes {formatINR(totals.includedGst)} estimated GST (18%).
                </div>
                {totals.totalSavings > 0 && (
                  <div className="rounded-xl bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800">
                    You save {formatINR(totals.totalSavings)} on this order!
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate('/checkout')}
                className="btn-primary mt-5 w-full py-3"
              >
                Proceed to Checkout <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Saved for later */}
      {cart.savedForLater?.length > 0 && (
        <section className="mt-12">
          <h2 className="font-display text-xl font-bold text-ink-900">Saved for Later</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cart.savedForLater.map((p) => (
              <div key={p.id} className="card p-4">
                <img src={p.images?.[0]} alt={p.name} className="aspect-[4/3] w-full rounded-xl object-cover" />
                <div className="mt-2.5 line-clamp-1 text-sm font-semibold text-ink-900">{p.name}</div>
                <div className="mt-1 font-display text-base font-bold text-ink-900 tabular-nums">
                  {formatINR(p.price)}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => addToCart(p.id, 1, p.brand)}
                    className="btn-dark flex-1 py-1.5 text-xs"
                  >
                    Move to Cart
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSavedForLater(p.id)}
                    className="btn-secondary px-2.5 py-1.5 text-xs text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
