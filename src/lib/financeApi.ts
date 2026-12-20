import { getAuthHeaders, getAuthToken, parseAuthTokenPayload } from './authToken';
import { saveFinalizedPayment, updateStudentInRegistry } from './certificateStore';

export function getFinanceActorScope(): string {
  const payload = parseAuthTokenPayload(getAuthToken());
  if (!payload) return 'anon';
  return `${String(payload.memberId || 'nomem')}:${String(payload.email || '').toLowerCase()}`;
}

export function broadcastFinanceMutation(source: string): void {
  try {
    localStorage.setItem('atideto_finance_sync_ts', `${Date.now()}:${source}`);
    window.dispatchEvent(new CustomEvent('atideto_finance_mutated', { detail: { source, ts: Date.now() } }));
  } catch {
    /* ignore */
  }
}

/**
 * Mirrors server-confirmed authoritative student fee fields immediately into
 * browser localStorage (`atideto_cohort_students_v2` & `atideto_finalized_payments`)
 * and notifies ERP screens listening for payment/student updates.
 */
export function applyAuthoritativeStudentFeesLocally(
  students: Array<StudentFinanceLedgerDto | null | undefined>
): void {
  const valid = students.filter((s): s is StudentFinanceLedgerDto => Boolean(s && s.studentId));
  if (valid.length === 0) return;

  for (const s of valid) {
    const feeTotal = s.feeWaived
      ? 'Fee Waived'
      : s.assignedFeeFormatted || 'To Be Decided by Admin';
    const feePaid = s.paidAmountFormatted || '₹0';
    const feePatch = {
      email: s.email || undefined,
      feeTotal,
      feePaid,
      assignedFeePaise: s.assignedFeePaise,
      paidAmountPaise: s.paidAmountPaise,
      legacyOpeningPaidPaise: s.legacyOpeningPaidPaise,
      feeWaived: s.feeWaived,
      feeVersion: s.feeVersion,
      paymentStatus: s.paymentStatus,
    };
    updateStudentInRegistry(s.studentId, feePatch);
    saveFinalizedPayment(s.studentId, {
      feePaid,
      feeTotal,
      paymentStatus: s.paymentStatus,
    });
    if (s.email) {
      saveFinalizedPayment(s.email, {
        feePaid,
        feeTotal,
        paymentStatus: s.paymentStatus,
      });
    }
  }

  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('atideto_payment_update'));
    }
  } catch {
    /* ignore */
  }
}

export async function syncFeesToCloudApi(force = false) {
  return financeFetch<{
    success: boolean;
    synced: boolean;
    matched: number;
    updated: number;
    unchanged: number;
    missingIds: string[];
    conflicts: any[];
  }>('/finance/sync-fees', {
    method: 'POST',
    body: JSON.stringify({ force }),
  });
}

const API_BASE = ((import.meta.env?.VITE_API_BASE_URL as string) || (import.meta.env?.VITE_API_URL as string) || '/api').replace(/\/+$/, '');

export class FinanceApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status = 500, code = 'FINANCE_ERROR', details?: unknown) {
    super(message);
    this.name = 'FinanceApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const FINANCE_QUERY_KEYS = {
  all: ['finance'] as const,
  meta: () => ['finance', 'meta', getFinanceActorScope()] as const,
  summary: (period = 'this_month', dateFrom = '', dateTo = '') =>
    ['finance', 'summary', getFinanceActorScope(), period, dateFrom, dateTo] as const,
  activity: (period = 'this_month', dateFrom = '', dateTo = '') =>
    ['finance', 'activity', getFinanceActorScope(), period, dateFrom, dateTo] as const,
  batches: () => ['finance', 'batches', getFinanceActorScope()] as const,
  students: (filtersKey = 'all') => ['finance', 'students', getFinanceActorScope(), filtersKey] as const,
  studentHistory: (studentId: string) => ['finance', 'student-history', getFinanceActorScope(), studentId] as const,
  payments: () => ['finance', 'payments', getFinanceActorScope()] as const,
  revenue: () => ['finance', 'revenue', getFinanceActorScope()] as const,
  expenses: (scope = 'company', filtersKey = '') =>
    ['finance', 'expenses', getFinanceActorScope(), scope, filtersKey] as const,
  expenseHistory: (expenseId: string) =>
    ['finance', 'expense-history', getFinanceActorScope(), expenseId] as const,
  memberSummary: (period = 'this_month', dateFrom = '', dateTo = '') =>
    ['finance', 'member-summary', getFinanceActorScope(), period, dateFrom, dateTo] as const,
  reconciliation: ['finance', 'reconciliation'] as const,
};

