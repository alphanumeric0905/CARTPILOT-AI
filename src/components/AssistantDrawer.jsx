import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Mic, RotateCcw, Send, ShoppingCart, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { formatINR } from '../lib/format.js';
import { useStore } from '../context/StoreContext.jsx';
import SmartImage from './SmartImage.jsx';

const QUICK_PROMPTS = [
  'Best laptop for programming under ₹60,000',
  "Men's white sneakers under ₹3,000",
  'What can I buy under ₹1,500?',
  'Is my cart compatible?',
  'Suggest a cheaper alternative',
];

// Clean inline renderer so **bold** text renders properly instead of raw asterisks!
function FormattedMessage({ text }) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
}

const INITIAL_MSG = {
  role: 'assistant',
  text: 'Hi! I’m your **CartPilot AI** Shopping Assistant. Ask me about laptops, smartphones, fashion, ethnic wear, beauty, kitchen gear, compatibility checks, cheaper alternatives, or gifts within any budget — grounded live in our catalogue.',
  recommendedProducts: [],
};

export default function AssistantDrawer() {
  const navigate = useNavigate();
  const {
    assistantOpen,
    setAssistantOpen,
    assistantContext,
    cart,
    compareIds,
    addToCart,
    openVoice,
    capabilities,
  } = useStore();

  const [messages, setMessages] = useState([INITIAL_MSG]);
  const [lastRecommendedIds, setLastRecommendedIds] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  // Listen for voice transcript sent specifically to the Assistant drawer
  useEffect(() => {
    const handler = (e) => {
      if (e.detail?.text) {
        setAssistantOpen(true);
        sendMessage(e.detail.text);
      }
    };
    window.addEventListener('cartpilot:assistant-voice', handler);
    return () => window.removeEventListener('cartpilot:assistant-voice', handler);
  });

  const sendMessage = async (textOverride) => {
    const q = (textOverride ?? input).trim();
    if (!q || busy) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setBusy(true);
    try {
      const history = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));
      const ctx = {
        ...assistantContext,
        cartProductIds: (cart.items || []).map((i) => i.productId),
        comparedProductIds: compareIds,
        lastRecommendedIds,
      };
      const res = await api.post('/api/ai/assistant', { message: q, history, context: ctx });
      if (res.recommendedProducts?.length) {
        setLastRecommendedIds(res.recommendedProducts.map((p) => p.id));
      }
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          recommendedProducts: res.recommendedProducts || [],
          suggestedAction: res.suggestedAction || null,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Sorry, I ran into an error: ${err.message}. Please try again.`,
          recommendedProducts: [],
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (!assistantOpen) {
    return (
      <button
        type="button"
        onClick={() => setAssistantOpen(true)}
        className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full bg-gradient-to-r from-brand-600 to-cyan-500 px-4 py-3 text-sm font-semibold text-white shadow-elevated transition hover:scale-105"
      >
        <Sparkles className="h-4 w-4" />
        <span className="hidden sm:inline">AI Assistant</span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-ink-950/35 backdrop-blur-[2px]" onClick={() => setAssistantOpen(false)} />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-ink-200 bg-white shadow-elevated">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-ink-200 bg-ink-950 px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-cyan-400">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div>
              <div className="font-display text-sm font-bold">CartPilot AI Assistant</div>
              <div className="text-[11px] text-ink-400">
                Live catalogue &amp; compatibility intelligence
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setMessages([INITIAL_MSG]);
                setLastRecommendedIds([]);
              }}
              title="New conversation"
              className="rounded-lg p-1.5 text-ink-400 hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setAssistantOpen(false)}
              className="rounded-lg p-1.5 text-ink-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Context strip */}
        {(assistantContext.currentProductName || (cart.items || []).length > 0) && (
          <div className="border-b border-ink-100 bg-brand-50/70 px-4 py-2 text-[11px] text-brand-800">
            Context:{' '}
            {assistantContext.currentProductName && (
              <span className="font-semibold">Viewing {assistantContext.currentProductName} · </span>
            )}
            <span>{cart.items?.length || 0} item(s) in cart</span>
            {compareIds.length > 0 && <span> · {compareIds.length} in compare</span>}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[92%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-brand-600 text-white'
                    : 'border border-ink-200 bg-ink-50 text-ink-800'
                }`}
              >
                <FormattedMessage text={m.text} />
              </div>

              {m.recommendedProducts?.length > 0 && (
                <div className="mt-2 w-full space-y-2">
                  {m.recommendedProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center gap-3 rounded-xl border border-ink-200 bg-white p-2.5 shadow-sm"
                    >
                      <SmartImage
                        src={p.image}
                        fallbackId={p.id}
                        alt={p.name}
                        className={`h-12 w-16 shrink-0 rounded-lg bg-white ${p.source ? 'object-contain p-0.5' : 'object-cover'}`}
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/products/${p.id}`}
                          onClick={() => setAssistantOpen(false)}
                          className="line-clamp-1 text-xs font-semibold text-ink-900 hover:text-brand-600"
                        >
                          {p.name}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2 text-xs">
                          <span className="font-bold text-ink-900 tabular-nums">{formatINR(p.price)}</span>
                          <span className="text-[11px] text-ink-400">
                            {p.stock > 0 ? `${p.stock} left` : 'Out of stock'}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={p.stock <= 0}
                        onClick={() => addToCart(p.id, 1, p.brand)}
                        className="rounded-lg bg-ink-900 p-2 text-white hover:bg-brand-600 disabled:opacity-40"
                        title="Add to cart"
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {m.suggestedAction && (
                <button
                  type="button"
                  onClick={() => {
                    setAssistantOpen(false);
                    if (m.suggestedAction.type === 'mission') {
                      navigate(`/mission?goal=${encodeURIComponent(m.suggestedAction.goal)}`);
                    } else {
                      navigate(m.suggestedAction.to);
                    }
                  }}
                  className="mt-2 inline-flex items-center gap-1 rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
                >
                  {m.suggestedAction.label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 rounded-2xl border border-ink-200 bg-ink-50 px-3.5 py-2.5 text-xs text-ink-500">
              <Sparkles className="h-3.5 w-3.5 animate-pulse text-brand-600" />
              Searching live catalogue &amp; compatibility rules…
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick prompts */}
        <div className="flex gap-1.5 overflow-x-auto border-t border-ink-100 px-4 py-2">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => sendMessage(q)}
              className="shrink-0 rounded-full border border-ink-200 bg-white px-2.5 py-1 text-[11px] font-medium text-ink-600 hover:border-brand-300 hover:text-brand-700"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 border-t border-ink-200 bg-white p-3"
        >
          <button
            type="button"
            onClick={() => openVoice('assistant')}
            className="rounded-xl p-2 text-ink-500 hover:bg-ink-100 hover:text-brand-600"
            title="Speak to AI Assistant"
          >
            <Mic className="h-4 w-4" />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about any product, budget, or setup…"
            className="input-field py-2 text-xs"
          />
          <button type="submit" disabled={busy || !input.trim()} className="btn-primary p-2.5">
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="bg-ink-50 px-4 py-1.5 text-center text-[10px] text-ink-400">
          Assistant never places orders or payments without your explicit approval.
        </p>
      </aside>
    </div>
  );
}
