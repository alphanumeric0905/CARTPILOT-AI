import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Ban,
  Bookmark,
  Camera,
  CheckCircle2,
  Columns,
  HelpCircle,
  Lock,
  Mic,
  Plus,
  RefreshCw,
  Repeat2,
  ShoppingCart,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { CATEGORY_LABELS, categoryLabel, formatINR } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import CompatibilityBadge from '../components/CompatibilityBadge.jsx';
import FitScoreCard from '../components/FitScoreCard.jsx';
import SmartImage from '../components/SmartImage.jsx';
import { LoadingState } from '../components/EmptyState.jsx';

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS);

const QUICK_GOALS = [
  {
    label: 'WFH Setup (No Budget)',
    goal: 'Build a complete work-from-home setup.',
  },
  {
    label: 'Gaming + Explicit Picks',
    goal: 'I need a gaming monitor, mechanical keyboard and gaming mouse. Suggest anything else useful for a gaming setup.',
  },
  {
    label: 'Already Have Laptop',
    goal: 'I already have a laptop. Build a work-from-home setup with a monitor and webcam. Do not suggest another laptop.',
  },
  {
    label: 'Photography Kit',
    goal: 'Create a complete photography starter kit with a mirrorless camera. Suggest everything else I might need.',
  },
  {
    label: 'Gaming Setup · ₹80k Max',
    goal: 'Build a gaming setup under ₹80,000.',
  },
  {
    label: 'Laptop · ~₹50k Target',
    goal: 'I would prefer to spend around ₹50,000 on a laptop and accessories.',
  },
  {
    label: 'Video Editing Setup',
    goal: 'Help me build a video editing setup.',
  },
  {
    label: 'Complete Cricket Kit',
    goal: 'I need a cricket basket: stumps, bat, ball, gloves, etc. keep budget 200000',
  },
  {
    label: 'Breakfast Ready · ₹1,000',
    goal: 'Make me breakfast ready under ₹1,000 with healthy oats, spread, coffee and snacks.',
  },
];

function RoleBadge({ role }) {
  if (role === 'requested') {
    return <span className="badge bg-brand-600 text-white">Requested by you</span>;
  }
  if (role === 'optional') {
    return <span className="badge bg-ink-100 text-ink-700">Optional</span>;
  }
  return <span className="badge bg-cyan-50 text-cyan-800 border border-cyan-200">Recommended by CartPilot</span>;
}

