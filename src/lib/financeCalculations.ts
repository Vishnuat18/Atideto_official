import type { RevenueRecord, ExpenseRecord, ProfitReportData, DatePreset } from './financeTypes';

const IST_TIMEZONE = 'Asia/Kolkata';

export function formatIstDateForInput(date: Date = new Date()): string {
  const safe = Number.isNaN(date.getTime()) ? new Date() : date;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(safe);
}

export function parseISODate(dateStr: string): Date {
  const clean = String(dateStr || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const today = formatIstDateForInput();
    const [y, m, d] = today.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  const [year, month, day] = clean.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatDateForInput(date: Date): string {
  return formatIstDateForInput(date);
}

export function getPeriodBounds(
  preset: DatePreset,
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  const today = formatIstDateForInput(new Date());
  const [year, month, day] = today.split('-').map(Number);
  const utcToday = new Date(Date.UTC(year, month - 1, day));

  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'this_week': {
      const dow = utcToday.getUTCDay();
      const diff = dow === 0 ? -6 : 1 - dow;
      const monday = new Date(Date.UTC(year, month - 1, day + diff));
      return { start: monday.toISOString().slice(0, 10), end: today };
    }
    case 'this_month':
      return { start: `${year}-${String(month).padStart(2, '0')}-01`, end: today };
    case 'this_quarter': {
      const qStartMonth = Math.floor((month - 1) / 3) * 3 + 1;
      return { start: `${year}-${String(qStartMonth).padStart(2, '0')}-01`, end: today };
    }
    case 'this_year':
      return { start: `${year}-01-01`, end: today };
    case 'all_time':
      return { start: '2020-01-01', end: today };
    case 'custom': {
      const s = customStart || today;
      const e = customEnd || today;
      return s <= e ? { start: s, end: e } : { start: e, end: s };
    }
    default:
      return { start: today, end: today };
  }
}

export function getPeriodLabel(preset: DatePreset, customStart?: string, customEnd?: string): string {
  const bounds = getPeriodBounds(preset, customStart, customEnd);
  if (preset === 'custom') {
    const start = parseISODate(bounds.start);
    const end = parseISODate(bounds.end);
    return `${start.toLocaleDateString('en-IN', { timeZone: IST_TIMEZONE, day: '2-digit', month: 'short', year: 'numeric' })} - ${end.toLocaleDateString('en-IN', { timeZone: IST_TIMEZONE, day: '2-digit', month: 'short', year: 'numeric' })}`;
  }

  const presetLabels: Record<DatePreset, string> = {
    today: 'Today (IST)',
    this_week: 'This Week (IST)',
    this_month: 'This Month (IST)',
    this_quarter: 'This Quarter (IST)',
    this_year: 'This Year (IST)',
    all_time: 'All Time (IST)',
    custom: 'Custom Range',
  };
  return presetLabels[preset];
}

export function filterByPeriod<T extends { date: string }>(
  records: T[],
  start: string,
  end: string
): T[] {
  const s = String(start || '').slice(0, 10);
  const e = String(end || '').slice(0, 10);
  if (!s || !e) return records;
  return records.filter((r) => {
    const d = String(r.date || '').slice(0, 10);
    return Boolean(d) && d >= s && d <= e;
  });
}

export function calculateRevenueTotals(
  revenue: RevenueRecord[],
  period: { start: string; end: string }
): { internship: number; service: number; total: number; confirmed: number; refunded: number } {
  const inPeriod = filterByPeriod(revenue, period.start, period.end);

  const confirmed = inPeriod.filter(
    (r) =>
      r.status === 'confirmed' &&
      r.entryType !== 'refund' &&
      r.reconciliationStatus !== 'reversal_pair' &&
      r.reconciliationStatus !== 'ambiguous_zero_bulk'
  );
  const refunded = inPeriod.filter(
    (r) =>
      (r.status === 'refunded' || r.entryType === 'refund') &&
      r.reconciliationStatus !== 'reversal_pair'
  );

  const internship = confirmed
    .filter((r) => r.source === 'internship')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const service = confirmed
    .filter((r) => r.source === 'service')
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  const total = internship + service;
  const refundedAmount = refunded.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  return { internship, service, total, confirmed: total, refunded: refundedAmount };
}

export function calculateExpenseTotals(
  expenses: ExpenseRecord[],
  period: { start: string; end: string }
): { approved: number; pending: number; rejected: number; byCategory: { category: string; total: number; count: number }[] } {
  const inPeriod = filterByPeriod(expenses, period.start, period.end);

  const approved = inPeriod.filter((e) => e.status === 'approved');
  const pending = inPeriod.filter((e) => e.status === 'pending_review');
  const rejected = inPeriod.filter((e) => e.status === 'rejected');

  const approvedTotal = approved.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const pendingTotal = pending.reduce((sum, e) => sum + Number(e.amount || 0), 0);
  const rejectedTotal = rejected.reduce((sum, e) => sum + Number(e.amount || 0), 0);

  const categoryMap = new Map<string, { total: number; count: number }>();
  approved.forEach((e) => {
    const existing = categoryMap.get(e.category) || { total: 0, count: 0 };
    existing.total += Number(e.amount || 0);
    existing.count += 1;
    categoryMap.set(e.category, existing);
  });

  const byCategory = Array.from(categoryMap.entries())
    .map(([category, data]) => ({
      category,
      total: data.total,
      count: data.count,
    }))
    .sort((a, b) => b.total - a.total);

  return { approved: approvedTotal, pending: pendingTotal, rejected: rejectedTotal, byCategory };
}

export function calculateProfit(
  revenue: RevenueRecord[],
  expenses: ExpenseRecord[],
  period: { start: string; end: string; label: string }
): ProfitReportData {
  const { internship, service, total, refunded } = calculateRevenueTotals(revenue, period);
  const { approved, pending, rejected, byCategory } = calculateExpenseTotals(expenses, period);

  const revenueInPeriod = filterByPeriod(
    revenue.filter((r) => r.status === 'confirmed'),
    period.start,
    period.end
  );
  const expensesInPeriod = filterByPeriod(
    expenses.filter((e) => e.status === 'approved'),
    period.start,
    period.end
  );

  const revenueBreakdown = [
    {
      source: 'Internship Revenue',
      total: internship,
      count: revenueInPeriod.filter((r) => r.source === 'internship').length,
    },
    {
      source: 'Service Revenue',
      total: service,
      count: revenueInPeriod.filter((r) => r.source === 'service').length,
    },
  ];

  return {
    period: { label: period.label, start: period.start, end: period.end },
    internshipRevenue: internship,
    serviceRevenue: service,
    totalRevenue: total,
    approvedExpenses: approved,
    netProfit: total - approved,
    expenseBreakdown: byCategory,
    revenueBreakdown,
    transactionCounts: {
      revenue: revenueInPeriod.length,
      expenses: expensesInPeriod.length,
    },
    pendingExpenses: pending,
    rejectedExpenses: rejected,
    refundedRevenue: refunded,
  };
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCurrencyCompact(amount: number): string {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(1)}Cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(1)}L`;
  if (amount >= 1e3) return `₹${(amount / 1e3).toFixed(1)}K`;
  return `₹${amount}`;
}

export { DATE_PRESETS } from './financeTypes';
