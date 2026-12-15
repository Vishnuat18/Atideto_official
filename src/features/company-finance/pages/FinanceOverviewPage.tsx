import React, { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  CreditCard,
  Plus,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PeriodFilterBar } from '../components/PeriodFilterBar';
import {
  FinanceEmptyState,
  FinanceErrorState,
  FinanceLoadingSkeleton,
} from '../components/StateFeedback';
import {
  getErrorMessage,
  isSessionExpiredError,
  useFinanceActivity,
  useFinanceSummary,
  useMemberExpenseSummary,
} from '../hooks/useFinanceQueries';
import type { FinanceMetaDto, FinancePeriodPreset } from '../types/finance';
import {
  formatPaise,
  formatShortIstDate,
  getTodayIstDate,
} from '../utilities/formatters';

interface FinanceOverviewPageProps {
  meta: FinanceMetaDto | undefined;
  onQuickAddExpense: () => void;
  onQuickRecordPayment: () => void;
}

export function FinanceOverviewPage({
  meta,
  onQuickAddExpense,
  onQuickRecordPayment,
}: FinanceOverviewPageProps) {
  const navigate = useNavigate();
  const [period, setPeriod] = useState<FinancePeriodPreset>('this_month');
  const [customStart, setCustomStart] = useState<string>(() => getTodayIstDate());
  const [customEnd, setCustomEnd] = useState<string>(() => getTodayIstDate());

  const summaryQuery = useFinanceSummary(period, customStart, customEnd);
  const memberSummaryQuery = useMemberExpenseSummary(
    period,
    customStart,
    customEnd,
    Boolean(meta?.permissions?.canViewCompanyExpenses)
  );
  const activityQuery = useFinanceActivity(period, customStart, customEnd, 10);

  const summary = summaryQuery.data;
  const members = memberSummaryQuery.data?.members || [];
  const activity = activityQuery.data?.activity || [];

  const totalMemberRecordedPaise = members.reduce(
    (sum, m) => sum + Number(m.recordedPaise || 0),
    0
  );

  const permissions = meta?.permissions;

  if (summaryQuery.isLoading) {
    return <FinanceLoadingSkeleton rows={4} />;
  }

  if (summaryQuery.isError) {
    return (
      <FinanceErrorState
        message={getErrorMessage(summaryQuery.error)}
        isUnauthorized={isSessionExpiredError(summaryQuery.error)}
        isForbidden={
          summaryQuery.error instanceof Error &&
          'status' in summaryQuery.error &&
          (summaryQuery.error as { status?: number }).status === 403
        }
        onRetry={() => summaryQuery.refetch()}
      />
    );
  }

  if (!summary) return null;

  const periodReceivedPaise = summary.totals.periodVerifiedRevenuePaise;
  const pendingDuesPaise = summary.internship.outstandingTotalPaise;
  const recordedExpensesPaise = summary.expenses.periodAllRecordedPaise;
  const provisionalNetPaise =
    summary.totals.periodNetIncludingPendingExpensesPaise ??
    periodReceivedPaise - recordedExpensesPaise;
  const approvedNetPaise = summary.totals.periodNetAfterApprovedExpensesPaise;

  return (
    <div className="space-y-4">
      {/* Header & Period Filter */}
      <div className="space-y-2.5">
        <h1 className="text-lg sm:text-xl font-semibold text-[#17202D]">
          Financial Overview
        </h1>

        <PeriodFilterBar
          period={period}
          onPeriodChange={setPeriod}
          customStart={customStart}
          customEnd={customEnd}
          onCustomStartChange={setCustomStart}
          onCustomEndChange={setCustomEnd}
        />
      </div>

      {/* Primary Quick Actions */}
      {(permissions?.canRecordPayment || permissions?.canCreateExpense) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {permissions?.canRecordPayment && (
            <button
              type="button"
              onClick={onQuickRecordPayment}
              className="min-h-[46px] px-4 rounded-xl border border-[#17202D] bg-[#17202D] text-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-800 cursor-pointer"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              <span>Record Student Payment</span>
            </button>
          )}
          {permissions?.canCreateExpense && (
            <button
              type="button"
              onClick={onQuickAddExpense}
              className="min-h-[46px] px-4 rounded-xl border border-[#E5E7EB] bg-white text-[#17202D] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Add Company Expense</span>
            </button>
          )}
        </div>
      )}

      {/* Aligned 2x2 / 4-Col Key Totals */}
      <section aria-label="Key Financial Totals" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
            Received Revenue
          </div>
          <div className="text-lg sm:text-2xl font-bold text-[#167647] tabular-nums whitespace-nowrap">
            {formatPaise(periodReceivedPaise)}
          </div>
          <div className="text-[11px] text-[#667085]">In selected window</div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
            Pending Payments
          </div>
          <div className="text-lg sm:text-2xl font-bold text-[#9A650D] tabular-nums whitespace-nowrap">
            {formatPaise(pendingDuesPaise)}
          </div>
          <div className="text-[11px] text-[#667085]">Current total due</div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
            Recorded Expenses
          </div>
          <div className="text-lg sm:text-2xl font-bold text-[#17202D] tabular-nums whitespace-nowrap">
            {formatPaise(recordedExpensesPaise)}
          </div>
          <div className="text-[11px] text-[#667085]">Approved &amp; pending</div>
        </div>

        <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 sm:p-4 space-y-1">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[#667085]">
            Net Balance
          </div>
          <div
            className={`text-lg sm:text-2xl font-bold tabular-nums whitespace-nowrap ${
              provisionalNetPaise >= 0 ? 'text-[#167647]' : 'text-[#B42318]'
            }`}
          >
            {formatPaise(provisionalNetPaise, true)}
          </div>
          <div className="text-[11px] text-[#667085] tabular-nums truncate">
            Approved net: <span className="whitespace-nowrap">{formatPaise(approvedNetPaise, true)}</span>
          </div>
        </div>
      </section>

      {/* Compact Breakdown Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#17202D]">Revenue Breakdown</h2>
            <span className="text-xs font-semibold text-[#167647] tabular-nums whitespace-nowrap">
              {formatPaise(periodReceivedPaise)}
            </span>
          </div>

          <div className="divide-y divide-[#E5E7EB] text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#17202D]">Internship Fees</span>
              <span className="font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
                {formatPaise(summary.internship.periodVerifiedCollectionsPaise)}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#17202D]">Client Services</span>
              <span className="font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
                {formatPaise(
                  summary.serviceRevenue.periodClientServicePaise ??
                    summary.serviceRevenue.periodVerifiedPaise
                )}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#17202D]">Other Revenue</span>
              <span className="font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
                {formatPaise(summary.serviceRevenue.periodOtherOperatingPaise ?? 0)}
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#17202D]">Expense Summary</h2>
            <span className="text-xs font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
              {formatPaise(recordedExpensesPaise)}
            </span>
          </div>

          <div className="divide-y divide-[#E5E7EB] text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#17202D]">Approved</span>
              <span className="font-semibold text-[#167647] tabular-nums whitespace-nowrap">
                {formatPaise(summary.expenses.periodApprovedPaise)}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#17202D]">Pending Review</span>
              <span className="font-semibold text-[#9A650D] tabular-nums whitespace-nowrap">
                {formatPaise(summary.expenses.periodPendingReviewPaise)}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-[#17202D]">Rejected (Excluded)</span>
              <span className="font-semibold text-[#B42318] tabular-nums whitespace-nowrap">
                {formatPaise(summary.expenses.periodRejectedPaise ?? 0)}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Member-wise Spending Preview */}
      {permissions?.canViewCompanyExpenses && (
        <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#17202D]">Member Spending</h2>
            <span className="text-xs font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
              {formatPaise(totalMemberRecordedPaise)}
            </span>
          </div>

          {memberSummaryQuery.isLoading ? (
            <div className="h-16 rounded-lg bg-slate-100 animate-pulse" />
          ) : members.length === 0 ? (
            <div className="text-xs text-[#667085] py-1">No active expenses in window.</div>
          ) : (
            <div className="divide-y divide-[#E5E7EB]">
              {members.map((m) => (
                <button
                  key={m.memberId}
                  type="button"
                  onClick={() =>
                    navigate(
                      `/finance/expenses?scope=company&memberId=${encodeURIComponent(
                        m.memberId
                      )}`
                    )
                  }
                  className="w-full min-h-[46px] py-2 px-1 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] rounded-lg cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#17202D] truncate">
                      {m.memberName}
                    </div>
                    <div className="text-[11px] text-[#667085]">
                      {m.totalCount} {m.totalCount === 1 ? 'entry' : 'entries'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-sm font-semibold text-[#17202D] tabular-nums whitespace-nowrap">
                      {formatPaise(m.recordedPaise)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#667085]" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recent Activity */}
      <section className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-2.5">
        <h2 className="text-sm font-semibold text-[#17202D]">Recent Activity</h2>

        {activityQuery.isLoading ? (
          <div className="h-20 rounded-lg bg-slate-100 animate-pulse" />
        ) : activityQuery.isError ? (
          <FinanceErrorState
            message={getErrorMessage(activityQuery.error)}
            onRetry={() => activityQuery.refetch()}
          />
        ) : activity.length === 0 ? (
          <FinanceEmptyState
            title="No activity in this period"
            description="Payments and expenses appear here automatically."
          />
        ) : (
          <div className="divide-y divide-[#E5E7EB]">
            {activity.map((item) => {
              const isInflow =
                item.kind === 'student_payment' || item.kind === 'service_revenue';
              const isOutflow =
                item.kind === 'expense_recorded' ||
                item.kind === 'expense_approved' ||
                item.kind === 'payment_reversed';

              return (
                <div
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border ${
                        isInflow
                          ? 'bg-emerald-50 border-emerald-200 text-[#167647]'
                          : isOutflow
                          ? 'bg-slate-50 border-[#E5E7EB] text-[#17202D]'
                          : 'bg-amber-50 border-amber-200 text-[#9A650D]'
                      }`}
                    >
                      {isInflow ? (
                        <ArrowDownRight className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#17202D] truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#667085] truncate">
                        {formatShortIstDate(item.businessDate)}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`text-sm font-semibold tabular-nums shrink-0 whitespace-nowrap ${
                      isInflow
                        ? 'text-[#167647]'
                        : item.kind === 'expense_rejected'
                        ? 'text-[#B42318] line-through'
                        : 'text-[#17202D]'
                    }`}
                  >
                    {isInflow ? '+' : item.kind === 'fee_modified' ? '' : '-'}
                    {formatPaise(item.amountPaise)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
