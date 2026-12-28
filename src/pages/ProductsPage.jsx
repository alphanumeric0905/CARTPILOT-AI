import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Camera, Filter, Mic, Search, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { categoryLabel } from '../lib/format.js';
import { useStore } from '../context/StoreContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { EmptyState, LoadingState } from '../components/EmptyState.jsx';

export default function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { openVoice } = useStore();

  const [facets, setFacets] = useState({ categories: [], brands: [], priceRange: { min: 0, max: 150000 } });
  const [data, setData] = useState({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } });
  const [loading, setLoading] = useState(true);
  const [mobileFilters, setMobileFilters] = useState(false);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || 'all';
  const brand = searchParams.get('brand') || 'all';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const minRating = searchParams.get('minRating') || '';
  const inStock = searchParams.get('inStock') === 'true';
  const wireless = searchParams.get('wireless') === 'true';
  const ramGb = searchParams.get('ramGb') || '';
  const sort = searchParams.get('sort') || 'popular';
  const page = Number(searchParams.get('page') || 1);

  const [localQ, setLocalQ] = useState(q);
  useEffect(() => setLocalQ(q), [q]);

  useEffect(() => {
    api.get('/api/products/meta/facets').then(setFacets).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category && category !== 'all') params.set('category', category);
    if (brand && brand !== 'all') params.set('brand', brand);
    if (minPrice) params.set('minPrice', minPrice);
    if (maxPrice) params.set('maxPrice', maxPrice);
    if (minRating) params.set('minRating', minRating);
    if (inStock) params.set('inStock', 'true');
    if (wireless) params.set('wireless', 'true');
    if (ramGb) params.set('ramGb', ramGb);
    params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '12');

    api
      .get(`/api/products?${params.toString()}`)
      .then((res) => setData(res))
      .catch(() => setData({ items: [], pagination: { page: 1, total: 0, totalPages: 1 } }))
      .finally(() => setLoading(false));
  }, [q, category, brand, minPrice, maxPrice, minRating, inStock, wireless, ramGb, sort, page]);

  const updateParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val === '' || val === 'all' || val === false || val === null) next.delete(key);
    else next.set(key, String(val));
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchParams({});
    setLocalQ('');
  };

  const FilterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-ink-900">
          <Filter className="h-4 w-4 text-brand-600" /> Filters
        </h3>
        <button type="button" onClick={resetFilters} className="text-xs font-semibold text-brand-600 hover:underline">
          Reset all
        </button>
      </div>

      {/* Category */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-500">Category</div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => updateParam('category', 'all')}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium ${
              category === 'all' ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-600 hover:bg-ink-100'
            }`}
          >
            <span>All Categories</span>
            <span className="text-ink-400">{facets.totalProducts || 0}</span>
          </button>
          {facets.categories.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => updateParam('category', c.slug)}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                category === c.slug ? 'bg-brand-50 font-semibold text-brand-700' : 'text-ink-600 hover:bg-ink-100'
              }`}
            >
              <span>{categoryLabel(c.slug)}</span>
              <span className="text-ink-400">{c.count}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Brand */}
      <div>
        <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-ink-500">Brand</label>
        <select
          value={brand}
          onChange={(e) => updateParam('brand', e.target.value)}
          className="input-field py-2 text-xs"
        >
          <option value="all">All Brands</option>
          {facets.brands.map((b) => (
            <option key={b} value={b}>{b}</option>
          ))}
        </select>
      </div>

      {/* Price */}
      <div>
        <div className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-500">Price Range (₹)</div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            placeholder="Min"
            value={minPrice}
            onChange={(e) => updateParam('minPrice', e.target.value)}
            className="input-field py-1.5 text-xs"
          />
          <input
            type="number"
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => updateParam('maxPrice', e.target.value)}
            className="input-field py-1.5 text-xs"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[5000, 15000, 35000, 65000].map((cap) => (
            <button
              key={cap}
              type="button"
              onClick={() => updateParam('maxPrice', cap)}
              className="rounded-md bg-ink-100 px-2 py-0.5 text-[11px] font-medium text-ink-600 hover:bg-brand-50 hover:text-brand-700"
            >
              ≤ ₹{cap / 1000}k
            </button>
          ))}
        </div>
      </div>

      {/* Specs & Rating */}
      <div className="space-y-2.5">
        <div className="text-xs font-bold uppercase tracking-wide text-ink-500">Specifications</div>
        <select
          value={ramGb}
          onChange={(e) => updateParam('ramGb', e.target.value)}
          className="input-field py-2 text-xs"
        >
          <option value="">Any RAM (Laptops)</option>
          <option value="8">8 GB+ RAM</option>
          <option value="16">16 GB+ RAM</option>
          <option value="32">32 GB+ RAM</option>
        </select>
        <select
          value={minRating}
          onChange={(e) => updateParam('minRating', e.target.value)}
          className="input-field py-2 text-xs"
        >
          <option value="">Any Rating</option>
          <option value="4">4.0★ &amp; above</option>
          <option value="4.5">4.5★ &amp; above</option>
        </select>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-700">
          <input
            type="checkbox"
            checked={wireless}
            onChange={(e) => updateParam('wireless', e.target.checked)}
            className="rounded border-ink-300 text-brand-600 focus:ring-brand-500"
          />
          Wireless only
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-700">
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => updateParam('inStock', e.target.checked)}
            className="rounded border-ink-300 text-brand-600 focus:ring-brand-500"
          />
          In stock only
        </label>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header + inline goal banner */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-ink-900">
            {category !== 'all' ? categoryLabel(category) : 'Product Catalogue'}
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            {data.pagination.total} product{data.pagination.total !== 1 ? 's' : ''} matched
            {q ? ` for “${q}”` : ''}
          </p>
        </div>

        <Link
          to={`/mission${q ? `?goal=${encodeURIComponent(q)}` : ''}`}
          className="inline-flex items-center gap-2 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
        >
          <Sparkles className="h-4 w-4" />
          Have a goal &amp; budget? Switch to AI Mission Mode →
        </Link>
      </div>

      {/* Search & sort toolbar */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParam('q', localQ.trim());
          }}
          className="relative flex-1 min-w-[240px]"
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            type="text"
            value={localQ}
            onChange={(e) => setLocalQ(e.target.value)}
            placeholder="Search name, brand, spec, or usage…"
            className="input-field pl-10 pr-24"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-1">
            {localQ && (
              <button
                type="button"
                onClick={() => {
                  setLocalQ('');
                  updateParam('q', '');
                }}
                className="p-1 text-ink-400 hover:text-ink-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => openVoice('search')}
              className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-50 hover:text-brand-600"
              title="Voice search"
            >
              <Mic className="h-4 w-4" />
            </button>
            <Link
              to="/visual-search"
              className="rounded-lg p-1.5 text-ink-500 hover:bg-brand-50 hover:text-brand-600"
              title="Image search"
            >
              <Camera className="h-4 w-4" />
            </Link>
          </div>
        </form>

        <button
          type="button"
          onClick={() => setMobileFilters(true)}
          className="btn-secondary py-2.5 text-xs lg:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" /> Filters
        </button>

        <select
          value={sort}
          onChange={(e) => updateParam('sort', e.target.value)}
          className="input-field w-auto py-2.5 text-xs font-semibold"
        >
          <option value="popular">Sort: Popularity</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="rating">Customer Rating</option>
          <option value="discount">Biggest Discount</option>
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
        {/* Desktop sidebar */}
        <aside className="hidden lg:block">
          <div className="card sticky top-28 p-5">{FilterPanel}</div>
        </aside>

        {/* Product Grid */}
        <div>
          {loading ? (
            <LoadingState message="Searching CartPilot catalogue…" />
          ) : data.items.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No matching products found"
              description="Try clearing a filter or describe your full goal in AI Mission Mode so we can suggest alternatives."
              action={
                <div className="flex gap-2">
                  <button type="button" onClick={resetFilters} className="btn-secondary">
                    Reset Filters
                  </button>
                  <Link to="/mission" className="btn-primary">
                    Open Mission Mode
                  </Link>
                </div>
              }
            />
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {data.items.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {/* Pagination */}
              {data.pagination.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateParam('page', page - 1)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Previous
                  </button>
                  <span className="px-3 text-xs font-semibold text-ink-600">
                    Page {data.pagination.page} of {data.pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= data.pagination.totalPages}
                    onClick={() => updateParam('page', page + 1)}
                    className="btn-secondary px-3 py-1.5 text-xs"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile filter drawer */}
      {mobileFilters && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div className="fixed inset-0 bg-ink-950/40" onClick={() => setMobileFilters(false)} />
          <div className="relative z-10 h-full w-80 overflow-y-auto bg-white p-5 shadow-elevated">
            <div className="mb-4 flex justify-end">
              <button type="button" onClick={() => setMobileFilters(false)} className="rounded-lg p-1 hover:bg-ink-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