async function financeFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: getAuthHeaders({
      'Content-Type': 'application/json',
      ...((init.headers as Record<string, string>) || {}),
    }),
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new FinanceApiError(
      (json && (json.error || json.message)) || `Finance API request failed (${res.status})`,
      res.status,
      (json && json.code) || 'FINANCE_API_ERROR',
      json?.details
    );
  }
  return json as T;
}

export function generateIdempotencyKey(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface StudentFinanceLedgerDto {
  studentId: string;
  registerNumber: string | null;
  name: string;
  email: string;
  phone: string;
  college: string;
  batch: string;
  course: string;
  domain: string;
  qrCampaignId: string | null;
  assignedFeePaise: number | null;
  assignedFeeInr: number;
  assignedFeeFormatted: string;
  paidAmountPaise: number;
  paidAmountInr: number;
  paidAmountFormatted: string;
  legacyOpeningPaidPaise: number;
  outstandingPaise: number;
  outstandingInr: number;
  outstandingFormatted: string;
  feeWaived: boolean;
  feeVersion: number;
  paymentStatus: string;
  enrolledDate: string;
  certHold: boolean;
}

export interface PaymentTransactionDto {
  id?: number;
  txnId: string;
  idempotencyKey: string | null;
  sourceType: 'internship_fee' | 'client_service' | 'other';
  studentId: string | null;
  clientId: string | null;
  qrCampaignId: string | null;
  entryType: 'payment' | 'refund' | 'adjustment';
  amountPaise: number;
  amountInr: number;
  amountFormatted: string;
  method: string;
  status: 'confirmed' | 'pending' | 'failed' | 'reversed';
  paymentDate: string;
  payerName: string;
  referenceNo: string;
  notes: string;
  proofUrl: string | null;
  reversesTxnId: string | null;
  recordedByUid: string;
  recordedByMemberId: string | null;
  recordedByName: string;
  recordedByEmail: string;
  isLegacySeed: boolean;
  reconciliationStatus: string;
  version: number;
}

export interface CompanyExpenseDto {
  id: string;
  expenseId: string;
  idempotencyKey: string | null;
  title: string;
  category: string;
  description: string;
  date: string;
  expenseDate: string;
  amountPaise: number;
  amount: number;
  amountFormatted: string;
  status: 'pending_review' | 'approved' | 'rejected';
  fundingSource: 'company_account' | 'member_personal';
  reimbursementStatus: 'not_applicable' | 'pending' | 'reimbursed';
  spentByMemberId: string | null;
  spentByName: string;
  spentByEmail: string;
  recordedByUid: string;
  recordedByMemberId: string | null;
  recordedByName: string;
  recordedByEmail: string;
  approvedByMemberId: string | null;
  approvedByEmail: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
  vendor: string;
  method: string;
  txnRef: string;
  notes: string;
  proofUrl: string | null;
  proofName: string | null;
  proofType: string | null;
  version: number;
}

export interface FinanceSummaryDto {
  timezone: 'Asia/Kolkata';
  period: string;
  dateRange: { start: string; end: string };
  internship: {
    totalStudents: number;
    feeNotSetCount: number;
    waivedCount: number;
    expectedTotalPaise: number;
    collectedAllTimePaise: number;
    legacyOpeningPaise: number;
    periodVerifiedCollectionsPaise: number;
    outstandingTotalPaise: number;
  };
  serviceRevenue: {
    periodVerifiedPaise: number;
    allTimeVerifiedPaise: number;
    periodClientServicePaise?: number;
    allTimeClientServicePaise?: number;
    periodOtherOperatingPaise?: number;
    allTimeOtherOperatingPaise?: number;
    independentCertificatePaise?: number;
  };
  expenses: {
    periodApprovedPaise: number;
    periodPendingReviewPaise: number;
    periodRejectedPaise?: number;
    periodAllRecordedPaise: number;
    allTimeApprovedPaise: number;
    allTimePendingReviewPaise: number;
    allTimeRejectedPaise?: number;
    allTimeRecordedPaise: number;
    pendingReimbursementsPaise: number;
  };
  totals: {
    periodVerifiedRevenuePaise: number;
    allTimeVerifiedRevenuePaise: number;
    pendingTransactionsPaise: number;
    periodNetAfterApprovedExpensesPaise: number;
    periodNetIncludingPendingExpensesPaise?: number;
    allTimeNetAfterApprovedExpensesPaise: number;
    allTimeNetIncludingPendingExpensesPaise: number;
  };
}

export interface FinancePermissionsDto {
  isAdmin: boolean;
  isViewer: boolean;
  canWrite: boolean;
  canViewCompanyExpenses: boolean;
  canViewMemberDetails: boolean;
  canRecordPayment: boolean;
  canModifyStudentFee: boolean;
  canApproveExpenses: boolean;
  canReversePayments: boolean;
  canCreateExpense: boolean;
}

export interface FinanceMemberDto {
  memberId: string;
  name: string;
  email: string;
  role: string;
  department: string;
  isActive: boolean;
  financeRole: string;
}

export interface FinanceMetaDto {
  timezone: string;
  categories: string[];
  actor: {
    memberId: string | null;
    email: string;
    name: string;
    role: string;
    financeRole: string;
  };
  permissions: FinancePermissionsDto;
  members: FinanceMemberDto[];
}

export interface FinanceBatchDto {
  batch: string;
  college: string;
  collegeCount: number;
  domain: string;
  latestEnrolledDate: string;
  studentCount: number;
  feeNotSetCount: number;
  waivedCount: number;
  paidCount: number;
  outstandingCount: number;
  expectedPaise: number;
  collectedPaise: number;
  outstandingPaise: number;
  perStudentFeePaise?: number | null;
}

export interface AwaitingSyncQrBatchDto {
  qrId: string;
  collegeName: string;
  batchLabel: string;
  domain: string;
  amountPaise: number | null;
  startDate: string;
  awaitingCount: number;
}

export interface MemberExpenseSummaryDto {
  memberId: string;
  memberName: string;
  memberEmail: string;
  totalCount: number;
  recordedPaise: number;
  approvedPaise: number;
  pendingPaise: number;
  rejectedPaise: number;
  companyAccountPaise: number;
  pendingReimbursementPaise: number;
  reimbursedPaise: number;
}

export interface FinanceActivityDto {
  id: string;
  kind:
    | 'student_payment'
    | 'service_revenue'
    | 'payment_reversed'
    | 'expense_recorded'
    | 'expense_approved'
    | 'expense_rejected'
    | 'fee_modified';
  title: string;
  subtitle: string;
  amountPaise: number;
  businessDate: string;
  status: string;
  actorName: string;
  entityId: string;
  occurredAt: string;
}

export interface ExpenseAuditLogDto {
  id: number;
  action: string;
  actorMemberId: string | null;
  actorEmail: string;
  actorName: string;
  before: Record<string, any> | null;
  after: Record<string, any> | null;
  reason: string;
  createdAt: string;
}

export async function fetchFinanceMeta() {
  return financeFetch<FinanceMetaDto>('/finance/meta');
}

export async function fetchFinanceSummary(period = 'this_month', dateFrom = '', dateTo = '') {
  const qs = new URLSearchParams({ period });
  if (dateFrom) qs.set('dateFrom', dateFrom);
  if (dateTo) qs.set('dateTo', dateTo);
  return financeFetch<FinanceSummaryDto>(`/finance/summary?${qs.toString()}`);
}

export async function fetchFinanceActivity(params: {
  period?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
} = {}) {
  const qs = new URLSearchParams();
  if (params.period) qs.set('period', params.period);
  if (params.dateFrom) qs.set('dateFrom', params.dateFrom);
  if (params.dateTo) qs.set('dateTo', params.dateTo);
  if (params.limit) qs.set('limit', String(params.limit));
  return financeFetch<{ activity: FinanceActivityDto[] }>(`/finance/activity?${qs.toString()}`);
}

export async function fetchFinanceBatches() {
  return financeFetch<{ batches: FinanceBatchDto[]; awaitingSyncQrBatches: AwaitingSyncQrBatchDto[] }>('/finance/batches');
}

export async function fetchFinanceStudents(filters: Record<string, string> = {}) {
  const qs = new URLSearchParams(filters).toString();
  return financeFetch<{ students: StudentFinanceLedgerDto[] }>(
    `/finance/students${qs ? `?${qs}` : ''}`
  );
}

export async function fetchStudentPaymentHistory(studentId: string) {
  return financeFetch<{
    student: StudentFinanceLedgerDto;
    transactions: PaymentTransactionDto[];
    feeHistory: any[];
  }>(`/finance/students/${encodeURIComponent(studentId)}/payments`);
}

export async function updateStudentAssignedFeeApi(
  studentId: string,
  payload: {
    assignedFeeInr?: number | string | null;
    assignedFeePaise?: number | null;
    feeWaived?: boolean;
    reason: string;
    resolutionNote?: string;
    expectedVersion?: number;
  }
) {
  const res = await financeFetch<{ success: boolean; student: StudentFinanceLedgerDto; rtdbSync?: any }>(
    `/finance/students/${encodeURIComponent(studentId)}/fee`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );
  applyAuthoritativeStudentFeesLocally([res.student]);
  broadcastFinanceMutation('fee_updated');
  return res;
}

export async function updateBatchAssignedFeeApi(
  batchName: string,
  payload: {
    assignedFeeInr?: number | string | null;
    assignedFeePaise?: number | null;
    feeWaived?: boolean;
    includeWaived?: boolean;
    reason?: string;
    resolutionNote?: string;
  }
) {
  const res = await financeFetch<{
    success: boolean;
    batch: string;
    updatedCount: number;
    skippedWaivedCount: number;
    students: StudentFinanceLedgerDto[];
    rtdbSync?: any;
  }>(`/finance/batches/${encodeURIComponent(batchName)}/fee`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  applyAuthoritativeStudentFeesLocally(res.students || []);
  broadcastFinanceMutation('batch_fee_updated');
  return res;
}

export async function recordStudentPaymentApi(payload: {
  studentId: string;
  amountInr?: number | string;
  amountPaise?: number;
  method?: string;
  paymentDate?: string;
  referenceNo?: string;
  notes?: string;
  proofUrl?: string;
  allowOverpayment?: boolean;
  expectedVersion?: number;
  idempotencyKey?: string;
}) {
  const res = await financeFetch<{
    success: boolean;
    idempotentReplay: boolean;
    transaction: PaymentTransactionDto;
    student: StudentFinanceLedgerDto;
    rtdbSync?: any;
  }>('/finance/payments', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      idempotencyKey: payload.idempotencyKey || generateIdempotencyKey('pay'),
    }),
  });
  applyAuthoritativeStudentFeesLocally([res.student]);
  broadcastFinanceMutation('payment_recorded');
  return res;
}

