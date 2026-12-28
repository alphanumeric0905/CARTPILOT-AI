import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { GitCompare, ShoppingCart, Star, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { categoryLabel, formatINR, formatSpecValue, humanSpecKey } from '../lib/format.js';
import { useStore } from '../context/StoreContext.jsx';
import CompatibilityBadge from '../components/CompatibilityBadge.jsx';
import SmartImage from '../components/SmartImage.jsx';
import { EmptyState, LoadingState } from '../components/EmptyState.jsx';

export default function ComparePage() {
  const { compareIds, toggleCompare, clearCompare, addToCart } = useStore();
  const [data, setData] = useState({ products: [], compatibility: null });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!compareIds.length) {
      setData({ products: [], compatibility: null });
      return;
    }
    setLoading(true);
    api
      .get(`/api/products/compare/batch?ids=${encodeURIComponent(compareIds.join(','))}`)
      .then(setData)
      .catch(() => setData({ products: [], compatibility: null }))
      .finally(() => setLoading(false));
  }, [compareIds]);

  const products = data.products || [];
  const allSpecKeys = [
    ...new Set(
      products.flatMap((p) =>
        Object.keys(p.specs || {}).filter((k) => !['cpuTier', 'gpuTier', 'maxResolutionTier'].includes(k))
      )
    ),
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-ink-900">
            Compare Products &amp; Compatibility
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Side-by-side structured specifications and live compatibility verification across up to 4 items.
          </p>
        </div>
        {products.length > 0 && (
          <button type="button" onClick={clearCompare} className="btn-secondary text-xs text-rose-600">
            <Trash2 className="h-3.5 w-3.5" /> Clear All
          </button>
        )}
      </div>

      {loading ? (
        <LoadingState message="Analyzing specifications & compatibility…" />
      ) : products.length === 0 ? (
        <EmptyState
          icon={GitCompare}
          title="No products selected for comparison"
          description="Click the compare icon on any product card in the catalogue to compare specs and verify compatibility here."
          action={
            <Link to="/products" className="btn-primary">
              Browse Catalogue
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {products.length >= 2 && <CompatibilityBadge compatibility={data.compatibility} />}

          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-ink-200 bg-ink-50">
                  <th className="w-44 p-4 text-xs font-bold uppercase tracking-wide text-ink-500">
                    Attribute
                  </th>
                  {products.map((p) => (
                    <th key={p.id} className="p-4 align-top">
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => toggleCompare(p.id, p.brand)}
                          className="absolute right-0 top-0 rounded-lg bg-white p-1.5 text-ink-400 shadow-sm hover:text-rose-600"
                          title="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <SmartImage
                          src={p.images?.[0]}
                          fallbackId={p.id}
                          alt={p.name}
                          className="h-28 w-40 rounded-xl bg-white object-contain p-1 border border-ink-100"
                        />
                        <Link
                          to={`/products/${p.id}`}
                          className="mt-2.5 block line-clamp-2 text-sm font-bold text-ink-900 hover:text-brand-600"
                        >
                          {p.name}
                        </Link>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="font-display text-base font-extrabold text-ink-900 tabular-nums">
                            {formatINR(p.price)}
                          </span>
                          <span className="text-xs text-ink-500">{categoryLabel(p.category)}</span>
                        </div>
                        <button
                          type="button"
                          disabled={p.stock <= 0}
                          onClick={() => addToCart(p.id, 1, p.brand)}
                          className="btn-dark mt-3 w-full py-1.5 text-xs"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          {p.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                <tr>
                  <td className="bg-ink-50/50 p-3.5 text-xs font-semibold text-ink-600">Brand</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3.5 text-xs font-semibold text-brand-700">{p.brand}</td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-ink-50/50 p-3.5 text-xs font-semibold text-ink-600">Rating</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3.5 text-xs font-semibold text-ink-800">
                      {p.reviewCount > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                          {p.rating}/5 ({p.reviewCount})
                        </span>
                      ) : 'New'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="bg-ink-50/50 p-3.5 text-xs font-semibold text-ink-600">Stock</td>
                  {products.map((p) => (
                    <td key={p.id} className="p-3.5 text-xs font-semibold">
                      <span className={p.stock > 0 ? 'text-emerald-700' : 'text-rose-600'}>
                        {p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}
                      </span>
                    </td>
                  ))}
                </tr>
                {allSpecKeys.map((key) => (
                  <tr key={key}>
                    <td className="bg-ink-50/50 p-3.5 text-xs font-semibold text-ink-600">
                      {humanSpecKey(key)}
                    </td>
                    {products.map((p) => (
                      <td key={p.id} className="p-3.5 text-xs text-ink-700">
                        {formatSpecValue(key, p.specs?.[key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
