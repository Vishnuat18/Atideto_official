import type { FinancePeriodPreset } from '../types/finance';
import { formatIstDateForInput } from '@/lib/financeCalculations';

const IST_TIMEZONE = 'Asia/Kolkata';

export function formatPaise(paise: number | null | undefined, signed = false): string {
  if (paise === null || paise === undefined || Number.isNaN(Number(paise))) {
    return 'To Be Decided by Admin';
  }
  const numPaise = Math.round(Number(paise));
  const absRupees = Math.abs(numPaise) / 100;
  const hasFraction = Math.abs(numPaise) % 100 !== 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(absRupees);
  if (numPaise < 0) return `-${formatted}`;
  if (signed && numPaise > 0) return `+${formatted}`;
  return formatted;
}

export function paiseToInputString(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return '';
  const rupees = Number(paise) / 100;
  return Number.isInteger(rupees) ? String(rupees) : rupees.toFixed(2);
}

export function getTodayIstDate(): string {
  return formatIstDateForInput(new Date());
}

export function getIstPeriodRange(
  preset: FinancePeriodPreset,
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  const today = getTodayIstDate();
  const [y, m, d] = today.split('-').map(Number);
  const utcToday = new Date(Date.UTC(y, m - 1, d));

  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'this_week': {
      const dow = utcToday.getUTCDay();
      const diff = dow === 0 ? -6 : 1 - dow;
      const monday = new Date(Date.UTC(y, m - 1, d + diff));
      return { start: monday.toISOString().slice(0, 10), end: today };
    }
    case 'this_month':
      return { start: `${y}-${String(m).padStart(2, '0')}-01`, end: today };
    case 'this_year':
      return { start: `${y}-01-01`, end: today };
    case 'all_time':
      return { start: '', end: '' };
    case 'custom': {
      const s = customStart && /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : today;
      const e = customEnd && /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : today;
      return s <= e ? { start: s, end: e } : { start: e, end: s };
    }
    default:
      return { start: `${y}-${String(m).padStart(2, '0')}-01`, end: today };
  }
}

export function getPeriodDisplayLabel(
  preset: FinancePeriodPreset,
  customStart?: string,
  customEnd?: string
): string {
  if (preset === 'today') return 'Today (IST)';
  if (preset === 'this_week') return 'This Week (IST)';
  if (preset === 'this_month') return 'This Month (IST)';
  if (preset === 'this_year') return 'This Year (IST)';
  if (preset === 'all_time') return 'All Time';
  const range = getIstPeriodRange('custom', customStart, customEnd);
  return `${formatShortIstDate(range.start)} – ${formatShortIstDate(range.end)}`;
}

export function formatShortIstDate(isoDate: string | null | undefined, includeYear = false): string {
  const clean = String(isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean || '—';
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

export function formatIstTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—';
  const dt = new Date(ts);
  if (Number.isNaN(dt.getTime())) return String(ts);
  return dt.toLocaleString('en-IN', {
    timeZone: IST_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function encodeBatchRouteKey(batch: string): string {
  return encodeURIComponent(String(batch || 'Unassigned Batch'));
}

export function decodeBatchRouteKey(batchId: string | undefined): string {
  if (!batchId) return '';
  try {
    return decodeURIComponent(batchId);
  } catch {
    return batchId;
  }
}

export interface AccessibleStatusBadge {
  label: string;
  tone: 'positive' | 'pending' | 'negative' | 'neutral';
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export function getPaymentStatusMeta(status: string): AccessibleStatusBadge {
  switch (status) {
    case 'Fully Paid':
    case 'Paid':
      return {
        label: 'Fully Paid',
        tone: 'positive',
        bgClass: 'bg-emerald-50',
        textClass: 'text-[#167647]',
        borderClass: 'border-emerald-200',
      };
    case 'Partially Paid':
    case 'Partial':
      return {
        label: 'Partially Paid',
        tone: 'pending',
        bgClass: 'bg-amber-50',
        textClass: 'text-[#9A650D]',
        borderClass: 'border-amber-200',
      };
    case 'Payment Due':
    case 'Unpaid':
      return {
        label: 'Payment Due',
        tone: 'negative',
        bgClass: 'bg-rose-50',
        textClass: 'text-[#B42318]',
        borderClass: 'border-rose-200',
      };
    case 'Waived':
      return {
        label: 'Fee Waived',
        tone: 'neutral',
        bgClass: 'bg-slate-100',
        textClass: 'text-slate-700',
        borderClass: 'border-slate-200',
      };
    default:
      return {
        label: 'Fee Not Set',
        tone: 'neutral',
        bgClass: 'bg-slate-100',
        textClass: 'text-[#667085]',
        borderClass: 'border-slate-200',
      };
  }
}

export function getExpenseStatusMeta(status: string): AccessibleStatusBadge {
  switch (status) {
    case 'approved':
      return {
        label: 'Approved',
        tone: 'positive',
        bgClass: 'bg-emerald-50',
        textClass: 'text-[#167647]',
        borderClass: 'border-emerald-200',
      };
    case 'rejected':
      return {
        label: 'Rejected / Voided',
        tone: 'negative',
        bgClass: 'bg-rose-50',
        textClass: 'text-[#B42318]',
        borderClass: 'border-rose-200',
      };
    default:
      return {
        label: 'Pending Review',
        tone: 'pending',
        bgClass: 'bg-amber-50',
        textClass: 'text-[#9A650D]',
        borderClass: 'border-amber-200',
      };
  }
}
