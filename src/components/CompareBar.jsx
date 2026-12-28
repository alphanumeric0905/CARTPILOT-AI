import React from 'react';
import { Link } from 'react-router-dom';
import { GitCompare, X } from 'lucide-react';
import { useStore } from '../context/StoreContext.jsx';

export default function CompareBar() {
  const { compareIds, clearCompare } = useStore();
  if (!compareIds.length) return null;

  return (
    <div className="fixed bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-ink-700 bg-ink-950/95 px-4 py-2.5 text-white shadow-elevated backdrop-blur">
      <GitCompare className="h-4 w-4 text-cyan-400" />
      <span className="text-xs font-semibold">
        {compareIds.length}/4 product{compareIds.length > 1 ? 's' : ''} queued to compare
      </span>
      <Link
        to="/compare"
        className="rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-brand-500"
      >
        Compare & Check Compatibility
      </Link>
      <button
        type="button"
        onClick={clearCompare}
        className="rounded-lg p-1 text-ink-400 hover:bg-white/10 hover:text-white"
        title="Clear compare list"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
