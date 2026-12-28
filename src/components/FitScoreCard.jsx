import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, HelpCircle, XCircle } from 'lucide-react';

export default function FitScoreCard({ fit, title = 'Requirement Fit Score' }) {
  const [expanded, setExpanded] = useState(false);
  if (!fit) return null;

  const scoreColor = !fit.suitable
    ? 'text-rose-600 border-rose-200 bg-rose-50'
    : fit.score >= 85
    ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
    : fit.score >= 70
    ? 'text-brand-700 border-brand-200 bg-brand-50'
    : 'text-amber-700 border-amber-200 bg-amber-50';

  const barColor = !fit.suitable
    ? 'bg-rose-500'
    : fit.score >= 85
    ? 'bg-emerald-500'
    : fit.score >= 70
    ? 'bg-brand-600'
    : 'bg-amber-500';

  return (
    <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border font-display text-sm font-extrabold tabular-nums ${scoreColor}`}>
            {fit.score}
          </div>
          <div>
            <div className="text-xs font-bold text-ink-900">{title}</div>
            <div className={`text-[11px] font-semibold ${fit.suitable ? 'text-emerald-700' : 'text-rose-600'}`}>
              {fit.grade}
              {!fit.suitable && ' — Hard constraint failed'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-700 shadow-sm hover:bg-ink-100"
        >
          {expanded ? 'Hide' : 'Breakdown'}
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {!fit.suitable && fit.hardViolations?.length > 0 && (
        <div className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700">
          Unsuitable: {fit.hardViolations.join(' · ')}
        </div>
      )}

      {expanded && (
        <div className="mt-3 space-y-3 border-t border-ink-200 pt-3 text-xs">
          {/* Deterministic category bars */}
          <div className="space-y-2">
            {(fit.breakdown || []).map((b) => (
              <div key={b.label}>
                <div className="mb-0.5 flex justify-between text-[11px] text-ink-600">
                  <span>{b.label}</span>
                  <span className="font-semibold text-ink-900 tabular-nums">
                    {b.score}/{b.max}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-200">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${Math.min(100, (b.score / b.max) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {fit.satisfied?.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-emerald-800">Satisfied</div>
              {fit.satisfied.map((s, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-ink-700">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{s}</span>
                </div>
              ))}
            </div>
          )}

          {fit.partial?.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-amber-800">Partially Satisfied</div>
              {fit.partial.map((s, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-ink-700">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>{s}</span>
                </div>
              ))}
            </div>
          )}

          {fit.mismatches?.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-rose-700">Mismatches</div>
              {fit.mismatches.map((s, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-rose-700">
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{s}</span>
                </div>
              ))}
            </div>
          )}

          {fit.missingInfo?.length > 0 && (
            <div className="space-y-1">
              <div className="font-semibold text-ink-600">Missing Info</div>
              {fit.missingInfo.map((s, i) => (
                <div key={i} className="flex items-start gap-1.5 text-[11px] text-ink-500">
                  <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{s}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
