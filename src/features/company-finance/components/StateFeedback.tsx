import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { AccessibleStatusBadge } from '../utilities/formatters';

export function FinanceLoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading financial records">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-24 rounded-xl border border-[#E5E7EB] bg-white p-4 animate-pulse"
          >
            <div className="h-3 w-20 rounded bg-slate-200" />
            <div className="mt-3 h-6 w-28 rounded bg-slate-200" />
          </div>
        ))}
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="h-16 rounded-xl border border-[#E5E7EB] bg-white p-4 animate-pulse flex items-center justify-between"
          >
            <div className="space-y-2">
              <div className="h-3.5 w-36 rounded bg-slate-200" />
              <div className="h-2.5 w-24 rounded bg-slate-100" />
            </div>
            <div className="h-5 w-16 rounded bg-slate-200" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function FinanceErrorState({
  message,
  isUnauthorized = false,
  isForbidden = false,
  onRetry,
}: {
  message: string;
  isUnauthorized?: boolean;
  isForbidden?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/80 p-5 space-y-3">
      <div className="flex items-start gap-3">
        {isUnauthorized || isForbidden ? (
          <Lock className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" />
        ) : (
          <AlertCircle className="w-5 h-5 text-[#B42318] shrink-0 mt-0.5" />
        )}
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#17202D]">
            {isUnauthorized
              ? 'Your session has expired'
              : isForbidden
              ? 'Access restricted'
              : 'Could not load financial data'}
          </h3>
          <p className="text-xs text-[#667085] leading-relaxed">{message}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {isUnauthorized ? (
          <Link
            to="/login"
            className="min-h-[44px] inline-flex items-center px-4 rounded-lg bg-[#17202D] text-white text-xs font-medium hover:bg-slate-800 transition-colors"
          >
            Sign In Again
          </Link>
        ) : (
          onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 rounded-lg bg-white border border-[#E5E7EB] text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          )
        )}
      </div>
    </div>
  );
}

export function FinanceEmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-[#E5E7EB] bg-white p-6 text-center space-y-2.5">
      <div className="mx-auto w-10 h-10 rounded-xl bg-[#F7F8FA] border border-[#E5E7EB] flex items-center justify-center text-[#667085]">
        <Inbox className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-[#17202D]">{title}</p>
        <p className="text-xs text-[#667085] max-w-sm mx-auto">{description}</p>
      </div>
      {actionLabel && onAction && (
        <div className="pt-1">
          <button
            type="button"
            onClick={onAction}
            className="min-h-[44px] inline-flex items-center justify-center px-4 rounded-lg bg-[#17202D] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
          >
            {actionLabel}
          </button>
        </div>
      )}
    </div>
  );
}

export function StatusPill({ badge }: { badge: AccessibleStatusBadge }) {
  const Icon =
    badge.tone === 'positive'
      ? CheckCircle2
      : badge.tone === 'negative'
      ? XCircle
      : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium whitespace-nowrap ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{badge.label}</span>
    </span>
  );
}
