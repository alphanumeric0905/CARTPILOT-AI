import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatDateTime, formatINR } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import CompatibilityBadge from '../components/CompatibilityBadge.jsx';
import { EmptyState, LoadingState } from '../components/EmptyState.jsx';

export default function SavedMissionsPage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { bulkAddToCart, addToast } = useStore();

  const [missions, setMissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeDetail, setActiveDetail] = useState(null); // { mission, revalidation }
  const [editBudget, setEditBudget] = useState('');

  const loadMissions = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api.get('/api/missions/saved');
      setMissions(data.missions || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMissions();
  }, [isAuthenticated]);

  const openMission = async (id) => {
    try {
      const data = await api.get(`/api/missions/saved/${id}`);
      setActiveDetail(data);
      setEditBudget(String(data.mission.requirements?.maxBudget || ''));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteMission = async (id) => {
    try {
      await api.del(`/api/missions/saved/${id}`);
      setMissions((prev) => prev.filter((m) => m.id !== id));
      if (activeDetail?.mission?.id === id) setActiveDetail(null);
      addToast('Mission deleted', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const updateBudgetAndRegen = async () => {
    if (!activeDetail) return;
    const goal = activeDetail.mission.goalText;
    const trimmed = String(editBudget || '').trim();
    const numeric = Number(trimmed);
    const hasBudget = trimmed !== '' && Number.isFinite(numeric) && numeric >= 100;
    try {
      await api.put(`/api/missions/saved/${activeDetail.mission.id}`, {
        maxBudget: hasBudget ? numeric : null,
        budgetMode: hasBudget ? 'strict' : 'none',
      });
      addToast('Opening Mission Mode to regenerate', 'info');
      navigate(`/mission?goal=${encodeURIComponent(hasBudget ? `${goal} under ₹${numeric}` : goal)}`);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          icon={Bookmark}
          title="Sign in to view Saved Missions"
          description="Save shopping goals as immutable snapshots and revisit them later with automatic live price, stock, and compatibility revalidation."
          action={<Link to="/auth?next=/missions" className="btn-primary">Sign In</Link>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-ink-900">Saved Shopping Missions</h1>
          <p className="mt-1 text-sm text-ink-500">
            Original saved baskets are never silently modified. Reopening checks live prices, stock, and compatibility.
          </p>
        </div>
        <Link to="/mission" className="btn-primary text-xs">
          <Sparkles className="h-4 w-4" /> New Mission
        </Link>
      </div>

      {loading ? (
        <LoadingState message="Loading your saved missions…" />
      ) : missions.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved missions yet"
          description="Build a basket in AI Mission Mode and click “Save Mission Snapshot” to revisit it anytime."
          action={<Link to="/mission" className="btn-primary">Launch Mission Mode</Link>}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          {/* Mission list */}
          <div className="space-y-3">
            {missions.map((m) => (
              <div
                key={m.id}
                className={`card cursor-pointer p-4 transition ${
                  activeDetail?.mission?.id === m.id
                    ? 'border-brand-600 ring-2 ring-brand-500/20'
                    : 'hover:border-brand-300'
                }`}
                onClick={() => openMission(m.id)}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-display text-sm font-bold text-ink-900">{m.name}</div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteMission(m.id);
                    }}
                    className="rounded-lg p-1 text-ink-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-ink-500">{m.goalText}</p>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="font-bold text-brand-700 tabular-nums">
                    Snapshot: {formatINR(m.savedBasket?.total)}
                  </span>
                  <span className="text-[11px] text-ink-400">
                    {m.savedBasket?.items?.length || 0} items
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Detail + Live Revalidation */}
          <div>
            {!activeDetail ? (
              <div className="card flex h-64 flex-col items-center justify-center p-6 text-center text-sm text-ink-500">
                <RefreshCw className="h-7 w-7 text-brand-500" />
                <p className="mt-3 font-medium">
                  Select a saved mission on the left to compare its original snapshot against live prices &amp; stock.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-xl font-bold text-ink-900">
                        {activeDetail.mission.name}
                      </h2>
                      <p className="mt-1 text-xs text-ink-500">
                        Snapshot saved on {formatDateTime(activeDetail.mission.snapshotCreatedAt)} ·
                        Revalidated {formatDateTime(activeDetail.revalidation.checkedAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        value={editBudget}
                        onChange={(e) => setEditBudget(e.target.value)}
                        placeholder="No cap"
                        className="input-field w-28 py-1.5 text-xs font-bold tabular-nums"
                      />
                      <button type="button" onClick={updateBudgetAndRegen} className="btn-secondary py-1.5 text-xs">
                        <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 rounded-xl bg-ink-50 p-3 text-xs text-ink-700">
                    <strong>Original Goal:</strong> “{activeDetail.mission.goalText}”
                  </p>

                  {/* Live revalidation diff alert */}
                  <div
                    className={`mt-4 rounded-2xl border p-4 text-xs ${
                      activeDetail.revalidation.hasChanges
                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      {activeDetail.revalidation.hasChanges ? (
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                      {activeDetail.revalidation.hasChanges
                        ? `${activeDetail.revalidation.changes.length} live change(s) detected since snapshot`
                        : 'All prices and stock match your original snapshot!'}
                    </div>
                    {activeDetail.revalidation.changes?.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {activeDetail.revalidation.changes.map((ch, i) => (
                          <li key={i}>• {ch.message}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <CompatibilityBadge compatibility={activeDetail.revalidation.updatedBasket?.compatibility} />

                <div className="grid gap-4 md:grid-cols-2">
                  {/* Original immutable snapshot */}
                  <div className="card p-5">
                    <div className="flex items-center justify-between border-b border-ink-100 pb-2">
                      <h3 className="font-display text-sm font-bold text-ink-700">
                        Original Saved Snapshot (Immutable)
                      </h3>
                      <span className="font-display text-base font-extrabold text-ink-900 tabular-nums">
                        {formatINR(activeDetail.revalidation.originalTotal)}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5 text-xs">
                      {(activeDetail.mission.savedBasket?.items || []).map((it) => (
                        <div key={it.productId} className="flex items-center justify-between gap-2">
                          <span className="truncate text-ink-700">
                            {it.quantity}× {it.name}
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">{formatINR(it.lineTotal)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Updated live basket */}
                  <div className="card border-brand-200 p-5">
                    <div className="flex items-center justify-between border-b border-ink-100 pb-2">
                      <h3 className="font-display text-sm font-bold text-brand-700">
                        Updated Live Basket
                      </h3>
                      <span className="font-display text-base font-extrabold text-ink-950 tabular-nums">
                        {formatINR(activeDetail.revalidation.updatedTotal)}
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5 text-xs">
                      {(activeDetail.revalidation.updatedBasket?.items || []).map((it) => (
                        <div key={it.productId} className="flex items-center justify-between gap-2">
                          <span className="truncate text-ink-800">
                            {it.quantity}× {it.name}
                            {it.replacedFrom && (
                              <span className="ml-1 badge bg-brand-50 text-brand-700">Alt</span>
                            )}
                          </span>
                          <span className="shrink-0 font-bold tabular-nums">{formatINR(it.lineTotal)}</span>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await bulkAddToCart(
                          (activeDetail.revalidation.updatedBasket?.items || []).map((i) => ({
                            productId: i.productId,
                            quantity: i.quantity,
                          }))
                        );
                        if (ok) navigate('/cart');
                      }}
                      className="btn-primary mt-4 w-full py-2 text-xs"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" /> Add Updated Basket to Cart
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
