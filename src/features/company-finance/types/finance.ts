import type {
  AwaitingSyncQrBatchDto,
  CompanyExpenseDto,
  ExpenseAuditLogDto,
  FinanceActivityDto,
  FinanceBatchDto,
  FinanceMemberDto,
  FinanceMetaDto,
  FinancePermissionsDto,
  FinanceSummaryDto,
  MemberExpenseSummaryDto,
  PaymentTransactionDto,
  StudentFinanceLedgerDto,
} from '@/lib/financeApi';

export type {
  AwaitingSyncQrBatchDto,
  CompanyExpenseDto,
  ExpenseAuditLogDto,
  FinanceActivityDto,
  FinanceBatchDto,
  FinanceMemberDto,
  FinanceMetaDto,
  FinancePermissionsDto,
  FinanceSummaryDto,
  MemberExpenseSummaryDto,
  PaymentTransactionDto,
  StudentFinanceLedgerDto,
};

export type FinancePeriodPreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'this_year'
  | 'all_time'
  | 'custom';

export type BatchFilterMode = 'outstanding' | 'all';

export type StudentPaymentFilter =
  | 'all'
  | 'pending'
  | 'partially_paid'
  | 'fully_paid'
  | 'fee_not_set'
  | 'waived';

export type ExpenseScopeMode = 'mine' | 'company';

export const FINANCE_PAYMENT_METHODS = [
  'UPI',
  'Cash',
  'Bank Transfer',
  'Card',
  'Other',
] as const;

export const CANONICAL_EXPENSE_CATEGORIES = [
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
] as const;

export const PERIOD_PRESET_OPTIONS: { value: FinancePeriodPreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'all_time', label: 'All Time' },
  { value: 'custom', label: 'Custom Range' },
];
