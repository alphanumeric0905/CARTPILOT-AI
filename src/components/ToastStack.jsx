import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';

export default function ToastStack() {
  const { toasts, dismissToast } = useStore();
  if (!toasts.length) return null;

  return (
    <div className="fixed right-4 top-20 z-50 flex flex-col gap-2">
      {toasts.map((t) => {
        const tone =
          t.type === 'success'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : t.type === 'error'
            ? 'border-rose-200 bg-rose-50 text-rose-900'
            : t.type === 'warning'
            ? 'border-amber-200 bg-amber-50 text-amber-900'
            : 'border-ink-200 bg-white text-ink-900';
        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error' || t.type === 'warning'
            ? AlertCircle
            : Info;
        return (
          <div
            key={t.id}
            className={`flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-soft ${tone}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{t.message}</span>
            <button type="button" onClick={() => dismissToast(t.id)} className="opacity-60 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
