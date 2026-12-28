import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Camera,
  ChevronDown,
  Compass,
  Heart,
  Menu,
  Mic,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';

export default function Navbar() {
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cartCount, wishlistIds, openAssistant, openVoice } = useStore();
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenu, setAccountMenu] = useState(false);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      navigate('/products');
      return;
    }
    // Smart routing: natural language goals with budget/setup keywords go to Mission Mode suggestion via search
    navigate(`/products?q=${encodeURIComponent(q)}`);
    setMobileOpen(false);
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition ${
      isActive ? 'text-brand-600' : 'text-ink-600 hover:text-ink-900'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-ink-200/80 bg-white/90 backdrop-blur-md">
      {/* Slim announcement bar */}
      <div className="bg-ink-950 px-4 py-1.5 text-center text-[11px] font-medium text-ink-200">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3 w-3 text-cyan-400" />
          Shop by Goal, Not by Keywords — Try coupons{' '}
          <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">PILOT10</code> or{' '}
          <code className="rounded bg-white/10 px-1.5 py-0.5 text-white">SETUP500</code> · Free shipping above ₹999
        </span>
      </div>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-cyan-500 text-white shadow-sm">
            <Compass className="h-5 w-5" />
          </div>
          <div className="leading-none">
            <div className="font-display text-lg font-extrabold tracking-tight text-ink-900">
              CartPilot <span className="text-brand-600">AI</span>
            </div>
            <div className="hidden text-[10px] font-medium text-ink-500 sm:block">
              Goal-to-Basket Commerce
            </div>
          </div>
        </Link>

        {/* Unified search with voice & visual search buttons */}
        <form onSubmit={handleSearch} className="relative hidden flex-1 max-w-xl md:flex">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search laptops, monitors, keyboards or goals..."
            className="w-full rounded-xl border border-ink-200 bg-ink-50 py-2 pl-10 pr-24 text-sm text-ink-900 placeholder:text-ink-400 transition focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/10"
          />
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
            <button
              type="button"
              onClick={() => openVoice('search')}
              title="Voice Shopping Search"
              className="rounded-lg p-1.5 text-ink-500 transition hover:bg-brand-50 hover:text-brand-600"
            >
              <Mic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/visual-search')}
              title="Image-Based Visual Search"
              className="rounded-lg p-1.5 text-ink-500 transition hover:bg-brand-50 hover:text-brand-600"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Primary nav */}
        <nav className="hidden items-center gap-5 lg:flex">
          <NavLink to="/products" className={navLinkClass}>
            Catalogue
          </NavLink>
          <NavLink
            to="/mission"
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                isActive
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'bg-brand-50 text-brand-700 hover:bg-brand-100'
              }`
            }
          >
            <Sparkles className="h-3.5 w-3.5" />
            Mission Mode
          </NavLink>
          <NavLink to="/missions" className={navLinkClass}>
            Saved
          </NavLink>
          <NavLink to="/compare" className={navLinkClass}>
            Compare
          </NavLink>
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openAssistant({})}
            className="hidden items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-3 py-2 text-xs font-semibold text-ink-800 transition hover:border-brand-300 hover:text-brand-700 sm:inline-flex"
            title="Open AI Shopping Assistant"
          >
            <Sparkles className="h-3.5 w-3.5 text-brand-600" />
            Assistant
          </button>

          <Link
            to="/account?tab=wishlist"
            className="relative rounded-xl p-2 text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
            title="Wishlist"
          >
            <Heart className="h-5 w-5" />
            {wishlistIds.length > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {wishlistIds.length}
              </span>
            )}
          </Link>

          <Link
            to="/cart"
            className="relative rounded-xl p-2 text-ink-600 transition hover:bg-ink-100 hover:text-ink-900"
            title="Shopping Cart"
          >
            <ShoppingCart className="h-5 w-5" />
            {cartCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Account */}
          {isAuthenticated ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenu((o) => !o)}
                className="flex items-center gap-1.5 rounded-xl border border-ink-200 bg-white px-2.5 py-1.5 text-sm font-medium text-ink-800 transition hover:bg-ink-50"
              >
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                  {user?.name?.[0]?.toUpperCase() || 'U'}
                </div>
                <span className="hidden max-w-[90px] truncate sm:inline">
                  {user?.name?.split(' ')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-ink-400" />
              </button>
              {accountMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setAccountMenu(false)} />
                  <div className="absolute right-0 z-20 mt-2 w-56 rounded-2xl border border-ink-200 bg-white p-1.5 shadow-elevated">
                    <div className="border-b border-ink-100 px-3 py-2">
                      <div className="truncate text-sm font-semibold text-ink-900">{user?.name}</div>
                      <div className="truncate text-xs text-ink-500">{user?.email}</div>
                    </div>
                    <Link
                      to="/account"
                      onClick={() => setAccountMenu(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                    >
                      <User className="h-4 w-4 text-ink-400" /> Account & Settings
                    </Link>
                    <Link
                      to="/orders"
                      onClick={() => setAccountMenu(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                    >
                      <ShoppingCart className="h-4 w-4 text-ink-400" /> My Orders
                    </Link>
                    <Link
                      to="/missions"
                      onClick={() => setAccountMenu(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                    >
                      <Compass className="h-4 w-4 text-ink-400" /> Saved Missions
                    </Link>
                    {isAdmin && (
                      <Link
                        to="/admin"
                        onClick={() => setAccountMenu(false)}
                        className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50"
                      >
                        <ShieldCheck className="h-4 w-4" /> Admin Dashboard
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenu(false);
                        logout();
                        navigate('/');
                      }}
                      className="mt-1 w-full rounded-xl px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
                    >
                      Sign Out
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <Link to="/auth" className="btn-dark px-3.5 py-2 text-xs">
              Sign In
            </Link>
          )}

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className="rounded-xl p-2 text-ink-600 hover:bg-ink-100 lg:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-ink-200 bg-white px-4 py-4 lg:hidden">
          <form onSubmit={handleSearch} className="relative mb-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products or goals..."
              className="input-field pl-9 pr-20"
            />
            <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-1">
              <button type="button" onClick={() => openVoice('search')} className="p-1.5 text-ink-500">
                <Mic className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  navigate('/visual-search');
                }}
                className="p-1.5 text-ink-500"
              >
                <Camera className="h-4 w-4" />
              </button>
            </div>
          </form>
          <div className="grid grid-cols-2 gap-2 text-sm font-medium">
            <Link to="/mission" onClick={() => setMobileOpen(false)} className="rounded-xl bg-brand-50 px-3 py-2.5 text-brand-700">
              ✨ Mission Mode
            </Link>
            <Link to="/products" onClick={() => setMobileOpen(false)} className="rounded-xl bg-ink-50 px-3 py-2.5 text-ink-800">
              Catalogue
            </Link>
            <Link to="/visual-search" onClick={() => setMobileOpen(false)} className="rounded-xl bg-ink-50 px-3 py-2.5 text-ink-800">
              Visual Search
            </Link>
            <Link to="/missions" onClick={() => setMobileOpen(false)} className="rounded-xl bg-ink-50 px-3 py-2.5 text-ink-800">
              Saved Missions
            </Link>
            <Link to="/compare" onClick={() => setMobileOpen(false)} className="rounded-xl bg-ink-50 px-3 py-2.5 text-ink-800">
              Compare
            </Link>
            <Link to="/orders" onClick={() => setMobileOpen(false)} className="rounded-xl bg-ink-50 px-3 py-2.5 text-ink-800">
              Orders
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
