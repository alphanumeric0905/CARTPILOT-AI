import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Gamepad2,
  Headphones,
  Keyboard,
  Laptop,
  Mic,
  Monitor,
  Mouse,
  PlugZap,
  ShieldCheck,
  Sparkles,
  Armchair,
  Video,
  Zap,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import ProductCard from '../components/ProductCard.jsx';

const MISSION_TEMPLATES = [
  {
    title: 'Complete WFH Setup',
    budget: '₹35,000',
    goal: 'I want to build a complete work-from-home setup under ₹35,000. I need a monitor, keyboard, mouse, webcam and ergonomic chair. Prioritize quality but stay within my budget.',
    accent: 'from-brand-600 to-indigo-500',
    tag: 'Most Popular',
  },
  {
    title: 'Gaming Power Setup',
    budget: '₹80,000',
    goal: 'I need a gaming setup under ₹80,000 with a powerful processor, good graphics performance, a suitable monitor and essential accessories.',
    accent: 'from-rose-600 to-orange-500',
    tag: 'High FPS',
  },
  {
    title: 'Programming Laptop',
    budget: '₹60,000',
    goal: 'Find me a laptop for programming under ₹60,000 with 16 GB RAM, good battery life and a lightweight design.',
    accent: 'from-cyan-600 to-blue-600',
    tag: 'Dev Pick',
  },
];

