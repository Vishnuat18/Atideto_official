import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Pencil,
  Search,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { EditBatchFeeSheet } from '../components/EditBatchFeeSheet';
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceLoadingSkeleton,
} from '../components/StateFeedback';
import {
  getErrorMessage,
  isSessionExpiredError,
  useFinanceBatches,
} from '../hooks/useFinanceQueries';
import type { BatchFilterMode, FinanceBatchDto, FinanceMetaDto } from '../types/finance';
import {
  encodeBatchRouteKey,
  formatPaise,
} from '../utilities/formatters';

interface InternshipBatchesPageProps {
  meta?: FinanceMetaDto;
  onRequireSignIn?: () => void;
}

export function InternshipBatchesPage({ meta, onRequireSignIn }: InternshipBatchesPageProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMode: BatchFilterMode =
    searchParams.get('filter') === 'all' ? 'all' : 'outstanding';
  const [mode, setMode] = useState<BatchFilterMode>(initialMode);
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [batchMonth, setBatchMonth] = useState(() => searchParams.get('month') || 'all');
  const [visibleCount, setVisibleCount] = useState(40);
  const [editBatch, setEditBatch] = useState<FinanceBatchDto | null>(null);

  const batchesQuery = useFinanceBatches();
  const batches = useMemo(() => batchesQuery.data?.batches || [], [batchesQuery.data?.batches]);
  const awaitingSyncQr = useMemo(
    () => batchesQuery.data?.awaitingSyncQrBatches || [],
    [batchesQuery.data?.awaitingSyncQrBatches]
  );
  const canModifyFee = Boolean(meta?.permissions?.canModifyStudentFee);

  const updateMode = (nextMode: BatchFilterMode) => {
    setMode(nextMode);
    setVisibleCount(40);
    const next = new URLSearchParams(searchParams);
    next.set('filter', nextMode);
    setSearchParams(next, { replace: true });
  };

  const handleSearchChange = (val: string) => {
    setSearch(val);
    setVisibleCount(40);
    const next = new URLSearchParams(searchParams);
    if (val) next.set('q', val);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  };

  const monthOptions = useMemo(() => {
    const months = new Set<string>();
    batches.forEach((b) => {
      if (b.latestEnrolledDate && b.latestEnrolledDate.length >= 7) {
        months.add(b.latestEnrolledDate.slice(0, 7));
      }
    });
    return Array.from(months).sort().reverse();
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batches
      .filter((b) => (mode === 'outstanding' ? b.outstandingPaise > 0 || b.outstandingCount > 0 : true))
      .filter((b) => (batchMonth === 'all' ? true : (b.latestEnrolledDate || '').startsWith(batchMonth)))
      .filter(
        (b) =>
          !q ||
          b.batch.toLowerCase().includes(q) ||
          b.college.toLowerCase().includes(q) ||
          b.domain.toLowerCase().includes(q)
      );
  }, [batches, mode, batchMonth, search]);

  if (batchesQuery.isLoading) {
    return <FinanceLoadingSkeleton rows={4} />;
  }

  if (batchesQuery.isError) {
    return (
      <FinanceErrorState
        message={getErrorMessage(batchesQuery.error)}
        isUnauthorized={isSessionExpiredError(batchesQuery.error)}
        onRetry={() => batchesQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg sm:text-xl font-semibold text-[#17202D]">
          Internship Payments
        </h1>
      </div>

      {/* Mode Toggle & Search */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-[#E5E7EB] max-w-md">
          <button
            type="button"
            onClick={() => updateMode('outstanding')}
            className={`min-h-[42px] sm:min-h-[36px] rounded-lg text-xs font-medium cursor-pointer ${
              mode === 'outstanding'
                ? 'bg-[#17202D] text-white'
                : 'text-[#667085] hover:text-[#17202D]'
            }`}
          >
            Pending
          </button>
          <button
            type="button"
            onClick={() => updateMode('all')}
            className={`min-h-[42px] sm:min-h-[36px] rounded-lg text-xs font-medium cursor-pointer ${
              mode === 'all'
                ? 'bg-[#17202D] text-white'
                : 'text-[#667085] hover:text-[#17202D]'
            }`}
          >
            All Batches ({batches.length})
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search batch, college, or domain..."
              className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </div>
          <select
            value={batchMonth}
            onChange={(e) => {
              setBatchMonth(e.target.value);
              setVisibleCount(40);
              const next = new URLSearchParams(searchParams);
              if (e.target.value !== 'all') next.set('month', e.target.value);
              else next.delete('month');
              setSearchParams(next, { replace: true });
            }}
            aria-label="Filter by enrollment month"
            className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
          >
            <option value="all">All Months</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Awaiting Synchronization QR Entries */}
      {awaitingSyncQr.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#9A650D] shrink-0" />
            <div className="text-xs font-medium text-[#17202D] truncate">
              {awaitingSyncQr.length} QR batch{awaitingSyncQr.length > 1 ? 'es' : ''} awaiting ERP import
            </div>
          </div>
          <Link
            to="/admin"
            className="min-h-[36px] px-3 inline-flex items-center rounded-lg border border-amber-300 bg-white text-xs font-medium text-[#17202D] hover:bg-amber-50 shrink-0"
          >
            Import in ERP
          </Link>
        </div>
      )}

      {filteredBatches.length === 0 ? (
        <FinanceEmptyState
          title={
            mode === 'outstanding'
              ? 'No batches with pending dues'
              : 'No internship batches matched'
          }
          description="Try switching to All Batches or clearing filters."
          actionLabel={mode === 'outstanding' ? 'Show All Batches' : undefined}
          onAction={mode === 'outstanding' ? () => updateMode('all') : undefined}
        />
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredBatches.slice(0, visibleCount).map((b) => {
              const returnQuery = searchParams.toString();
              const targetUrl = `/finance/internships/${encodeBatchRouteKey(b.batch)}${
                returnQuery ? `?fromQuery=${encodeURIComponent(returnQuery)}` : ''
              }`;

              return (
                <div
                  key={b.batch}
                  className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(targetUrl)}
                      className="min-w-0 flex-1 text-left cursor-pointer group"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#17202D] group-hover:underline truncate">
                          {b.batch}
                        </span>
                        <ChevronRight className="w-4 h-4 text-[#667085] shrink-0" />
                      </div>
                      <div className="text-xs text-[#667085] truncate mt-0.5">
                        {b.college} · {b.domain}
                      </div>
                    </button>

                    {canModifyFee && (
                      <button
                        type="button"
                        onClick={() => setEditBatch(b)}
                        aria-label={`Edit total payment for ${b.batch}`}
                        className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-xs font-medium text-[#17202D] hover:bg-slate-100 shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Total</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate(targetUrl)}
                    className="w-full text-left grid grid-cols-4 gap-2 pt-2.5 border-t border-[#E5E7EB] text-xs cursor-pointer"
                  >
                    <div>
                      <div className="text-[11px] text-[#667085]">Students</div>
                      <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
                        {b.studentCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#667085]">Total Fee</div>
                      <div className="font-semibold text-[#17202D] tabular-nums mt-0.5 whitespace-nowrap">
                        {formatPaise(b.expectedPaise)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#667085]">Collected</div>
                      <div className="font-semibold text-[#167647] tabular-nums mt-0.5 whitespace-nowrap">
                        {formatPaise(b.collectedPaise)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#667085]">Pending</div>
                      <div
                        className={`font-semibold tabular-nums mt-0.5 whitespace-nowrap ${
                          b.outstandingPaise > 0 ? 'text-[#B42318]' : 'text-[#167647]'
                        }`}
                      >
                        {formatPaise(b.outstandingPaise)}
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
          {filteredBatches.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 40)}
              className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
            >
              Show More ({filteredBatches.length - visibleCount} remaining)
            </button>
          )}
        </div>
      )}

      {editBatch && (
        <EditBatchFeeSheet
          open={Boolean(editBatch)}
          onClose={() => setEditBatch(null)}
          batchName={editBatch.batch}
          studentCount={editBatch.studentCount}
          currentPerStudentFeePaise={editBatch.perStudentFeePaise ?? null}
          waivedCount={editBatch.waivedCount}
          onRequireSignIn={onRequireSignIn}
        />
      )}
    </div>
  );
}
