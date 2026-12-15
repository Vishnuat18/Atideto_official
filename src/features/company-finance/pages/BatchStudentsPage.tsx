import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  History,
  Pencil,
  Search,
} from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { EditBatchFeeSheet } from '../components/EditBatchFeeSheet';
import { ModifyAssignedFeeSheet } from '../components/ModifyAssignedFeeSheet';
import { RecordPaymentSheet } from '../components/RecordPaymentSheet';
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceLoadingSkeleton,
  StatusPill,
} from '../components/StateFeedback';
import { StudentPaymentDetailSheet } from '../components/StudentPaymentDetailSheet';
import {
  getErrorMessage,
  isSessionExpiredError,
  useFinanceStudents,
} from '../hooks/useFinanceQueries';
import type {
  FinanceMetaDto,
  StudentFinanceLedgerDto,
  StudentPaymentFilter,
} from '../types/finance';
import {
  decodeBatchRouteKey,
  formatPaise,
  getPaymentStatusMeta,
} from '../utilities/formatters';

interface BatchStudentsPageProps {
  meta: FinanceMetaDto | undefined;
  onRequireSignIn: () => void;
}

const FILTER_OPTIONS: { value: StudentPaymentFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'partially_paid', label: 'Partial' },
  { value: 'fully_paid', label: 'Paid' },
  { value: 'fee_not_set', label: 'Not Set' },
  { value: 'waived', label: 'Waived' },
];

