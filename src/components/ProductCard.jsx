import React from 'react';
import { Link } from 'react-router-dom';
import { GitCompare, Heart, ShoppingCart, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';
import { formatINR } from '../lib/format.js';
import SmartImage from './SmartImage.jsx';

export default function ProductCard({ product, badgeText, reason }) {
  const { addToCart, wishlistIds, toggleWishlist, compareIds, toggleCompare } = useStore();
  const isWished = wishlistIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const outOfStock = product.stock <= 0;

  return (
    <div className="card group flex flex-col overflow-hidden transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-soft">
      {/* Image area */}
      <div className="relative aspect-[4/3] overflow-hidden bg-white">
        <Link to={`/products/${product.id}`} className="block h-full w-full">
          <SmartImage
            src={product.images?.[0]}
            fallbackId={product.id}
            alt={product.name}
            loading="lazy"
            className={`h-full w-full transition duration-300 group-hover:scale-[1.04] ${
              product.source ? 'object-contain p-2' : 'object-cover'
            }`}
          />
        </Link>

        {/* Top badges */}
        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {product.discountPercent >= 10 && (
            <span className="badge bg-emerald-600 text-white shadow-sm">
              {product.discountPercent}% OFF
            </span>
          )}
          {badgeText && (
            <span className="badge bg-brand-600 text-white shadow-sm">{badgeText}</span>
          )}
          {outOfStock ? (
            <span className="badge bg-rose-600 text-white">Out of stock</span>
          ) : product.stock <= 5 ? (
            <span className="badge bg-amber-500 text-white">Only {product.stock} left</span>
          ) : null}
        </div>

        {/* Action icon buttons */}
        <div className="absolute right-2.5 top-2.5 flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => toggleWishlist(product.id, product.brand)}
            title={isWished ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`flex h-8 w-8 items-center justify-center rounded-full shadow-sm backdrop-blur transition ${
              isWished
                ? 'bg-rose-500 text-white'
                : 'bg-white/90 text-ink-600 hover:bg-white hover:text-rose-500'
            }`}
          >
            <Heart className="h-4 w-4" fill={isWished ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={() => toggleCompare(product.id, product.brand)}
            title={isCompared ? 'Remove from compare' : 'Add to compare'}
            className={`flex h-8 w-8 items-center justify-center rounded-full shadow-sm backdrop-blur transition ${
              isCompared
                ? 'bg-brand-600 text-white'
                : 'bg-white/90 text-ink-600 hover:bg-white hover:text-brand-600'
            }`}
          >
            <GitCompare className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-500">
          <span className="font-semibold uppercase tracking-wide text-brand-600">
            {product.brand}
          </span>
          {product.reviewCount > 0 ? (
            <span className="inline-flex items-center gap-1 font-semibold text-ink-700">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              {product.rating}
              <span className="font-normal text-ink-400">({product.reviewCount})</span>
            </span>
          ) : (
            <span className="text-ink-400">New arrival</span>
          )}
        </div>

        <Link
          to={`/products/${product.id}`}
          className="mt-1.5 line-clamp-2 text-sm font-semibold leading-snug text-ink-900 hover:text-brand-600"
        >
          {product.name}
        </Link>

        {/* Highlights chips */}
        {product.highlights?.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {product.highlights.slice(0, 2).map((h) => (
              <span
                key={h}
                className="rounded-md bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-600"
              >
                {h}
              </span>
            ))}
          </div>
        )}

        {reason && (
          <p className="mt-2 rounded-lg bg-brand-50/70 px-2.5 py-1.5 text-[11px] font-medium text-brand-800">
            {reason}
          </p>
        )}

        <div className="mt-auto pt-4">
          <div className="flex items-baseline gap-2">
            <span className="font-display text-lg font-bold text-ink-900 tabular-nums">
              {formatINR(product.price)}
            </span>
            {product.mrp > product.price && (
              <span className="text-xs text-ink-400 line-through tabular-nums">
                {formatINR(product.mrp)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToCart(product.id, 1, product.brand)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-ink-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-ink-200 disabled:text-ink-500"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {outOfStock ? 'Out of Stock' : 'Add to Cart'}
          </button>
        </div>
      </div>
    </div>
  );
}
