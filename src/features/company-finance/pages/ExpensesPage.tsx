import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Paperclip,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { ExpenseDetailSheet } from '../components/ExpenseDetailSheet';
import { PeriodFilterBar } from '../components/PeriodFilterBar';
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceLoadingSkeleton,
  StatusPill,
} from '../components/StateFeedback';
import {
  getErrorMessage,
  isForbiddenError,
  isSessionExpiredError,
  useExpensesList,
  useMemberExpenseSummary,
} from '../hooks/useFinanceQueries';
import {
  CANONICAL_EXPENSE_CATEGORIES,
  type CompanyExpenseDto,
  type ExpenseScopeMode,
  type FinanceMetaDto,
  type FinancePeriodPreset,
} from '../types/finance';
import {
  formatPaise,
  formatShortIstDate,
  getExpenseStatusMeta,
  getTodayIstDate,
} from '../utilities/formatters';

interface ExpensesPageProps {
  meta: FinanceMetaDto | undefined;
  onQuickAddExpense: () => void;
  onEditExpense: (expense: CompanyExpenseDto) => void;
  onRequireSignIn: () => void;
}

export function ExpensesPage({
  meta,
  onQuickAddExpense,
  onEditExpense,
  onRequireSignIn,
}: ExpensesPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const canViewCompany = Boolean(meta?.permissions?.canViewCompanyExpenses);

  const [scope, setScope] = useState<ExpenseScopeMode>(() =>
    searchParams.get('scope') === 'company' ? 'company' : 'mine'
  );
  const [period, setPeriod] = useState<FinancePeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState(() => getTodayIstDate());
  const [customEnd, setCustomEnd] = useState(() => getTodayIstDate());

  const [memberFilter, setMemberFilter] = useState<string>(
    () => searchParams.get('memberId') || 'all'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState<string>('');
  const [selectedExpenseId, setSelectedExpenseId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState<number>(40);
  const listAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const paramScope = searchParams.get('scope');
    const paramMember = searchParams.get('memberId');
    if (paramScope === 'company' && canViewCompany) {
      setScope('company');
      if (paramMember) setMemberFilter(paramMember);
    }
  }, [searchParams, canViewCompany]);

  const effectiveScope: ExpenseScopeMode =
    scope === 'company' && canViewCompany ? 'company' : 'mine';

  useEffect(() => {
    setVisibleCount(40);
  }, [effectiveScope, period, customStart, customEnd, memberFilter, categoryFilter, statusFilter, search]);

  const expensesQuery = useExpensesList(
    effectiveScope,
    {
      period,
      customStart,
      customEnd,
      memberId: memberFilter,
      category: categoryFilter,
      status: statusFilter,
      search,
    },
    Boolean(meta)
  );

  const memberSummaryQuery = useMemberExpenseSummary(
    period,
    customStart,
    customEnd,
    effectiveScope === 'company' && canViewCompany
  );

  const expenses = useMemo(() => expensesQuery.data?.expenses || [], [expensesQuery.data?.expenses]);
  const membersSummary = useMemo(
    () => memberSummaryQuery.data?.members || [],
    [memberSummaryQuery.data?.members]
  );
  const categoryOptions =
    meta?.categories && meta.categories.length > 0
      ? meta.categories
      : [...CANONICAL_EXPENSE_CATEGORIES];

  // Switch cleanly preserving selected reporting period
  const handleScopeSwitch = (nextScope: ExpenseScopeMode) => {
    if (nextScope === 'company' && !canViewCompany) return;
    setScope(nextScope);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('scope', nextScope);
    if (nextScope === 'mine') {
      nextParams.delete('memberId');
      setMemberFilter('all');
    }
    setSearchParams(nextParams, { replace: true });
  };

  // Summary metrics for active view (rejected/voided never included in active spending totals)
  const summaryStats = useMemo(() => {
    let activeTotalPaise = 0;
    let approvedPaise = 0;
    let pendingPaise = 0;
    let rejectedPaise = 0;
    const categoryTotals = new Map<string, number>();

    for (const exp of expenses) {
      if (exp.status === 'rejected') {
        rejectedPaise += exp.amountPaise;
        continue;
      }
      activeTotalPaise += exp.amountPaise;
      if (exp.status === 'approved') approvedPaise += exp.amountPaise;
      else pendingPaise += exp.amountPaise;

      categoryTotals.set(
        exp.category,
        (categoryTotals.get(exp.category) || 0) + exp.amountPaise
      );
    }

    const byCategory = Array.from(categoryTotals.entries())
      .map(([category, totalPaise]) => ({ category, totalPaise }))
      .sort((a, b) => b.totalPaise - a.totalPaise);

    return {
      count: expenses.length,
      activeTotalPaise,
      approvedPaise,
      pendingPaise,
      rejectedPaise,
      byCategory,
    };
  }, [expenses]);

  // Reverse-chronological sorting + windowed slice for 1,000+ record mobile fluidity
  const sortedExpenses = useMemo(() => {
    return [...expenses].sort((a, b) => {
      const da = a.expenseDate || a.date || '';
      const db = b.expenseDate || b.date || '';
      return db.localeCompare(da);
    });
  }, [expenses]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, CompanyExpenseDto[]>();
    for (const exp of sortedExpenses.slice(0, visibleCount)) {
      const dKey = (exp.expenseDate || exp.date || '').slice(0, 10) || 'Undated';
      const arr = groups.get(dKey) || [];
      arr.push(exp);
      groups.set(dKey, arr);
    }
    return Array.from(groups.entries());
  }, [sortedExpenses, visibleCount]);

  const companyMemberTotalPaise = membersSummary.reduce(
    (s, m) => s + Number(m.recordedPaise || 0),
    0
  );

  const selectedMemberLabel = useMemo(() => {
    if (memberFilter === 'all') return null;
    if (memberFilter === 'DIRECT_COMPANY') return 'Direct Company Expense';
    const foundSummary = membersSummary.find((m) => m.memberId === memberFilter);
    if (foundSummary) return foundSummary.memberName;
    const foundDirectory = (meta?.members || []).find((m) => m.memberId === memberFilter);
    return foundDirectory ? foundDirectory.name : memberFilter;
  }, [memberFilter, membersSummary, meta?.members]);

  return (
    <div className="space-y-4">
      {/* Header & Quick Add CTA */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg sm:text-xl font-semibold text-[#17202D]">
          {effectiveScope === 'mine' ? 'My Expenses' : 'Company Expenses'}
        </h1>

        {meta?.permissions?.canCreateExpense && (
          <button
            type="button"
            onClick={onQuickAddExpense}
            className="min-h-[42px] sm:min-h-[38px] px-3.5 rounded-lg bg-[#17202D] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense</span>
          </button>
        )}
      </div>

      {/* Segmented Toggle: [ My Expenses ] [ Company Expenses ] */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-[#E5E7EB] max-w-md">
        <button
          type="button"
          onClick={() => handleScopeSwitch('mine')}
          className={`min-h-[44px] sm:min-h-[38px] rounded-lg text-xs font-medium transition-none cursor-pointer ${
            effectiveScope === 'mine'
              ? 'bg-[#17202D] text-white'
              : 'text-[#667085] hover:text-[#17202D]'
          }`}
        >
          My Expenses
        </button>
        {canViewCompany ? (
          <button
            type="button"
            onClick={() => handleScopeSwitch('company')}
            className={`min-h-[44px] sm:min-h-[38px] rounded-lg text-xs font-medium transition-none cursor-pointer ${
              effectiveScope === 'company'
                ? 'bg-[#17202D] text-white'
                : 'text-[#667085] hover:text-[#17202D]'
            }`}
          >
            Company Expenses
          </button>
        ) : (
          <div className="min-h-[44px] sm:min-h-[38px] rounded-lg text-xs font-medium text-[#667085]/70 flex items-center justify-center">
            Company (Restricted)
          </div>
        )}
      </div>

      {/* Period Filter Bar (Preserved Across Scope Toggle) */}
      <PeriodFilterBar
        period={period}
        onPeriodChange={setPeriod}
        customStart={customStart}
        customEnd={customEnd}
        onCustomStartChange={setCustomStart}
        onCustomEndChange={setCustomEnd}
      />

      {/* Summary Strip */}
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
              {effectiveScope === 'mine'
                ? `${meta?.actor?.name || 'Member'} Total`
                : 'Filtered Company Total'}
            </div>
            <div className="text-2xl font-bold text-[#17202D] tabular-nums mt-0.5">
              {formatPaise(summaryStats.activeTotalPaise)}
            </div>
          </div>
          <div className="text-xs text-[#667085] tabular-nums">
            {summaryStats.count} {summaryStats.count === 1 ? 'entry' : 'entries'}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-[#E5E7EB] text-xs">
          <div>
            <div className="text-[#667085]">Approved</div>
            <div className="font-semibold text-[#167647] tabular-nums mt-0.5">
              {formatPaise(summaryStats.approvedPaise)}
            </div>
          </div>
          <div>
            <div className="text-[#667085]">Pending Review</div>
            <div className="font-semibold text-[#9A650D] tabular-nums mt-0.5">
              {formatPaise(summaryStats.pendingPaise)}
            </div>
          </div>
          <div>
            <div className="text-[#667085]">Rejected (Excl.)</div>
            <div className="font-semibold text-[#B42318] tabular-nums mt-0.5">
              {formatPaise(summaryStats.rejectedPaise)}
            </div>
          </div>
        </div>
      </section>

      {/* Member-wise Spending Breakdown (Company View Only) */}
      {effectiveScope === 'company' && canViewCompany && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#17202D]">Member Spending</h2>
              <span className="text-xs font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
                {formatPaise(companyMemberTotalPaise)}
              </span>
            </div>

            {memberSummaryQuery.isLoading ? (
              <div className="h-16 rounded-lg bg-slate-100 animate-pulse" />
            ) : membersSummary.length === 0 ? (
              <div className="text-xs text-[#667085] py-1">No member spending in window.</div>
            ) : (
              <div className="divide-y divide-[#E5E7EB]">
                {membersSummary.map((m) => {
                  const selected = memberFilter === m.memberId;
                  return (
                    <button
                      key={m.memberId}
                      type="button"
                      onClick={() => {
                        const next = selected ? 'all' : m.memberId;
                        setMemberFilter(next);
                        const sp = new URLSearchParams(searchParams);
                        sp.set('scope', 'company');
                        if (next === 'all') sp.delete('memberId');
                        else sp.set('memberId', next);
                        setSearchParams(sp, { replace: true });
                        if (next !== 'all' && typeof window !== 'undefined' && window.innerWidth < 1024) {
                          setTimeout(() => {
                            listAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 60);
                        }
                      }}
                      className={`w-full min-h-[44px] py-2 px-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#17202D] text-white' : 'hover:bg-[#F7F8FA] text-[#17202D]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <User
                          className={`w-4 h-4 shrink-0 ${
                            selected ? 'text-slate-300' : 'text-[#667085]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{m.memberName}</div>
                          <div
                            className={`text-[11px] truncate ${
                              selected ? 'text-slate-300' : 'text-[#667085]'
                            }`}
                          >
                            {m.totalCount} {m.totalCount === 1 ? 'entry' : 'entries'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-semibold tabular-nums">
                          {formatPaise(m.recordedPaise)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 opacity-70" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Category-wise Spending Breakdown */}
          <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
            <h2 className="text-sm font-semibold text-[#17202D]">Category-wise Breakdown</h2>
            {summaryStats.byCategory.length === 0 ? (
              <div className="text-xs text-[#667085] py-1">No active spending categories in window.</div>
            ) : (
              <div className="space-y-2.5">
                {summaryStats.byCategory.slice(0, 6).map((cat) => {
                  const pct =
                    summaryStats.activeTotalPaise > 0
                      ? Math.round((cat.totalPaise / summaryStats.activeTotalPaise) * 100)
                      : 0;
                  return (
                    <div key={cat.category} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#17202D] truncate">
                          {cat.category}
                        </span>
                        <span className="font-semibold text-[#17202D] tabular-nums shrink-0">
                          {formatPaise(cat.totalPaise)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#F7F8FA] overflow-hidden">
                        <div
                          className="h-full bg-[#17202D] rounded-full"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expenses..."
            className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by expense category"
          className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D]"
        >
          <option value="all">All Categories</option>
          {categoryOptions.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by approval status"
          className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D]"
        >
          <option value="all">All Statuses</option>
          <option value="approved">Approved</option>
          <option value="pending_review">Pending Review</option>
          <option value="rejected">Rejected / Voided</option>
        </select>
      </div>

      {effectiveScope === 'company' && selectedMemberLabel && (
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#17202D] text-white text-xs font-medium">
            <span>Member: {selectedMemberLabel}</span>
            <button
              type="button"
              onClick={() => {
                setMemberFilter('all');
                const sp = new URLSearchParams(searchParams);
                sp.delete('memberId');
                setSearchParams(sp, { replace: true });
              }}
              aria-label="Clear member filter"
              className="hover:text-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        </div>
      )}

      {/* Expense List */}
      <div ref={listAnchorRef} className="scroll-mt-4">
      {expensesQuery.isLoading ? (
        <FinanceLoadingSkeleton rows={4} />
      ) : expensesQuery.isError ? (
        <FinanceErrorState
          message={getErrorMessage(expensesQuery.error)}
          isUnauthorized={isSessionExpiredError(expensesQuery.error)}
          isForbidden={isForbiddenError(expensesQuery.error)}
          onRetry={() => expensesQuery.refetch()}
        />
      ) : groupedByDate.length === 0 ? (
        <FinanceEmptyState
          title="No expenses recorded for these filters"
          description={
            effectiveScope === 'mine'
              ? 'Record your company-related spending in seconds without switching accounts.'
              : 'No company expense entries matched your active filters.'
          }
          actionLabel={meta?.permissions?.canCreateExpense ? 'Add your first expense' : undefined}
          onAction={meta?.permissions?.canCreateExpense ? onQuickAddExpense : undefined}
        />
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateKey, items]) => (
            <div key={dateKey} className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#667085] px-1">
                {formatShortIstDate(dateKey, true)}
              </div>
              <div className="rounded-xl border border-[#E5E7EB] bg-white divide-y divide-[#E5E7EB]">
                {items.map((exp) => (
                  <button
                    key={exp.expenseId}
                    type="button"
                    onClick={() => setSelectedExpenseId(exp.expenseId)}
                    className="w-full min-h-[60px] px-4 py-3 text-left hover:bg-[#F7F8FA] transition-colors flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[#17202D]">
                          {exp.category}
                        </span>
                        <StatusPill badge={getExpenseStatusMeta(exp.status)} />
                        {exp.proofUrl && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] text-[#667085]">
                            <Paperclip className="w-3 h-3" />
                            <span>Receipt</span>
                          </span>
                        )}
                      </div>
                      {(exp.description || exp.title) &&
                        (exp.description || exp.title).trim().toLowerCase() !==
                          exp.category.trim().toLowerCase() && (
                          <div className="text-xs text-[#667085] line-clamp-1">
                            {exp.description || exp.title}
                          </div>
                        )}
                      {effectiveScope === 'company' && (
                        <div className="text-[11px] text-[#667085]">
                          Spent by:{' '}
                          <strong className="text-[#17202D] font-medium">
                            {exp.spentByMemberId === 'DIRECT_COMPANY'
                              ? 'Direct Company Expense'
                              : exp.spentByName || exp.spentByEmail || 'Direct Company Expense'}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          exp.status === 'rejected'
                            ? 'text-[#B42318] line-through'
                            : 'text-[#17202D]'
                        }`}
                      >
                        {formatPaise(exp.amountPaise)}
                      </span>
                      <ChevronRight className="w-4 h-4 text-[#667085]" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {sortedExpenses.length > visibleCount && (
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 40)}
              className="w-full min-h-[44px] rounded-xl border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
            >
              Show More Expenses ({sortedExpenses.length - visibleCount} remaining)
            </button>
          )}
        </div>
      )}
      </div>

      {/* Expense Details & Modification Sheet */}
      <ExpenseDetailSheet
        open={Boolean(selectedExpenseId)}
        onClose={() => setSelectedExpenseId(null)}
        expenseId={selectedExpenseId}
        actor={{
          memberId: meta?.actor?.memberId || null,
          email: meta?.actor?.email || '',
        }}
        permissions={meta?.permissions}
        onEditExpense={(exp) => onEditExpense(exp)}
        onRequireSignIn={onRequireSignIn}
      />
    </div>
  );
}