export default function MissionModePage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { bulkAddToCart, openVoice, addToast } = useStore();

  const initialGoal = searchParams.get('goal') || QUICK_GOALS[0].goal;
  const [goalText, setGoalText] = useState(initialGoal);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeStrategy, setActiveStrategy] = useState('balanced');
  const [compareMode, setCompareMode] = useState(false);

  // Flexible optional budget controls
  const [budgetModeOverride, setBudgetModeOverride] = useState('none'); // 'none' | 'soft_target' | 'strict' | 'unlimited'
  const [budgetAmountOverride, setBudgetAmountOverride] = useState('');
  const [catOverride, setCatOverride] = useState([]);
  const [audienceOverride, setAudienceOverride] = useState('any');
  const [lockedMap, setLockedMap] = useState({});
  const [quantityMap, setQuantityMap] = useState({});

  const [replaceTarget, setReplaceTarget] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [missionName, setMissionName] = useState('');
  const [saving, setSaving] = useState(false);

  const runMission = async ({
    goal = goalText,
    useOverrides = false,
    budgetMode = budgetModeOverride,
    budgetAmount = budgetAmountOverride,
    mandatoryCategories = catOverride,
    locks = {},
    qtys = {},
  } = {}) => {
    if (!String(goal || '').trim()) {
      return addToast('Describe what you want to achieve or buy first.', 'warning');
    }
    setLoading(true);
    try {
      const overrides = {};
      if (useOverrides) {
        overrides.budgetMode = budgetMode;
        if (budgetMode === 'strict' && Number(budgetAmount) >= 100) {
          overrides.maxBudget = Number(budgetAmount);
        } else if (budgetMode === 'soft_target' && Number(budgetAmount) >= 100) {
          overrides.targetBudget = Number(budgetAmount);
        } else {
          overrides.maxBudget = null;
        }
        if (Array.isArray(mandatoryCategories) && mandatoryCategories.length > 0) {
          overrides.mandatoryCategories = mandatoryCategories;
        }
        if (audienceOverride) overrides.audience = audienceOverride;
      } else {
        setLockedMap({});
        setQuantityMap({});
      }

      const data = await api.post('/api/missions/generate', {
        goal,
        overrides,
        lockedMap: locks,
        quantityMap: qtys,
      });
      setResult(data);
      const rMode = data.requirements?.budgetMode || 'none';
      setBudgetModeOverride(rMode);
      setBudgetAmountOverride(
        rMode === 'strict'
          ? String(data.requirements?.maxBudget || '')
          : rMode === 'soft_target'
          ? String(data.requirements?.targetBudget || '')
          : ''
      );
      setCatOverride(data.requirements?.allCategories || data.requirements?.mandatoryCategories || []);
      setAudienceOverride(data.requirements?.audience || 'any');
      setActiveStrategy(data.recommendedStrategy || 'balanced');
      setMissionName(
        `${data.requirements?.objective || 'My Setup'}${
          rMode === 'strict' && data.requirements?.maxBudget
            ? ` (≤ ${formatINR(data.requirements.maxBudget)})`
            : rMode === 'soft_target' && data.requirements?.targetBudget
            ? ` (~${formatINR(data.requirements.targetBudget)})`
            : ''
        }`
      );
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const paramGoal = searchParams.get('goal');
    if (paramGoal) {
      setGoalText(paramGoal);
      runMission({ goal: paramGoal, useOverrides: false });
    } else if (!result) {
      runMission({ goal: initialGoal, useOverrides: false });
    }
  }, [searchParams.get('goal')]);

  const activeBasket =
    result?.baskets?.find((b) => b.strategy === activeStrategy) || result?.baskets?.[0];

  const revalidateBasketItems = async (strategy, nextItems) => {
    try {
      const updated = await api.post('/api/missions/validate-basket', {
        items: nextItems.map((i) => ({
          productId: i.productId,
          slotKey: i.slotKey || null,
          slotLabel: i.slotLabel || null,
          role: i.role || 'requested',
          originLabel: i.originLabel || 'Requested by you',
          whySuggested: i.whySuggested || '',
          quantity: i.quantity,
          locked: i.locked,
          reason: i.reason,
        })),
        requirements: result.requirements,
      });
      setResult((prev) => ({
        ...prev,
        baskets: prev.baskets.map((b) => (b.strategy === strategy ? { ...b, ...updated } : b)),
      }));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleToggleLock = (lockKey, productId) => {
    const next = { ...lockedMap };
    if (next[lockKey] === productId) delete next[lockKey];
    else next[lockKey] = productId;
    setLockedMap(next);
    setResult((r) =>
      r
        ? {
            ...r,
            baskets: r.baskets.map((b) => ({
              ...b,
              items: b.items.map((it) => {
                const key = it.slotKey || it.category;
                return key === lockKey ? { ...it, locked: next[key] === it.productId } : it;
              }),
            })),
          }
        : r
    );
  };

  const handleReplaceProduct = async (strategy, oldItem, alt) => {
    const basket = result.baskets.find((b) => b.strategy === strategy);
    if (!basket) return;
    const nextItems = basket.items.map((it) =>
      it.productId === oldItem.productId
        ? { ...it, productId: alt.productId, quantity: 1, reason: 'Selected manually by you as replacement.' }
        : it
    );
    setReplaceTarget(null);
    await revalidateBasketItems(strategy, nextItems);
    addToast(`Replaced with ${alt.brand} option`, 'success');
  };

  const handleRemoveItem = async (strategy, productId) => {
    const basket = result.baskets.find((b) => b.strategy === strategy);
    if (!basket) return;
    const nextItems = basket.items.filter((it) => it.productId !== productId);
    await revalidateBasketItems(strategy, nextItems);
    addToast('Removed item from basket', 'info');
  };

  const handleAddOptional = async (strategy, opt) => {
    const basket = result.baskets.find((b) => b.strategy === strategy);
    if (!basket || !opt.productId) return;
    if (basket.items.some((i) => i.productId === opt.productId)) return;
    const nextItems = [
      ...basket.items,
      {
        productId: opt.productId,
        slotKey: opt.slotKey,
        slotLabel: opt.slotLabel,
        role: 'optional',
        originLabel: 'Added by you',
        whySuggested: opt.whySuggested,
        quantity: 1,
        locked: false,
        reason: opt.whySuggested || 'Added optional enhancement.',
      },
    ];
    await revalidateBasketItems(strategy, nextItems);
    setResult((prev) => ({
      ...prev,
      baskets: prev.baskets.map((b) =>
        b.strategy === strategy
          ? { ...b, optionalSuggestions: (b.optionalSuggestions || []).filter((s) => s.productId !== opt.productId) }
          : b
      ),
    }));
    addToast(`Added ${opt.slotLabel} to basket`, 'success');
  };

  const handleQtyChange = async (strategy, productId, delta) => {
    const basket = result.baskets.find((b) => b.strategy === strategy);
    if (!basket) return;
    const nextItems = basket.items.map((it) => {
      if (it.productId !== productId) return it;
      const nextQ = Math.max(1, Math.min(it.stock || 99, it.quantity + delta));
      return { ...it, quantity: nextQ };
    });
    setQuantityMap((prev) => ({
      ...prev,
      [productId]: nextItems.find((x) => x.productId === productId)?.quantity || 1,
    }));
    await revalidateBasketItems(strategy, nextItems);
  };

  const handleToggleCategory = (cat) => {
    setCatOverride((prev) =>
      prev.includes(cat) ? (prev.length > 1 ? prev.filter((c) => c !== cat) : prev) : [...prev, cat]
    );
  };

  const handleAddBasketToCart = async (basket) => {
    if (!basket?.items?.length) return;
    const ok = await bulkAddToCart(
      basket.items.map((it) => ({ productId: it.productId, quantity: it.quantity }))
    );
    if (ok) navigate('/cart');
  };

  const handleSaveMission = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      addToast('Please sign in to save shopping missions.', 'warning');
      navigate('/auth?next=/mission');
      return;
    }
    setSaving(true);
    try {
      await api.post('/api/missions/saved', {
        name: missionName,
        goalText,
        requirements: result.requirements,
        basket: activeBasket,
      });
      setSaveOpen(false);
      addToast('Mission saved with immutable basket snapshot!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const requestedItems = activeBasket?.items?.filter((i) => i.role === 'requested') || [];
  const recommendedItems = activeBasket?.items?.filter((i) => i.role === 'recommended') || [];
  const addedOptionalItems = activeBasket?.items?.filter((i) => i.role === 'optional') || [];
  const hasStrictCap = activeBasket?.budgetMode === 'strict' && activeBasket?.maxBudget > 0;
  const hasSoftTarget = activeBasket?.budgetMode === 'soft_target' && activeBasket?.targetBudget > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="badge bg-brand-50 text-brand-700">
            <Sparkles className="h-3 w-3" /> Goal-to-Basket Intelligence
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-ink-950">
            AI Mission Mode
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Describe what you want to achieve — budget is completely optional. We preserve what you request, skip what you already own, and suggest genuinely useful additions.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/missions" className="btn-secondary text-xs">
            <Bookmark className="h-3.5 w-3.5" /> Saved Missions
          </Link>
          <button type="button" onClick={() => openVoice('mission')} className="btn-secondary text-xs">
            <Mic className="h-3.5 w-3.5 text-brand-600" /> Voice Goal
          </button>
          <Link to="/visual-search" className="btn-secondary text-xs">
            <Camera className="h-3.5 w-3.5 text-cyan-600" /> Image Search
          </Link>
        </div>
      </div>

      {/* Goal Builder Card */}
      <div className="card mb-8 border-brand-200/80 bg-gradient-to-br from-white via-white to-brand-50/40 p-5 sm:p-6">
        <label className="text-xs font-bold uppercase tracking-wide text-brand-700">
          What are you trying to build or buy? (Budget optional)
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <textarea
            rows={2}
            value={goalText}
            onChange={(e) => setGoalText(e.target.value)}
            placeholder='Example: "I want a complete gaming setup. I already have a laptop. I need a monitor and keyboard. Suggest whatever else is useful."'
            className="input-field flex-1 resize-none text-sm"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runMission({ goal: goalText, useOverrides: false })}
            className="btn-primary shrink-0 px-6 sm:self-stretch"
          >
            <Sparkles className="h-4 w-4" />
            {loading ? 'Planning…' : 'Generate Baskets'}
          </button>
        </div>

        {/* Sample quick chips */}
        <div className="mt-3 flex flex-wrap gap-2">
          {QUICK_GOALS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setGoalText(item.goal);
                runMission({ goal: item.goal, useOverrides: false });
              }}
              className="rounded-full border border-ink-200 bg-white px-3 py-1 text-[11px] font-medium text-ink-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Parsed Understanding + Optional Budget Controls */}
        {result?.requirements && (
          <div className="mt-5 space-y-4 border-t border-ink-200/80 pt-5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="mr-1 font-bold uppercase tracking-wide text-ink-400">Understood:</span>
              <span className="badge bg-brand-50 text-brand-700">{result.requirements.objective}</span>
              {result.requirements.budgetMode === 'strict' && result.requirements.maxBudget ? (
                <span className="badge bg-emerald-50 text-emerald-700">Strict Max ≤ {formatINR(result.requirements.maxBudget)}</span>
              ) : result.requirements.budgetMode === 'soft_target' && result.requirements.targetBudget ? (
                <span className="badge bg-cyan-50 text-cyan-800">Soft Target ~{formatINR(result.requirements.targetBudget)}</span>
              ) : (
                <span className="badge bg-ink-100 text-ink-700">No Budget Cap</span>
              )}
              {(result.requirements.ownedItems || []).map((o) => (
                <span key={o} className="badge bg-rose-50 text-rose-700">
                  <Ban className="h-3 w-3" /> Already Own: {o}
                </span>
              ))}
              {result.requirements.audience && (
                <span className="badge bg-purple-50 text-purple-700 capitalize">For {result.requirements.audience}</span>
              )}
              {(result.requirements.preferredFeatures || []).slice(0, 4).map((f) => (
                <span key={f} className="badge bg-cyan-50 text-cyan-800">{f}</span>
              ))}
              {(result.requirements.preferredBrands || []).map((b) => (
                <span key={b} className="badge bg-amber-50 text-amber-800">Brand: {b}</span>
              ))}
              {(result.requirements.excludedTerms || []).map((ex) => (
                <span key={ex} className="badge bg-rose-50 text-rose-700">Exclude: {ex}</span>
              ))}
            </div>

            <div className="grid gap-4 lg:grid-cols-[280px_140px_1fr_auto] lg:items-end">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-ink-500">
                  Budget Preference (Optional)
                </label>
                <div className="mt-1 flex gap-1.5">
                  <select
                    value={budgetModeOverride}
                    onChange={(e) => {
                      setBudgetModeOverride(e.target.value);
                      if (e.target.value === 'none' || e.target.value === 'unlimited') setBudgetAmountOverride('');
                    }}
                    className="input-field py-2 text-xs font-semibold"
                  >
                    <option value="none">No Budget Limit</option>
                    <option value="soft_target">Soft Target (~₹)</option>
                    <option value="strict">Strict Max (≤ ₹)</option>
                  </select>
                  {(budgetModeOverride === 'strict' || budgetModeOverride === 'soft_target') && (
                    <input
                      type="number"
                      min={100}
                      step={500}
                      value={budgetAmountOverride}
                      onChange={(e) => setBudgetAmountOverride(e.target.value)}
                      placeholder="₹ Amount"
                      className="input-field w-28 py-2 text-xs font-bold tabular-nums"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wide text-ink-500">For Whom</label>
                <select
                  value={audienceOverride}
                  onChange={(e) => setAudienceOverride(e.target.value)}
                  className="input-field mt-1 py-2 text-xs font-semibold"
                >
                  <option value="any">Anyone / Unisex</option>
                  <option value="men">Men</option>
                  <option value="women">Women</option>
                </select>
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-ink-500">
                  Included Departments (Optional Filter)
                </div>
                <div className="mt-1.5 flex max-h-20 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  {ALL_CATEGORIES.map((c) => {
                    const active = catOverride.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => handleToggleCategory(c)}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? 'border-brand-600 bg-brand-600 text-white'
                            : 'border-ink-200 bg-white text-ink-500 hover:border-ink-300'
                        }`}
                      >
                        {categoryLabel(c)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  runMission({
                    goal: goalText,
                    useOverrides: true,
                    budgetMode: budgetModeOverride,
                    budgetAmount: budgetAmountOverride,
                    mandatoryCategories: catOverride,
                    locks: lockedMap,
                    qtys: quantityMap,
                  })
                }
                className="btn-dark text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Re-optimize
              </button>
            </div>
          </div>
        )}
      </div>

      {loading && <LoadingState message="Understanding your goal, checking compatibility & assembling baskets…" />}

      {!loading && result && (
        <div className="space-y-6">
          {/* Non-blocking clarifying notes / assumptions */}
          {result.requirements?.clarifyingQuestions?.length > 0 && (
            <div className="rounded-2xl border border-cyan-200 bg-cyan-50/70 px-4 py-3 text-xs text-cyan-950">
              <div className="flex items-start gap-2">
                <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700" />
                <div>
                  <span className="font-bold">Optional clarification to refine further: </span>
                  {result.requirements.clarifyingQuestions.join(' ')}
                </div>
              </div>
            </div>
          )}

          {/* Infeasibility / unstocked honest warning */}
          {!result.feasible && result.infeasibilityAdvice && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
                <div>
                  <h3 className="font-display text-base font-bold text-amber-950">
                    {result.infeasibilityAdvice.deficit > 0
                      ? 'Strict Budget Cannot Satisfy Every Requested Item'
                      : 'Some Requested Items Are Not Currently Stocked'}
                  </h3>
                  <p className="mt-1 text-sm text-amber-900">{result.infeasibilityAdvice.reason}</p>
                  <ul className="mt-2 space-y-1 text-xs font-medium text-amber-900">
                    {result.infeasibilityAdvice.suggestions.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                  {result.infeasibilityAdvice.deficit > 0 && result.requirements.maxBudget && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const minB = result.infeasibilityAdvice.minimumRequiredBudget;
                          setBudgetModeOverride('strict');
                          setBudgetAmountOverride(String(minB));
                          runMission({
                            goal: goalText,
                            useOverrides: true,
                            budgetMode: 'strict',
                            budgetAmount: minB,
                            mandatoryCategories: catOverride,
                          });
                        }}
                        className="btn-dark px-4 py-1.5 text-xs"
                      >
                        Increase Max to {formatINR(result.infeasibilityAdvice.minimumRequiredBudget)}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBudgetModeOverride('none');
                          setBudgetAmountOverride('');
                          runMission({
                            goal: goalText,
                            useOverrides: true,
                            budgetMode: 'none',
                            budgetAmount: '',
                            mandatoryCategories: catOverride,
                          });
                        }}
                        className="btn-secondary px-4 py-1.5 text-xs"
                      >
                        Remove Budget Cap
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Strategy tabs */}
          {result.baskets?.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid flex-1 gap-3 sm:grid-cols-3">
                  {result.baskets.map((b) => {
                    const selected = !compareMode && activeStrategy === b.strategy;
                    const strictB = b.budgetMode === 'strict' && b.maxBudget > 0;
                    const softB = b.budgetMode === 'soft_target' && b.targetBudget > 0;
                    return (
                      <button
                        key={b.strategy}
                        type="button"
                        onClick={() => {
                          setCompareMode(false);
                          setActiveStrategy(b.strategy);
                        }}
                        className={`rounded-2xl border p-4 text-left transition ${
                          selected
                            ? 'border-brand-600 bg-brand-600 text-white shadow-soft'
                            : 'border-ink-200 bg-white text-ink-900 hover:border-brand-300'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold">{b.title}</span>
                          <span
                            className={`badge ${
                              selected
                                ? 'bg-white/20 text-white'
                                : strictB && !b.withinBudget
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            Fit {b.basketFit?.score}/100
                          </span>
                        </div>
                        <div className="mt-2 font-display text-2xl font-extrabold tabular-nums">
                          {formatINR(b.total)}
                        </div>
                        <div className={`mt-0.5 text-[11px] ${selected ? 'text-brand-100' : 'text-ink-500'}`}>
                          {strictB
                            ? b.withinBudget
                              ? `${formatINR(b.remainingBudget)} under max`
                              : `${formatINR(Math.abs(b.remainingBudget))} over max`
                            : softB
                            ? b.targetDelta <= 0
                              ? `${formatINR(Math.abs(b.targetDelta))} below target`
                              : `${formatINR(b.targetDelta)} above target`
                            : `${b.items?.length || 0} item(s) · No budget cap`}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setCompareMode((c) => !c)}
                  className={`btn-secondary shrink-0 text-xs ${compareMode ? 'border-brand-500 bg-brand-50 text-brand-700' : ''}`}
                >
                  <Columns className="h-4 w-4" />
                  {compareMode ? 'Single Basket View' : 'Compare All 3'}
                </button>
              </div>

              {compareMode ? (
                <div className="grid gap-5 lg:grid-cols-3">
                  {result.baskets.map((b) => (
                    <div key={b.strategy} className="card flex flex-col p-5">
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-lg font-bold text-ink-900">{b.title}</h3>
                        <span className="badge bg-brand-50 text-brand-700">{b.basketFit?.score}/100</span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-500">{b.tagline}</p>
                      <div className="mt-3 flex items-baseline justify-between border-y border-ink-100 py-3">
                        <span className="font-display text-2xl font-extrabold text-ink-950 tabular-nums">
                          {formatINR(b.total)}
                        </span>
                        <span className="text-xs font-semibold text-ink-500">
                          {b.budgetMode === 'strict' && b.maxBudget
                            ? b.withinBudget
                              ? `Left: ${formatINR(b.remainingBudget)}`
                              : 'Over max'
                            : b.budgetMode === 'soft_target' && b.targetBudget
                            ? `Target ~${formatINR(b.targetBudget)}`
                            : 'Open budget'}
                        </span>
                      </div>
                      <div className="mt-3 flex-1 space-y-2.5">
                        {b.items.map((it) => (
                          <div key={it.slotKey || it.productId} className="flex items-center gap-2.5 text-xs">
                            <SmartImage
                              src={it.image}
                              fallbackId={it.productId}
                              alt={it.name}
                              className={`h-10 w-14 shrink-0 rounded-lg bg-white ${it.source ? 'object-contain p-0.5 border border-ink-100' : 'object-cover'}`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold text-ink-900">{it.name}</div>
                              <div className="text-[11px] text-ink-500">
                                {it.slotLabel || categoryLabel(it.category)} · {it.role === 'requested' ? 'Requested' : 'Suggested'}
                              </div>
                            </div>
                            <span className="font-bold tabular-nums">{formatINR(it.lineTotal)}</span>
                          </div>
                        ))}
                      </div>
                      <button type="button" onClick={() => handleAddBasketToCart(b)} className="btn-primary mt-5 w-full text-xs">
                        <ShoppingCart className="h-3.5 w-3.5" /> Add {b.title} to Cart
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                activeBasket && (
                  <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
                    <div className="space-y-4">
                      {/* Planned Items Checklist */}
                      {activeBasket.slotChecklist?.length > 0 && (
                        <div className="card p-4">
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wide text-ink-600">
                              Basket Breakdown ({activeBasket.slotChecklist.filter((s) => s.status === 'fulfilled').length}/{activeBasket.slotChecklist.length} Included)
                            </span>
                            {result.requirements.ownedItems?.length > 0 && (
                              <span className="text-[11px] font-semibold text-rose-700">
                                Excluded (Owned): {result.requirements.ownedItems.join(', ')}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {activeBasket.slotChecklist.map((s) => (
                              <span
                                key={s.slotKey}
                                title={s.productName || 'Not currently stocked in our catalogue'}
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                                  s.status === 'fulfilled'
                                    ? s.role === 'requested'
                                      ? 'border-brand-200 bg-brand-50 text-brand-800'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-amber-200 bg-amber-50 text-amber-800'
                                }`}
                              >
                                {s.status === 'fulfilled' ? (
                                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                                ) : (
                                  <AlertTriangle className="h-3 w-3 shrink-0 text-amber-600" />
                                )}
                                {s.label}
                                {s.status === 'missing' ? ' (Unavailable)' : s.role === 'requested' ? ' · Req.' : ' · Rec.'}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      <CompatibilityBadge compatibility={activeBasket.compatibility} />

                      {/* Empty items honest state (e.g. photography camera not stocked) */}
                      {activeBasket.items.length === 0 && (
                        <div className="card p-6 text-center text-sm text-ink-600">
                          No matching in-stock items were found for these slots in our current catalogue.
                        </div>
                      )}

                      {/* Render basket sections grouped cleanly: Requested vs Recommended vs Added Optional */}
                      {[
                        { title: 'Items You Requested', items: requestedItems },
                        { title: 'Recommended by CartPilot', items: recommendedItems },
                        { title: 'Added Optional Items', items: addedOptionalItems },
                      ]
                        .filter((sec) => sec.items.length > 0)
                        .map((sec) => (
                          <div key={sec.title} className="space-y-3">
                            <h3 className="text-xs font-bold uppercase tracking-wide text-ink-500">{sec.title}</h3>
                            {sec.items.map((item) => (
                              <div key={item.slotKey || item.productId} className="card p-4 sm:p-5">
                                <div className="flex flex-col gap-4 sm:flex-row">
                                  <Link to={`/products/${item.productId}`} className="shrink-0">
                                    <SmartImage
                                      src={item.image}
                                      fallbackId={item.productId}
                                      alt={item.name}
                                      className={`h-28 w-40 rounded-xl bg-white ${item.source ? 'object-contain p-1.5 border border-ink-100' : 'object-cover'}`}
                                    />
                                  </Link>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <RoleBadge role={item.role} />
                                        {item.slotLabel && (
                                          <span className="badge bg-ink-100 text-ink-700">{item.slotLabel}</span>
                                        )}
                                        <span className="text-xs font-bold text-brand-600">{item.brand}</span>
                                        {item.locked && (
                                          <span className="badge bg-amber-100 text-amber-800">
                                            <Lock className="h-3 w-3" /> Locked
                                          </span>
                                        )}
                                      </div>
                                      <div className="font-display text-lg font-extrabold text-ink-950 tabular-nums">
                                        {formatINR(item.lineTotal)}
                                      </div>
                                    </div>

                                    <Link
                                      to={`/products/${item.productId}`}
                                      className="mt-1 block text-base font-bold text-ink-900 hover:text-brand-600"
                                    >
                                      {item.name}
                                    </Link>
                                    <p className="mt-1 text-xs leading-relaxed text-ink-600">{item.reason}</p>

                                    <div className="mt-3 flex flex-wrap items-center gap-2">
                                      <div className="flex items-center rounded-lg border border-ink-200 bg-ink-50">
                                        <button
                                          type="button"
                                          onClick={() => handleQtyChange(activeBasket.strategy, item.productId, -1)}
                                          className="px-2.5 py-1 text-xs font-bold"
                                        >
                                          −
                                        </button>
                                        <span className="min-w-[24px] text-center text-xs font-bold">{item.quantity}</span>
                                        <button
                                          type="button"
                                          onClick={() => handleQtyChange(activeBasket.strategy, item.productId, 1)}
                                          className="px-2.5 py-1 text-xs font-bold"
                                        >
                                          +
                                        </button>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => setReplaceTarget({ strategy: activeBasket.strategy, item })}
                                        className="btn-secondary px-2.5 py-1 text-xs"
                                      >
                                        <Repeat2 className="h-3.5 w-3.5" /> Replace ({item.alternatives?.length || 0})
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleLock(item.slotKey || item.category, item.productId)}
                                        className={`btn-secondary px-2.5 py-1 text-xs ${
                                          item.locked ? 'border-amber-300 bg-amber-50 text-amber-800' : ''
                                        }`}
                                      >
                                        {item.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                                        {item.locked ? 'Unlock' : 'Lock'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => handleRemoveItem(activeBasket.strategy, item.productId)}
                                        className="ml-auto rounded-lg px-2.5 py-1 text-xs font-medium text-ink-500 hover:bg-rose-50 hover:text-rose-600"
                                        title="Reject / remove from basket"
                                      >
                                        <Trash2 className="inline h-3.5 w-3.5 mr-1" />
                                        {item.role === 'recommended' ? 'Skip' : 'Remove'}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                <div className="mt-3">
                                  <FitScoreCard fit={item.fit} title="Requirement Fit Score" />
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}

                      {/* Optional opt-in suggestions (NOT automatically forced into basket total!) */}
                      {activeBasket.optionalSuggestions?.length > 0 && (
                        <div className="card p-5">
                          <div className="mb-3 flex items-center justify-between">
                            <h3 className="font-display text-sm font-bold text-ink-900">
                              Optional Accessories &amp; Enhancements
                            </h3>
                            <span className="text-[11px] text-ink-500">Not included in total unless added</span>
                          </div>
                          <div className="space-y-3">
                            {activeBasket.optionalSuggestions.map((opt) => (
                              <div
                                key={opt.slotKey}
                                className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-200 bg-ink-50/50 p-3"
                              >
                                {opt.available ? (
                                  <>
                                    <SmartImage
                                      src={opt.image}
                                      fallbackId={opt.productId}
                                      alt={opt.name}
                                      className={`h-14 w-16 shrink-0 rounded-lg bg-white ${opt.source ? 'object-contain p-1 border border-ink-100' : 'object-cover'}`}
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="badge bg-white text-ink-700 border border-ink-200">Optional</span>
                                        <span className="text-xs font-bold text-ink-900">{opt.slotLabel}</span>
                                      </div>
                                      <div className="mt-0.5 truncate text-xs font-semibold text-ink-800">{opt.name}</div>
                                      <p className="text-[11px] text-ink-500">{opt.whySuggested}</p>
                                    </div>
                                    <div className="text-right">
                                      <div className="text-sm font-extrabold text-ink-950 tabular-nums">{formatINR(opt.price)}</div>
                                      <button
                                        type="button"
                                        onClick={() => handleAddOptional(activeBasket.strategy, opt)}
                                        className="btn-secondary mt-1 px-2.5 py-1 text-[11px]"
                                      >
                                        <Plus className="h-3 w-3" /> Add to Basket
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <div className="flex w-full items-center justify-between gap-2 text-xs text-ink-500">
                                    <div>
                                      <span className="font-bold text-ink-700">{opt.slotLabel}:</span> {opt.whySuggested}
                                    </div>
                                    <span className="badge bg-amber-50 text-amber-800 shrink-0">Not stocked</span>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Sticky Summary */}
                    <aside className="space-y-4">
                      <div className="card sticky top-28 p-6">
                        <div className="flex items-center justify-between">
                          <h2 className="font-display text-lg font-bold text-ink-900">{activeBasket.title}</h2>
                          <span className="badge bg-brand-50 text-brand-700">{activeBasket.basketFit?.score}/100</span>
                        </div>
                        <p className="mt-1 text-xs text-ink-500">{activeBasket.tagline}</p>

                        <div className="mt-4 rounded-2xl bg-ink-50 p-4">
                          <div className="flex justify-between text-xs text-ink-600">
                            <span>Basket Total</span>
                            <span className="font-display text-xl font-extrabold text-ink-950 tabular-nums">
                              {formatINR(activeBasket.total)}
                            </span>
                          </div>
                          {hasStrictCap && (
                            <>
                              <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-200">
                                <div
                                  className={`h-full rounded-full transition-all ${activeBasket.withinBudget ? 'bg-emerald-500' : 'bg-rose-500'}`}
                                  style={{ width: `${Math.min(100, activeBasket.basketFit?.budgetUsedPercent || 0)}%` }}
                                />
                              </div>
                              <div className="mt-1.5 flex justify-between text-[11px] font-semibold">
                                <span className="text-ink-500">Strict Max: {formatINR(activeBasket.maxBudget)}</span>
                                <span className={activeBasket.withinBudget ? 'text-emerald-700' : 'text-rose-600'}>
                                  {activeBasket.withinBudget
                                    ? `${formatINR(activeBasket.remainingBudget)} left`
                                    : `${formatINR(Math.abs(activeBasket.remainingBudget))} over`}
                                </span>
                              </div>
                            </>
                          )}
                          {hasSoftTarget && (
                            <div className="mt-2 flex justify-between border-t border-ink-200 pt-2 text-[11px] font-semibold">
                              <span className="text-ink-500">Soft Target: ~{formatINR(activeBasket.targetBudget)}</span>
                              <span className={activeBasket.targetDelta <= 0 ? 'text-emerald-700' : 'text-amber-700'}>
                                {activeBasket.targetDelta <= 0
                                  ? `${formatINR(Math.abs(activeBasket.targetDelta))} below`
                                  : `${formatINR(activeBasket.targetDelta)} above`}
                              </span>
                            </div>
                          )}
                          {!hasStrictCap && !hasSoftTarget && (
                            <p className="mt-2 text-[11px] text-ink-500">
                              No budget cap applied. You can add a strict limit or soft target above anytime.
                            </p>
                          )}
                        </div>

                        {activeBasket.advantages?.length > 0 && (
                          <div className="mt-4 space-y-1.5 text-xs">
                            <div className="font-bold text-emerald-800">Why this basket works</div>
                            {activeBasket.advantages.map((a, i) => (
                              <div key={i} className="flex items-start gap-1.5 text-ink-700">
                                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                                <span>{a}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        {activeBasket.tradeoffs?.length > 0 && (
                          <div className="mt-4 space-y-1.5 text-xs">
                            <div className="font-bold text-amber-800">Trade-offs to note</div>
                            {activeBasket.tradeoffs.map((t, i) => (
                              <div key={i} className="flex items-start gap-1.5 text-ink-600">
                                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                                <span>{t}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-5 space-y-2.5">
                          <button
                            type="button"
                            disabled={!activeBasket.items.length}
                            onClick={() => handleAddBasketToCart(activeBasket)}
                            className="btn-primary w-full py-3 disabled:opacity-50"
                          >
                            <ShoppingCart className="h-4 w-4" /> Add Complete Basket to Cart
                          </button>
                          <button
                            type="button"
                            disabled={!activeBasket.items.length}
                            onClick={() => setSaveOpen(true)}
                            className="btn-secondary w-full py-2.5 text-xs disabled:opacity-50"
                          >
                            <Bookmark className="h-4 w-4" /> Save Mission Snapshot
                          </button>
                        </div>
                      </div>
                    </aside>
                  </div>
                )
              )}
            </>
          )}
        </div>
      )}

      {/* Replace Product Modal */}
      {replaceTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/50 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between border-b border-ink-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-ink-900">
                  Replace {replaceTarget.item.slotLabel || categoryLabel(replaceTarget.item.category)}
                </h3>
                <p className="text-xs text-ink-500">Current: {replaceTarget.item.name}</p>
              </div>
              <button type="button" onClick={() => setReplaceTarget(null)} className="rounded-lg p-1.5 hover:bg-ink-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {(replaceTarget.item.alternatives || []).length === 0 ? (
                <p className="py-6 text-center text-sm text-ink-500">
                  No other in-stock alternatives found for this item slot.
                </p>
              ) : (
                replaceTarget.item.alternatives.map((alt) => (
                  <div key={alt.productId} className="flex items-center gap-3 rounded-2xl border border-ink-200 p-3 hover:border-brand-300">
                    <SmartImage
                      src={alt.image}
                      fallbackId={alt.productId}
                      alt={alt.name}
                      className={`h-16 w-20 shrink-0 rounded-xl bg-white ${alt.source ? 'object-contain p-1 border border-ink-100' : 'object-cover'}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold text-ink-900">{alt.name}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-ink-900 tabular-nums">{formatINR(alt.price)}</span>
                        <span className={alt.priceDelta <= 0 ? 'text-emerald-700' : 'text-amber-700'}>
                          ({alt.priceDelta <= 0 ? formatINR(alt.priceDelta) : `+${formatINR(alt.priceDelta)}`})
                        </span>
                        <span className={`badge ${alt.suitable ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                          Fit {alt.fitScore}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleReplaceProduct(replaceTarget.strategy, replaceTarget.item, alt)}
                      className="btn-primary shrink-0 px-3 py-1.5 text-xs"
                    >
                      Select
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Save Mission Modal */}
      {saveOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveMission} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-elevated">
            <h3 className="font-display text-lg font-bold text-ink-900">Save Shopping Mission</h3>
            <p className="mt-1 text-xs text-ink-500">
              Your exact current basket is preserved as an immutable snapshot. Revisiting later checks live stock &amp; price changes automatically.
            </p>
            <input
              type="text"
              required
              value={missionName}
              onChange={(e) => setMissionName(e.target.value)}
              placeholder="Give this mission a custom name…"
              className="input-field mt-4 text-sm"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setSaveOpen(false)} className="btn-secondary text-xs">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn-primary text-xs">
                {saving ? 'Saving…' : 'Save Snapshot'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
