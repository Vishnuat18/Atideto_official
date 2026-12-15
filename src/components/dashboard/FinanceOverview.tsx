import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  ArrowDownRight,
  Clock,
} from 'lucide-react';
import type { RevenueRecord, ExpenseRecord } from '@/lib/financeTypes';
import { calculateRevenueTotals, calculateExpenseTotals, formatCurrency, formatCurrencyCompact, getPeriodLabel } from '@/lib/financeCalculations';

interface FinanceOverviewProps {
  revenueList: RevenueRecord[];
  expenseList: ExpenseRecord[];
  period: { start: string; end: string; label: string };
  students: any[];
  crmClients: any[];
}

export function FinanceOverview({
  revenueList,
  expenseList,
  period,
  students,
  crmClients,
}: FinanceOverviewProps) {
  const revenueTotals = useMemo(() => calculateRevenueTotals(revenueList, period), [revenueList, period]);
  const expenseTotals = useMemo(() => calculateExpenseTotals(expenseList, period), [expenseList, period]);
  const netProfit = revenueTotals.total - expenseTotals.approved;
  const profitMargin = revenueTotals.total > 0 ? ((netProfit / revenueTotals.total) * 100).toFixed(1) : '0.0';

  const recentTransactions = useMemo(() => {
    const confirmedRevenue = revenueList
      .filter(r => r.status === 'confirmed')
      .map(r => ({
        ...r,
        type: 'revenue' as const,
        displayDate: r.date,
      }));
    
    const approvedExpenses = expenseList
      .filter(e => e.status === 'approved')
      .map(e => ({
        ...e,
        type: 'expense' as const,
        displayDate: e.date,
        payer: e.vendor || e.title,
      }));

    return [...confirmedRevenue, ...approvedExpenses]
      .sort((a, b) => new Date(b.displayDate).getTime() - new Date(a.displayDate).getTime())
      .slice(0, 10);
  }, [revenueList, expenseList]);

  const studentFeeCollected = useMemo(() => {
    return students.reduce((sum, s) => sum + (parseFloat(String(s.feePaid || '0').replace(/[^0-9.]/g, '')) || 0), 0);
  }, [students]);

  const clientRevenueReceived = useMemo(() => {
    return crmClients.reduce((sum, c) => sum + (c.receivedAmount || 0), 0);
  }, [crmClients]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Total Revenue</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">{formatCurrency(revenueTotals.total)}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
            <span>Confirmed {formatCurrency(revenueTotals.confirmed)}</span>
            {revenueTotals.refunded > 0 && (
              <span className="text-rose-600">· Refunded {formatCurrency(revenueTotals.refunded)}</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Approved Expenses</span>
            <span className="h-2 w-2 rounded-full bg-rose-500" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">{formatCurrency(expenseTotals.approved)}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
            <span>Approved {formatCurrency(expenseTotals.approved)}</span>
            {expenseTotals.pending > 0 && (
              <span className="text-amber-600">· Pending {formatCurrency(expenseTotals.pending)}</span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Operational Net Cash</span>
            <span className={`h-2 w-2 rounded-full ${netProfit >= 0 ? 'bg-emerald-500' : 'bg-rose-500'}`} />
          </div>
          <div className={`mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums ${netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
            {netProfit >= 0 ? '+' : ''}{formatCurrency(netProfit)}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-neutral-500 tabular-nums">
            <span>{profitMargin}% margin</span>
            <span>· {period.label}</span>
          </div>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">Revenue Share</span>
            <span className="h-2 w-2 rounded-full bg-neutral-950" />
          </div>
          <div className="mt-2 font-heading text-2xl font-semibold tracking-tight tabular-nums text-neutral-950">
            {revenueTotals.confirmed + expenseTotals.approved > 0 
              ? `${((revenueTotals.confirmed / (revenueTotals.confirmed + expenseTotals.approved)) * 100).toFixed(1)}%`
              : '0%'}
          </div>
          <div className="mt-1 text-xs text-neutral-500 tabular-nums">
            Student Fees {formatCurrency(studentFeeCollected)} · CRM {formatCurrency(clientRevenueReceived)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5">
          <h3 className="font-heading text-sm font-semibold text-neutral-950">Revenue by Source</h3>
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span className="text-neutral-500">Internship Revenue</span>
                <span className="font-semibold text-neutral-950">{formatCurrency(revenueTotals.internship)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                <div 
                  className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                  style={{ width: revenueTotals.total > 0 ? `${(revenueTotals.internship / revenueTotals.total) * 100}%` : '0%' }}
                />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs tabular-nums">
                <span className="text-neutral-500">Service Revenue</span>
                <span className="font-semibold text-neutral-950">{formatCurrency(revenueTotals.service)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                <div 
                  className="h-full rounded-full bg-neutral-900 transition-all duration-500"
                  style={{ width: revenueTotals.total > 0 ? `${(revenueTotals.service / revenueTotals.total) * 100}%` : '0%' }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-white p-5">
          <h3 className="font-heading text-sm font-semibold text-neutral-950">Expenses by Category</h3>
          <div className="space-y-2.5">
            {expenseTotals.byCategory.length > 0 ? (
              expenseTotals.byCategory.slice(0, 5).map(cat => (
                <div key={cat.category}>
                  <div className="mb-1 flex justify-between text-xs tabular-nums">
                    <span className="truncate pr-2 text-neutral-500">{cat.category}</span>
                    <span className="font-semibold text-neutral-950">{formatCurrency(cat.total)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                    <div 
                      className="h-full rounded-full bg-neutral-700 transition-all duration-500"
                      style={{ width: expenseTotals.approved > 0 ? `${(cat.total / expenseTotals.approved) * 100}%` : '0%' }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-4 text-center text-xs text-neutral-500">No approved expenses in this period</p>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="flex flex-col justify-between gap-2 border-b border-neutral-200/80 px-5 py-3.5 sm:flex-row sm:items-center">
          <h3 className="font-heading text-sm font-semibold text-neutral-950">Recent Transactions</h3>
          <span className="text-xs font-medium text-neutral-500 tabular-nums">{recentTransactions.length} entries</span>
        </div>
        
        {recentTransactions.length === 0 ? (
          <div className="py-10 text-center text-neutral-500">
            <Clock className="mx-auto mb-2 opacity-40" size={20} />
            <p className="text-sm font-medium text-neutral-700">No transactions in this period</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-neutral-200/80 bg-neutral-50/70 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Party / Title</th>
                  <th className="px-4 py-2.5">Source / Category</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {recentTransactions.map((tx, idx) => (
                  <tr key={idx} className="transition hover:bg-neutral-50/70">
                    <td className="px-4 py-3 font-mono text-neutral-500 tabular-nums">{tx.displayDate}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        tx.type === 'revenue' 
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700' 
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}>
                        {tx.type === 'revenue' ? (
                          <>
                            <ArrowUpRight size={10} />
                            Revenue
                          </>
                        ) : (
                          <>
                            <ArrowDownRight size={10} />
                            Expense
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium text-neutral-950">{tx.payer}</td>
                    <td className="px-4 py-3 text-neutral-600">
                      {tx.type === 'revenue' 
                        ? (tx.source === 'internship' ? 'Internship' : 'Service')
                        : tx.category}
                    </td>
                    <td className="px-4 py-3 text-sm font-semibold tabular-nums">
                      {tx.type === 'revenue' 
                        ? <span className="text-emerald-700">+{formatCurrency(tx.amount)}</span>
                        : <span className="text-rose-700">-{formatCurrency(tx.amount)}</span>}
                    </td>
                    <td className="px-4 py-3 text-neutral-500">{tx.method || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        tx.status === 'confirmed' || tx.status === 'approved'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : tx.status === 'pending_review'
                          ? 'border-amber-200 bg-amber-50 text-amber-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}>
                        {tx.status.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function parseCurrencyNumber(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).replace(/[^0-9.]/g, '');
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}