const CATEGORY_TILES = [
  { slug: 'laptops', label: 'Laptops', icon: Laptop, tone: 'bg-indigo-50 text-indigo-600' },
  { slug: 'smartphones', label: 'Smartphones', icon: Cpu, tone: 'bg-blue-50 text-blue-600' },
  { slug: 'monitors', label: 'Monitors', icon: Monitor, tone: 'bg-cyan-50 text-cyan-600' },
  { slug: 'audio', label: 'Audio', icon: Headphones, tone: 'bg-pink-50 text-pink-600' },
  { slug: 'mens-fashion', label: "Men's", icon: Sparkles, tone: 'bg-slate-100 text-slate-700' },
  { slug: 'womens-fashion', label: "Women's", icon: Sparkles, tone: 'bg-rose-50 text-rose-600' },
  { slug: 'ethnic-wear', label: 'Ethnic', icon: Sparkles, tone: 'bg-amber-50 text-amber-700' },
  { slug: 'footwear', label: 'Footwear', icon: Zap, tone: 'bg-emerald-50 text-emerald-600' },
  { slug: 'watches', label: 'Watches', icon: ShieldCheck, tone: 'bg-violet-50 text-violet-600' },
  { slug: 'bags-luggage', label: 'Bags', icon: PlugZap, tone: 'bg-orange-50 text-orange-600' },
  { slug: 'beauty', label: 'Beauty', icon: Sparkles, tone: 'bg-fuchsia-50 text-fuchsia-600' },
  { slug: 'fragrances', label: 'Perfumes', icon: Sparkles, tone: 'bg-yellow-50 text-yellow-700' },
  { slug: 'kitchen', label: 'Kitchen', icon: PlugZap, tone: 'bg-sky-50 text-sky-600' },
  { slug: 'chairs', label: 'Chairs', icon: Armchair, tone: 'bg-slate-100 text-slate-700' },
  { slug: 'home-furniture', label: 'Furniture', icon: Armchair, tone: 'bg-stone-100 text-stone-700' },
  { slug: 'sports-fitness', label: 'Fitness', icon: Gamepad2, tone: 'bg-lime-50 text-lime-700' },
  { slug: 'keyboards', label: 'Keyboards', icon: Keyboard, tone: 'bg-violet-50 text-violet-600' },
  { slug: 'webcams', label: 'Webcams', icon: Video, tone: 'bg-amber-50 text-amber-600' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { openVoice, openAssistant } = useStore();
  const [goalText, setGoalText] = useState('');
  const [personalized, setPersonalized] = useState({ items: [], personalized: false, note: '' });
  const [popular, setPopular] = useState([]);

  useEffect(() => {
    api
      .get('/api/products?sort=popular&limit=8')
      .then((d) => setPopular(d.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .get('/api/products/personalized/for-you')
      .then((d) => setPersonalized(d))
      .catch(() => {});
  }, [isAuthenticated]);

  const handleGoalSubmit = (e) => {
    e.preventDefault();
    const g = goalText.trim() || MISSION_TEMPLATES[0].goal;
    navigate(`/mission?goal=${encodeURIComponent(g)}`);
  };

  return (
    <div>
      {/* HERO */}
      <section className="hero-grid border-b border-ink-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pb-24 lg:pt-16">
          <div className="mx-auto max-w-4xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1 text-xs font-semibold text-brand-700">
              <Sparkles className="h-3.5 w-3.5" />
              CartPilot AI · Goal-to-Basket Intelligence
            </div>
            <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-ink-950 sm:text-5xl lg:text-6xl">
              Shop by <span className="bg-gradient-to-r from-brand-600 to-cyan-500 bg-clip-text text-transparent">Goal</span>,
              <br />
              Not by Keywords.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-ink-600 sm:text-lg">
              Tell CartPilot AI what you want to achieve and your budget. It searches our catalogue,
              scores every spec transparently, verifies hardware compatibility, and builds optimized
              Value, Balanced &amp; Premium baskets instantly.
            </p>

            {/* Flagship Goal Prompt Bar */}
            <form
              onSubmit={handleGoalSubmit}
              className="mx-auto mt-8 max-w-3xl rounded-3xl border border-ink-200 bg-white p-2.5 shadow-elevated transition focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/10"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={goalText}
                  onChange={(e) => setGoalText(e.target.value)}
                  placeholder='e.g. "Build a complete WFH setup under ₹35,000 with monitor, chair & webcam…"'
                  className="flex-1 bg-transparent px-4 py-3 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none sm:text-base"
                />
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openVoice('mission')}
                    title="Speak your shopping goal"
                    className="flex h-11 w-11 items-center justify-center rounded-2xl border border-ink-200 bg-ink-50 text-ink-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600"
                  >
                    <Mic className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/visual-search')}
                    title="Upload an image to find similar gear"
                    className="flex h-11 w-11 items-center justify-center rounded-2xl border border-ink-200 bg-ink-50 text-ink-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600"
                  >
                    <Camera className="h-5 w-5" />
                  </button>
                  <button type="submit" className="btn-primary h-11 rounded-2xl px-5">
                    <Sparkles className="h-4 w-4" />
                    Build Baskets
                  </button>
                </div>
              </div>
            </form>

            {/* Trust pillars */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-ink-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Never exceeds your budget
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand-500" /> Verified compatibility checks
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="h-4 w-4 text-cyan-500" /> Transparent 0–100 Fit Scores
              </span>
            </div>
          </div>

          {/* 3 Instant Mission Templates */}
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {MISSION_TEMPLATES.map((m) => (
              <button
                key={m.title}
                type="button"
                onClick={() => navigate(`/mission?goal=${encodeURIComponent(m.goal)}`)}
                className="group relative overflow-hidden rounded-2xl border border-ink-200 bg-white p-5 text-left shadow-card transition hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-soft"
              >
                <div className="flex items-center justify-between">
                  <span className={`badge bg-gradient-to-r text-white ${m.accent}`}>{m.tag}</span>
                  <span className="font-display text-sm font-bold text-ink-900 tabular-nums">
                    Under {m.budget}
                  </span>
                </div>
                <h3 className="mt-3 font-display text-base font-bold text-ink-900">{m.title}</h3>
                <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-500">
                  “{m.goal}”
                </p>
                <div className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 transition group-hover:translate-x-1">
                  Launch Mission <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Browse Categories */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink-900">Shop by Department</h2>
            <p className="mt-1 text-sm text-ink-500">
              Electronics, Fashion, Ethnic Wear, Beauty, Home, Kitchen &amp; Fitness — all in one AI store.
            </p>
          </div>
          <Link to="/products" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            View all →
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-9">
          {CATEGORY_TILES.map((cat) => (
            <Link
              key={cat.slug}
              to={`/products?category=${cat.slug}`}
              className="card flex flex-col items-center p-4 text-center transition hover:-translate-y-0.5 hover:border-brand-300"
            >
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${cat.tone}`}>
                <cat.icon className="h-5 w-5" />
              </div>
              <span className="mt-2.5 text-xs font-semibold text-ink-800">{cat.label}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Personalized Recommendations */}
      {personalized.items?.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-600">
                <Sparkles className="h-3.5 w-3.5" />
                {personalized.personalized ? 'Personalized For You' : 'Curated Picks'}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-ink-900">
                {personalized.personalized ? 'Recommended Based on Your Profile' : 'Top Rated Across CartPilot'}
              </h2>
              {personalized.note && (
                <p className="mt-0.5 text-xs text-ink-500">{personalized.note}</p>
              )}
            </div>
            <Link to="/account" className="text-xs font-semibold text-ink-600 hover:text-brand-600">
              Preference controls →
            </Link>
          </div>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {personalized.items.map((p) => (
              <ProductCard key={p.id} product={p} reason={p.recommendationReason} />
            ))}
          </div>
        </section>
      )}

      {/* How CartPilot AI Works */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-3xl bg-ink-950 p-8 text-white sm:p-12">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <span className="badge bg-brand-500/20 text-cyan-300">How Goal-to-Basket Works</span>
              <h2 className="mt-3 font-display text-3xl font-extrabold">
                Traditional shopping asks what product. We ask what goal.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink-300">
                Every recommendation, compatibility warning, price, and Requirement Fit Score is
                calculated from live inventory and real product specifications.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/mission" className="btn-primary">
                  <Sparkles className="h-4 w-4" /> Start a Mission
                </Link>
                <button
                  type="button"
                  onClick={() => openAssistant({})}
                  className="btn-secondary border-white/20 bg-white/10 text-white hover:bg-white/20"
                >
                  Ask AI Assistant
                </button>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { step: '01', title: 'Describe, Speak or Upload', desc: 'Type your goal, use voice search, or upload a reference photo.' },
                { step: '02', title: 'Hard Constraints Enforced', desc: 'RAM, GPU, budget ceiling & mandatory categories never dropped.' },
                { step: '03', title: 'Compatibility Verified', desc: 'Checks HDMI/USB-C ports, PD wattage, docks & USB port counts.' },
                { step: '04', title: 'Compare 3 Strategies', desc: 'Value, Balanced & Premium baskets — lock items & save snapshots.' },
              ].map((s) => (
                <div key={s.step} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="font-display text-xs font-extrabold text-cyan-400">STEP {s.step}</div>
                  <div className="mt-1.5 text-sm font-bold text-white">{s.title}</div>
                  <p className="mt-1 text-xs text-ink-400">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Popular Products */}
      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-ink-900">Popular Tech &amp; Gear</h2>
            <p className="mt-1 text-sm text-ink-500">Customer favorites backed by verified reviews.</p>
          </div>
          <Link to="/products" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
            Browse full catalogue →
          </Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {popular.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      </section>

      {/* Multimodal Banner */}
      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-2">
          <button
            type="button"
            onClick={() => openVoice('mission')}
            className="card flex items-center gap-4 p-6 text-left transition hover:border-brand-300 hover:shadow-soft"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-500 text-white">
              <Mic className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink-900">Voice-Based Shopping</h3>
              <p className="mt-1 text-xs text-ink-500">
                Speak your budget &amp; requirements directly for instant search and basket building.
              </p>
            </div>
          </button>
          <Link
            to="/visual-search"
            className="card flex items-center gap-4 p-6 transition hover:border-cyan-300 hover:shadow-soft"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white">
              <Camera className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-ink-900">Image-Based Product Search</h3>
              <p className="mt-1 text-xs text-ink-500">
                Upload a photo of any keyboard, laptop or monitor to find visually similar CartPilot items.
              </p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  );
}