export async function reversePaymentApi(
  txnId: string,
  payload: { reason: string; reversalDate?: string }
) {
  const res = await financeFetch<{
    success: boolean;
    reversedTxnId: string;
    reversalTransaction: PaymentTransactionDto;
    student: StudentFinanceLedgerDto | null;
    rtdbSync?: any;
  }>(`/finance/payments/${encodeURIComponent(txnId)}/reverse`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (res.student) {
    applyAuthoritativeStudentFeesLocally([res.student]);
  }
  broadcastFinanceMutation('payment_reversed');
  return res;
}

export async function fetchServiceRevenueApi(filters: Record<string, string> = {}) {
  const qs = new URLSearchParams(filters).toString();
  return financeFetch<{ entries: PaymentTransactionDto[] }>(
    `/finance/revenue${qs ? `?${qs}` : ''}`
  );
}

export async function recordServiceRevenueApi(payload: {
  sourceType?: 'client_service' | 'other';
  clientId?: string;
  payerName: string;
  amountInr?: number | string;
  amountPaise?: number;
  method?: string;
  status?: 'confirmed' | 'pending';
  paymentDate?: string;
  referenceNo?: string;
  notes?: string;
  proofUrl?: string;
  idempotencyKey?: string;
}) {
  const res = await financeFetch<{
    success: boolean;
    idempotentReplay: boolean;
    transaction: PaymentTransactionDto;
  }>('/finance/revenue', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      idempotencyKey: payload.idempotencyKey || generateIdempotencyKey('rev'),
    }),
  });
  broadcastFinanceMutation('revenue_recorded');
  return res;
}

