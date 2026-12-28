import React from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatINR } from '../lib/format.js';

export default function CompatibilityBadge({ compatibility, compact = false }) {
  if (!compatibility) return null;
  const { status, summary, issues = [], checksPassed = [], suggestions = [] } = compatibility;

  const styleMap = {
    compatible: {
      wrap: 'border-emerald-200 bg-emerald-50/70',
      icon: CheckCircle2,
      iconColor: 'text-emerald-600',
      title: 'text-emerald-900',
      badge: 'bg-emerald-600 text-white',
      label: 'Fully Compatible',
    },
    warning: {
      wrap: 'border-amber-200 bg-amber-50/80',
      icon: AlertTriangle,
      iconColor: 'text-amber-600',
      title: 'text-amber-900',
      badge: 'bg-amber-500 text-white',
      label: 'Check Advisory',
    },
    incompatible: {
      wrap: 'border-rose-200 bg-rose-50/80',
      icon: XCircle,
      iconColor: 'text-rose-600',
      title: 'text-rose-900',
      badge: 'bg-rose-600 text-white',
      label: 'Incompatibility Found',
    },
  };

  const s = styleMap[status] || styleMap.compatible;
  const Icon = s.icon;

  return (
    <div className={`rounded-2xl border p-4 ${s.wrap}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon className={`h-5 w-5 shrink-0 ${s.iconColor}`} />
          <span className={`text-sm font-bold ${s.title}`}>Compatibility Engine</span>
        </div>
        <span className={`badge ${s.badge}`}>{s.label}</span>
      </div>
      <p className="mt-1.5 text-xs text-ink-700">{summary}</p>

      {!compact && (
        <div className="mt-3 space-y-2">
          {issues.map((issue, idx) => (
            <div
              key={`${issue.code}_${idx}`}
              className="flex items-start gap-2 rounded-xl border border-black/5 bg-white/80 p-2.5 text-xs"
            >
              {issue.severity === 'hard_incompatibility' ? (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              ) : issue.severity === 'warning_needs_adapter' ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              )}
              <div>
                <div className="font-semibold text-ink-900">{issue.title}</div>
                <div className="mt-0.5 text-ink-600">{issue.detail}</div>
              </div>
            </div>
          ))}

          {checksPassed.length > 0 && (
            <div className="space-y-1 pt-1">
              {checksPassed.slice(0, 4).map((msg, i) => (
                <div key={i} className="flex items-center gap-1.5 text-xs text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2 border-t border-black/5 pt-2.5">
              {suggestions.map((sug, i) => (
                <Link
                  key={i}
                  to={`/products/${sug.productId}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 shadow-sm hover:bg-brand-50"
                >
                  <span>Fix: {sug.label}</span>
                  <span className="text-ink-500">({formatINR(sug.price)})</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
