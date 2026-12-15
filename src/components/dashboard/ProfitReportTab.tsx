import React, { useMemo } from 'react';
import {
  Download,
  AlertTriangle,
  XCircle,
  Clock,
  ArrowDownRight,
} from 'lucide-react';
import type { RevenueRecord, ExpenseRecord } from '@/lib/financeTypes';
import { calculateProfit, formatCurrency, getPeriodBounds, getPeriodLabel } from '@/lib/financeCalculations';
import { DATE_PRESETS } from '@/lib/financeTypes';
import { generateProfitReport, downloadBlob } from '@/lib/financeReports';
import { toast } from 'sonner';

interface ProfitReportTabProps {
  revenueList: RevenueRecord[];
  expenseList: ExpenseRecord[];
  period: { start: string; end: string; label: string };
}

export function ProfitReportTab({
  revenueList,
  expenseList,
  period,
}: ProfitReportTabProps) {
  const profitData = useMemo(() => calculateProfit(revenueList, expenseList, period), [revenueList, expenseList, period]);

  const handleExport = async () => {
    try {
      const { pdfBlob, csvBlob } = await generateProfitReport(profitData);
      downloadBlob(pdfBlob, `profit-report-${period.start}-to-${period.end}.pdf`);
      downloadBlob(csvBlob, `profit-report-${period.start}-to-${period.end}.csv`);
      toast.success('Profit report downloaded');
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Failed to generate report');
    }
  };

  const formatNumber = (num: number) => formatCurrency(num);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Internship Revenue</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-emerald-700">{formatNumber(profitData.internshipRevenue)}</div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Service Revenue</span>
            <span className="h-2 w-2 rounded-full bg-sky-500" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-sky-700">{formatNumber(profitData.serviceRevenue)}</div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Total Revenue</span>
            <span className="h-2 w-2 rounded-full bg-neutral-950" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">{formatNumber(profitData.totalRevenue)}</div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Approved Expenses</span>
            <span className="h-2 w-2 rounded-full bg-rose-500" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-rose-700">{formatNumber(profitData.approvedExpenses)}</div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Operational Net Cash</span>
            <span className={`h-2 w-2 rounded-full ${profitData.netProfit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
          </div>
          <div className={`mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums ${profitData.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {profitData.netProfit >= 0 ? '+' : ''}{formatNumber(profitData.netProfit)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5">
          <h3 className="font-heading text-sm font-semibold text-neutral-950">Expense Breakdown</h3>
          <div className="space-y-3">
            {profitData.expenseBreakdown.length > 0 ? (
              profitData.expenseBreakdown.map((cat, idx) => (
                <div key={idx} className="space-y-1">
                  <div className="flex items-center justify-between tabular-nums">
                    <span className="text-xs font-medium text-neutral-900">{cat.category}</span>
                    <span className="text-xs font-semibold text-neutral-950">{formatNumber(cat.total)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                    <div 
                      className="h-full rounded-full bg-neutral-700 transition-all duration-500"
                      style={{ width: profitData.approvedExpenses > 0 ? `${(cat.total / profitData.approvedExpenses) * 100}%` : '0%' }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-neutral-500 tabular-nums">
                    <span>{cat.count} entries</span>
                    <span>{profitData.approvedExpenses > 0 ? `${((cat.total / profitData.approvedExpenses) * 100).toFixed(1)}%` : '0%'}</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="py-4 text-center text-xs text-neutral-500">No approved expenses in this period</p>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5">
          <h3 className="font-heading text-sm font-semibold text-neutral-950">Revenue Breakdown</h3>
          <div className="space-y-3">
            {profitData.revenueBreakdown.map((rev, idx) => (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between tabular-nums">
                  <span className="text-xs font-medium text-neutral-900">{rev.source}</span>
                  <span className="text-xs font-semibold text-neutral-950">{formatNumber(rev.total)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                  <div 
                    className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                    style={{ width: profitData.totalRevenue > 0 ? `${(rev.total / profitData.totalRevenue) * 100}%` : '0%' }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-neutral-500 tabular-nums">
                  <span>{rev.count} entries</span>
                  <span>{profitData.totalRevenue > 0 ? `${((rev.total / profitData.totalRevenue) * 100).toFixed(1)}%` : '0%'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Revenue Entries</span>
          <div className="mt-1.5 font-heading text-xl font-semibold tabular-nums text-neutral-950">{profitData.transactionCounts.revenue}</div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Expense Entries</span>
          <div className="mt-1.5 font-heading text-xl font-semibold tabular-nums text-neutral-950">{profitData.transactionCounts.expenses}</div>
        </div>
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Period</span>
          <div className="mt-1.5 text-sm font-semibold text-neutral-950">{period.label}</div>
        </div>
      </div>

      {(profitData.pendingExpenses > 0 || profitData.rejectedExpenses > 0 || profitData.refundedRevenue > 0) && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-amber-600" size={16} />
            <h3 className="text-xs font-semibold uppercase tracking-[0.04em] text-amber-900">Excluded from Profit</h3>
          </div>
          <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            {profitData.pendingExpenses > 0 && (
              <div className="rounded-lg border border-amber-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs text-amber-700">
                  <Clock size={13} />
                  <span className="font-medium">Pending Expenses</span>
                </div>
                <div className="mt-1 font-heading font-semibold tabular-nums text-amber-900">{formatNumber(profitData.pendingExpenses)}</div>
              </div>
            )}
            {profitData.rejectedExpenses > 0 && (
              <div className="rounded-lg border border-rose-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs text-rose-700">
                  <XCircle size={13} />
                  <span className="font-medium">Rejected Expenses</span>
                </div>
                <div className="mt-1 font-heading font-semibold tabular-nums text-rose-900">{formatNumber(profitData.rejectedExpenses)}</div>
              </div>
            )}
            {profitData.refundedRevenue > 0 && (
              <div className="rounded-lg border border-neutral-200 bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs text-neutral-700">
                  <ArrowDownRight size={13} />
                  <span className="font-medium">Refunded Revenue</span>
                </div>
                <div className="mt-1 font-heading font-semibold tabular-nums text-neutral-900">{formatNumber(profitData.refundedRevenue)}</div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <h3 className="font-heading text-sm font-semibold text-neutral-950">Statement</h3>
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white transition hover:bg-neutral-800 cursor-pointer"
          >
            <Download size={13} />
            <span>Export PDF + CSV</span>
          </button>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex justify-between py-2 border-b border-neutral-100">
            <span className="text-neutral-500">Confirmed Revenue</span>
            <span className="font-semibold tabular-nums text-neutral-950">{formatNumber(profitData.totalRevenue)}</span>
          </div>
          <div className="flex justify-between py-2 pl-4 border-b border-neutral-100 text-emerald-700">
            <span>Internship Revenue</span>
            <span className="font-medium tabular-nums">{formatNumber(profitData.internshipRevenue)}</span>
          </div>
          <div className="flex justify-between py-2 pl-4 border-b border-neutral-100 text-neutral-700">
            <span>Service Revenue</span>
            <span className="font-medium tabular-nums">{formatNumber(profitData.serviceRevenue)}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-neutral-100 text-rose-700">
            <span>Approved Expenses</span>
            <span className="font-medium tabular-nums">({formatNumber(profitData.approvedExpenses)})</span>
          </div>
          {profitData.refundedRevenue > 0 && (
            <div className="flex justify-between py-2 border-b border-neutral-100 text-neutral-600">
              <span>Refunded Revenue</span>
              <span className="font-medium tabular-nums">({formatNumber(profitData.refundedRevenue)})</span>
            </div>
          )}
          <div className={`flex justify-between py-3 font-heading text-base font-semibold tabular-nums ${profitData.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            <span>Net Profit</span>
            <span>{profitData.netProfit >= 0 ? '+' : ''}{formatNumber(profitData.netProfit)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}