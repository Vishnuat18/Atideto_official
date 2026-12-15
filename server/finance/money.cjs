const IST_TIMEZONE = 'Asia/Kolkata';

const CANONICAL_EXPENSE_CATEGORIES = [
  'Cloud Hosting',
  'Software Subscriptions',
  'Domains & Security',
  'Hardware & Equipment',
  'Office Supplies',
  'Transportation',
  'Food & Snacks',
  'Marketing & Advertising',
  'Client Meetings',
  'Internship Operations',
  'Certificate Preparation',
  'Honorariums & Stipends',
  'Infrastructure & Lab',
  'Other Company Expenses',
];

const CATEGORY_ALIAS_MAP = {
  'cloud hosting': 'Cloud Hosting',
  'software subscriptions': 'Software Subscriptions',
  'software licenses': 'Software Subscriptions',
  'domains & security': 'Domains & Security',
  'domains and security': 'Domains & Security',
  'domain & hosting': 'Domains & Security',
  'hardware & equipment': 'Hardware & Equipment',
  'office supplies': 'Office Supplies',
  'transportation': 'Transportation',
  'food & snacks': 'Food & Snacks',
  'food and snacks': 'Food & Snacks',
  'marketing & advertising': 'Marketing & Advertising',
  'marketing & outreach': 'Marketing & Advertising',
  'client meetings': 'Client Meetings',
  'internship operations': 'Internship Operations',
  'certificate preparation': 'Certificate Preparation',
  'honorariums & stipends': 'Honorariums & Stipends',
  'honorariums and stipends': 'Honorariums & Stipends',
  'infrastructure & lab': 'Infrastructure & Lab',
  'infrastructure and lab': 'Infrastructure & Lab',
  'other company expenses': 'Other Company Expenses',
  'other': 'Other Company Expenses',
};

function normalizeExpenseCategory(category) {
  const raw = String(category || '').trim();
  if (!raw) return 'Other Company Expenses';
  const mapped = CATEGORY_ALIAS_MAP[raw.toLowerCase()];
  if (mapped) return mapped;
  return CANONICAL_EXPENSE_CATEGORIES.includes(raw) ? raw : 'Other Company Expenses';
}

const EXPENSE_CATEGORIES = CANONICAL_EXPENSE_CATEGORIES;

function formatIstDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    return formatIstDate(new Date());
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function isValidIsoDate(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(str || '').trim())) return false;
  const [y, m, d] = String(str).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function normalizeIstDateInput(value, fallbackToday = true) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return fallbackToday ? formatIstDate(new Date()) : '';
  }
  const clean = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean) && isValidIsoDate(clean)) {
    return clean;
  }
  const parsed = new Date(clean);
  if (Number.isNaN(parsed.getTime())) {
    return fallbackToday ? formatIstDate(new Date()) : '';
  }
  return formatIstDate(parsed);
}

function getIstPeriodBounds(preset = 'this_month', customStart = '', customEnd = '') {
  const today = formatIstDate(new Date());
  const [y, m, d] = today.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d));

  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'this_week': {
      const dow = utcDay.getUTCDay();
      const diff = dow === 0 ? -6 : 1 - dow;
      const monday = new Date(Date.UTC(y, m - 1, d + diff));
      return { start: monday.toISOString().slice(0, 10), end: today };
    }
    case 'this_month': {
      return { start: `${y}-${String(m).padStart(2, '0')}-01`, end: today };
    }
    case 'this_quarter': {
      const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
      return { start: `${y}-${String(qStartMonth).padStart(2, '0')}-01`, end: today };
    }
    case 'this_year':
      return { start: `${y}-01-01`, end: today };
    case 'all_time':
      return { start: '2020-01-01', end: '2099-12-31' };
    case 'custom': {
      const s = isValidIsoDate(customStart) ? customStart : today;
      const e = isValidIsoDate(customEnd) ? customEnd : today;
      return s <= e ? { start: s, end: e } : { start: e, end: s };
    }
    default:
      return { start: `${y}-${String(m).padStart(2, '0')}-01`, end: today };
  }
}

/**
 * Strictly parses an input currency value into positive integer paise.
 * Rejects negative values, NaN, infinities, malformed symbols, or > 100 crore INR.
 */
function parseStrictPositivePaise(value) {
  const paise = parseOptionalRupeesToPaise(value);
  if (paise === null || !Number.isInteger(paise) || paise <= 0) {
    return null;
  }
  if (paise > 10_000_000_000) {
    return null;
  }
  return paise;
}

/**
 * Parses an optional non-negative rupee figure into integer paise (null for TBD/empty).
 * Rejects explicitly negative strings/numbers.
 */
function parseOptionalRupeesToPaise(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value * 100);
  }
  const raw = String(value).trim();
  if (!raw) return null;
  if (/to be decided|tbd|fee not set|pending admin decision|not set/i.test(raw) && !/\d/.test(raw)) {
    return null;
  }
  if (raw.startsWith('-')) return null;
  // Strip currency symbol, commas, and whitespace only
  const normalized = raw.replace(/[₹,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

function paiseToRupees(paise) {
  return Math.round(Number(paise || 0)) / 100;
}

function formatPaiseToInr(paise) {
  if (paise === null || paise === undefined) return 'To Be Decided by Admin';
  const rupees = Number(paise) / 100;
  const hasFraction = Math.round(Number(paise)) % 100 !== 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(rupees);
}

function derivePaymentStatus({ assignedFeePaise, paidAmountPaise, feeWaived = false }) {
  if (feeWaived) return 'Waived';
  const paid = Math.max(0, Number(paidAmountPaise || 0));
  if (assignedFeePaise === null || assignedFeePaise === undefined) {
    return paid > 0 ? 'Partially Paid' : 'Fee Not Set';
  }
  const assigned = Math.max(0, Number(assignedFeePaise));
  if (assigned === 0) return 'Fully Paid';
  if (paid >= assigned) return 'Fully Paid';
  if (paid > 0) return 'Partially Paid';
  return 'Payment Due';
}

function computeOutstandingPaise({ assignedFeePaise, paidAmountPaise, feeWaived = false }) {
  if (feeWaived || assignedFeePaise === null || assignedFeePaise === undefined) return 0;
  return Math.max(0, Number(assignedFeePaise) - Math.max(0, Number(paidAmountPaise || 0)));
}

module.exports = {
  IST_TIMEZONE,
  CANONICAL_EXPENSE_CATEGORIES,
  EXPENSE_CATEGORIES,
  normalizeExpenseCategory,
  formatIstDate,
  isValidIsoDate,
  normalizeIstDateInput,
  getIstPeriodBounds,
  parseStrictPositivePaise,
  parseOptionalRupeesToPaise,
  paiseToRupees,
  formatPaiseToInr,
  derivePaymentStatus,
  computeOutstandingPaise,
};