export function BatchStudentsPage({ meta, onRequireSignIn }: BatchStudentsPageProps) {
  const { batchId } = useParams<{ batchId: string }>();
  const batchName = decodeBatchRouteKey(batchId);
  const [searchParams, setSearchParams] = useSearchParams();

  const fromQuery = searchParams.get('fromQuery') || '';
  const backUrl = `/finance/internships${fromQuery ? `?${fromQuery}` : ''}`;

  const [statusFilter, setStatusFilter] = useState<StudentPaymentFilter>(() => {
    const p = searchParams.get('status') as StudentPaymentFilter | null;
    return FILTER_OPTIONS.some((o) => o.value === p) ? (p as StudentPaymentFilter) : 'all';
  });
  const [search, setSearch] = useState(() => searchParams.get('q') || '');

  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [payStudent, setPayStudent] = useState<StudentFinanceLedgerDto | null>(null);
  const [modifyFeeStudent, setModifyFeeStudent] = useState<StudentFinanceLedgerDto | null>(null);
  const [editBatchOpen, setEditBatchOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(40);

  const isUnassigned = batchName === 'Unassigned Batch';
  const studentsQuery = useFinanceStudents(isUnassigned ? {} : { batch: batchName });

  const batchStudents = useMemo(() => {
    const raw = studentsQuery.data?.students || [];
    return isUnassigned
      ? raw.filter((s) => !s.batch || !s.batch.trim())
      : raw.filter((s) => s.batch === batchName);
  }, [studentsQuery.data?.students, isUnassigned, batchName]);

  const batchStats = useMemo(() => {
    const fees: number[] = [];
    let hasUnset = false;
    const acc = batchStudents.reduce(
      (totals, st) => {
        totals.total += 1;
        if (st.feeWaived) {
          totals.waived += 1;
        } else if (st.assignedFeePaise === null) {
          totals.feeNotSet += 1;
          hasUnset = true;
        } else {
          fees.push(st.assignedFeePaise);
          totals.assigned += st.assignedFeePaise;
          totals.outstanding += st.outstandingPaise;
        }
        totals.collected += st.paidAmountPaise;
        return totals;
      },
      { total: 0, assigned: 0, collected: 0, outstanding: 0, feeNotSet: 0, waived: 0 }
    );
    const uniformFeePaise =
      !hasUnset && fees.length > 0 && fees.every((f) => f === fees[0]) ? fees[0] : null;
    return { ...acc, uniformFeePaise };
  }, [batchStudents]);

  const updateFilter = (nextStatus: StudentPaymentFilter) => {
    setStatusFilter(nextStatus);
    setVisibleCount(40);
    const next = new URLSearchParams(searchParams);
    next.set('status', nextStatus);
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

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return batchStudents
      .filter((st) => {
        switch (statusFilter) {
          case 'pending':
            return !st.feeWaived && st.assignedFeePaise !== null && st.outstandingPaise > 0;
          case 'partially_paid':
            return st.paymentStatus === 'Partially Paid';
          case 'fully_paid':
            return st.paymentStatus === 'Fully Paid';
          case 'fee_not_set':
            return st.paymentStatus === 'Fee Not Set';
          case 'waived':
            return st.feeWaived || st.paymentStatus === 'Waived';
          default:
            return true;
        }
      })
      .filter(
        (st) =>
          !q ||
          st.name.toLowerCase().includes(q) ||
          st.studentId.toLowerCase().includes(q) ||
          (st.registerNumber || '').toLowerCase().includes(q)
      );
  }, [batchStudents, statusFilter, search]);

  const permissions = meta?.permissions;

  if (studentsQuery.isLoading) {
    return <FinanceLoadingSkeleton rows={5} />;
  }

  if (studentsQuery.isError) {
    return (
      <FinanceErrorState
        message={getErrorMessage(studentsQuery.error)}
        isUnauthorized={isSessionExpiredError(studentsQuery.error)}
        onRetry={() => studentsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Aligned Batch Header */}
      <div className="space-y-2.5">
        <Link
          to={backUrl}
          className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#667085] hover:text-[#17202D]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Batches</span>
        </Link>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-[#17202D] truncate">
                {batchName}
              </h1>
              <div className="text-xs text-[#667085] mt-0.5">
                {batchStats.total} student{batchStats.total === 1 ? '' : 's'}
              </div>
            </div>

            {permissions?.canModifyStudentFee && (
              <button
                type="button"
                onClick={() => setEditBatchOpen(true)}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-xs font-medium text-[#17202D] hover:bg-slate-100 shrink-0 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Total</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#E5E7EB] text-xs">
            <div>
              <div className="text-[11px] text-[#667085]">Total</div>
              <div className="font-semibold text-[#17202D] tabular-nums mt-0.5 whitespace-nowrap">
                {formatPaise(batchStats.assigned)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#667085]">Collected</div>
              <div className="font-semibold text-[#167647] tabular-nums mt-0.5 whitespace-nowrap">
                {formatPaise(batchStats.collected)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#667085]">Pending</div>
              <div className="font-semibold text-[#B42318] tabular-nums mt-0.5 whitespace-nowrap">
                {formatPaise(batchStats.outstanding)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5">
          {FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateFilter(opt.value)}
                className={`min-h-[38px] sm:min-h-[34px] px-3 rounded-lg border text-xs font-medium cursor-pointer text-center ${
                  active
                    ? 'bg-[#17202D] text-white border-[#17202D]'
                    : 'bg-white text-[#667085] border-[#E5E7EB] hover:text-[#17202D]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search student name or ID..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
          />
        </div>
      </div>

      {/* Students List */}
      {filteredStudents.length === 0 ? (
        <FinanceEmptyState
          title="No students matched"
          description="Try clearing search or switching to All."
          actionLabel={statusFilter !== 'all' ? 'View All' : undefined}
          onAction={statusFilter !== 'all' ? () => updateFilter('all') : undefined}
        />
      ) : (
        <div className="space-y-2.5">
          {filteredStudents.slice(0, visibleCount).map((st) => {
            const canRecord =
              permissions?.canRecordPayment &&
              !st.feeWaived &&
              st.assignedFeePaise !== null &&
              st.outstandingPaise > 0;

            return (
              <div
                key={st.studentId}
                className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailStudentId(st.studentId)}
                    className="min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <div className="text-sm font-semibold text-[#17202D] group-hover:underline truncate">
                      {st.name}
                    </div>
                    <div className="text-[11px] text-[#667085] mt-0.5 truncate">
                      {st.studentId}
                      {st.registerNumber ? ` · ${st.registerNumber}` : ''}
                    </div>
                  </button>
                  <StatusPill badge={getPaymentStatusMeta(st.paymentStatus)} />
                </div>

                {/* Single Aligned 3-Column Metrics Row */}
                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#E5E7EB] text-xs">
                  <div>
                    <div className="text-[11px] text-[#667085]">Total</div>
                    <div className="font-semibold text-[#17202D] tabular-nums mt-0.5 whitespace-nowrap">
                      {st.feeWaived
                        ? 'Waived'
                        : st.assignedFeePaise !== null
                        ? formatPaise(st.assignedFeePaise)
                        : 'Not Set'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#667085]">Paid</div>
                    <div className="font-semibold text-[#167647] tabular-nums mt-0.5 whitespace-nowrap">
                      {formatPaise(st.paidAmountPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#667085]">Due</div>
                    <div
                      className={`font-semibold tabular-nums mt-0.5 whitespace-nowrap ${
                        st.outstandingPaise > 0 ? 'text-[#B42318]' : 'text-[#17202D]'
                      }`}
                    >
                      {formatPaise(st.outstandingPaise)}
                    </div>
                  </div>
                </div>

                {/* Clean Single-Row Action Strip */}
                <div className="flex items-center gap-2 pt-0.5">
                  {canRecord && (
                    <button
                      type="button"
                      onClick={() => setPayStudent(st)}
                      className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 px-3 rounded-lg bg-[#17202D] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <CreditCard className="w-3.5 h-3.5 shrink-0" />
                      <span>Pay</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailStudentId(st.studentId)}
                    className={`min-h-[40px] ${
                      canRecord ? 'px-3' : 'flex-1'
                    } inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer whitespace-nowrap`}
                  >
                    <History className="w-3.5 h-3.5 shrink-0" />
                    <span>History</span>
                  </button>
                  {permissions?.canModifyStudentFee && (
                    <button
                      type="button"
                      onClick={() => setModifyFeeStudent(st)}
                      aria-label={`Edit total fee for ${st.name}`}
                      className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {filteredStudents.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 40)}
              className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
            >
              Show More ({filteredStudents.length - visibleCount} remaining)
            </button>
          )}
        </div>
      )}

      {/* Sheets */}
      <StudentPaymentDetailSheet
        open={Boolean(detailStudentId)}
        onClose={() => setDetailStudentId(null)}
        studentId={detailStudentId}
        permissions={permissions}
        onOpenRecordPayment={(st) => {
          setDetailStudentId(null);
          setPayStudent(st);
        }}
        onOpenModifyFee={(st) => {
          setDetailStudentId(null);
          setModifyFeeStudent(st);
        }}
        onRequireSignIn={onRequireSignIn}
      />

      <RecordPaymentSheet
        open={Boolean(payStudent)}
        onClose={() => setPayStudent(null)}
        student={payStudent}
        onRequireSignIn={onRequireSignIn}
      />

      <ModifyAssignedFeeSheet
        open={Boolean(modifyFeeStudent)}
        onClose={() => setModifyFeeStudent(null)}
        student={modifyFeeStudent}
        onRequireSignIn={onRequireSignIn}
      />

      <EditBatchFeeSheet
        open={editBatchOpen}
        onClose={() => setEditBatchOpen(false)}
        batchName={batchName}
        studentCount={batchStats.total}
        currentPerStudentFeePaise={batchStats.uniformFeePaise}
        waivedCount={batchStats.waived}
        onRequireSignIn={onRequireSignIn}
      />
    </div>
  );
}