export async function fetchExpensesApi(filters: Record<string, string> = {}) {
  const qs = new URLSearchParams(filters).toString();
  return financeFetch<{ expenses: CompanyExpenseDto[] }>(
    `/finance/expenses${qs ? `?${qs}` : ''}`
  );
}

export async function createExpenseApi(payload: {
  title: string;
  category: string;
  description: string;
  date?: string;
  amount?: number | string;
  amountPaise?: number;
  fundingSource?: 'company_account' | 'member_personal';
  reimbursementStatus?: 'not_applicable' | 'pending' | 'reimbursed';
  spentByMemberId?: string;
  spentByName?: string;
  spentByEmail?: string;
  vendor?: string;
  method?: string;
  txnRef?: string;
  notes?: string;
  proofUrl?: string;
  proofName?: string;
  proofType?: string;
  autoApprove?: boolean;
  idempotencyKey?: string;
}) {
  const res = await financeFetch<{
    success: boolean;
    idempotentReplay: boolean;
    expense: CompanyExpenseDto;
  }>('/finance/expenses', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      idempotencyKey: payload.idempotencyKey || generateIdempotencyKey('exp'),
    }),
  });
  broadcastFinanceMutation('expense_created');
  return res;
}

export async function updateExpenseApi(
  expenseId: string,
  payload: Record<string, any>
) {
  const res = await financeFetch<{ success: boolean; expense: CompanyExpenseDto }>(
    `/finance/expenses/${encodeURIComponent(expenseId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  broadcastFinanceMutation('expense_updated');
  return res;
}

export async function reviewExpenseApi(
  expenseId: string,
  payload: {
    status: 'approved' | 'rejected' | 'pending_review';
    rejectionReason?: string;
    reimbursementStatus?: 'pending' | 'reimbursed';
    expectedVersion?: number;
  }
) {
  const res = await financeFetch<{ success: boolean; expense: CompanyExpenseDto }>(
    `/finance/expenses/${encodeURIComponent(expenseId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  broadcastFinanceMutation('expense_reviewed');
  return res;
}

export async function deleteExpenseApi(
  expenseId: string,
  reason?: string,
  expectedVersion?: number
) {
  const res = await financeFetch<{ success: boolean; deleted: boolean; expenseId: string }>(
    `/finance/expenses/${encodeURIComponent(expenseId)}`,
    {
      method: 'DELETE',
      body: JSON.stringify({
        reason: reason || 'Deleted in ERP',
        ...(expectedVersion !== undefined ? { expectedVersion } : {}),
      }),
    }
  );
  broadcastFinanceMutation('expense_deleted');
  return res;
}

export async function fetchExpenseHistoryApi(expenseId: string) {
  return financeFetch<{ expense: CompanyExpenseDto; history: ExpenseAuditLogDto[] }>(
    `/finance/expenses/${encodeURIComponent(expenseId)}/history`
  );
}

export async function fetchMemberExpenseSummaryApi(
  period = '',
  dateFrom = '',
  dateTo = ''
) {
  const qs = new URLSearchParams();
  if (period) qs.set('period', period);
  if (dateFrom) qs.set('dateFrom', dateFrom);
  if (dateTo) qs.set('dateTo', dateTo);
  const s = qs.toString();
  return financeFetch<{ members: MemberExpenseSummaryDto[] }>(
    `/finance/expenses/member-summary${s ? `?${s}` : ''}`
  );
}

export async function fetchReconciliationSnapshotApi(includeRtdb = false) {
  return financeFetch<any>(`/finance/reconciliation?includeRtdb=${includeRtdb ? '1' : '0'}`);
}

export async function fetchDatabaseOverviewApi(table: string) {
  return financeFetch<{
    success: boolean;
    table: string;
    rows: any[];
    rowCount: number;
  }>(`/database/overview?table=${encodeURIComponent(table)}`);
}
