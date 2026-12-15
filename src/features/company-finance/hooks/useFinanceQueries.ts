import { useEffect } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createExpenseApi,
  deleteExpenseApi,
  fetchExpenseHistoryApi,
  fetchExpensesApi,
  fetchFinanceActivity,
  fetchFinanceBatches,
  fetchFinanceMeta,
  fetchFinanceStudents,
  fetchFinanceSummary,
  fetchMemberExpenseSummaryApi,
  fetchStudentPaymentHistory,
  FinanceApiError,
  FINANCE_QUERY_KEYS,
  recordStudentPaymentApi,
  reversePaymentApi,
  reviewExpenseApi,
  updateExpenseApi,
  updateStudentAssignedFeeApi,
  updateBatchAssignedFeeApi,
} from '../services/financeService';
import type { ExpenseScopeMode, FinancePeriodPreset } from '../types/finance';
import { getIstPeriodRange } from '../utilities/formatters';

const FINANCE_STALE_MS = 15_000;
const VISIBLE_POLL_MS = 45_000;

export { FINANCE_QUERY_KEYS, FinanceApiError };

export function isSessionExpiredError(err: unknown): boolean {
  return err instanceof FinanceApiError && err.status === 401;
}

export function isForbiddenError(err: unknown): boolean {
  return err instanceof FinanceApiError && err.status === 403;
}

export function isVersionConflictError(err: unknown): boolean {
  return err instanceof FinanceApiError && (err.status === 409 || err.code === 'VERSION_CONFLICT');
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong.'): string {
  if (err instanceof FinanceApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/**
 * Keeps /finance React Query caches synchronized whenever changes occur in /admin ERP,
 * another browser tab (via localStorage), or auth session changes.
 */
export function useFinanceCrossTabSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const handleCustom = () => {
      queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEYS.all });
    };
    const handleStorage = (ev: StorageEvent) => {
      if (ev.key === 'atideto_finance_sync_ts' || ev.key === 'atideto_auth_token') {
        queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEYS.all });
      }
    };
    const handleAuthChange = () => {
      queryClient.removeQueries({ queryKey: FINANCE_QUERY_KEYS.all });
    };

    window.addEventListener('atideto_finance_mutated', handleCustom);
    window.addEventListener('storage', handleStorage);
    window.addEventListener('atideto_auth_change', handleAuthChange);
    return () => {
      window.removeEventListener('atideto_finance_mutated', handleCustom);
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('atideto_auth_change', handleAuthChange);
    };
  }, [queryClient]);
}

export function useFinanceMeta() {
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.meta(),
    queryFn: fetchFinanceMeta,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: (count, err) => !(err instanceof FinanceApiError && (err.status === 401 || err.status === 403)) && count < 1,
  });
}

export function useFinanceSummary(
  period: FinancePeriodPreset,
  customStart = '',
  customEnd = ''
) {
  const dateFrom = period === 'custom' ? customStart : '';
  const dateTo = period === 'custom' ? customEnd : '';
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.summary(period, dateFrom, dateTo),
    queryFn: () => fetchFinanceSummary(period, dateFrom, dateTo),
    staleTime: FINANCE_STALE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: VISIBLE_POLL_MS,
    refetchIntervalInBackground: false,
    retry: (count, err) => !(err instanceof FinanceApiError && (err.status === 401 || err.status === 403)) && count < 1,
  });
}

export function useFinanceActivity(
  period: FinancePeriodPreset,
  customStart = '',
  customEnd = '',
  limit = 20
) {
  const dateFrom = period === 'custom' ? customStart : '';
  const dateTo = period === 'custom' ? customEnd : '';
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.activity(period, dateFrom, dateTo),
    queryFn: () => fetchFinanceActivity({ period, dateFrom, dateTo, limit }),
    staleTime: FINANCE_STALE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: VISIBLE_POLL_MS,
    refetchIntervalInBackground: false,
  });
}

export function useFinanceBatches() {
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.batches(),
    queryFn: fetchFinanceBatches,
    staleTime: FINANCE_STALE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: VISIBLE_POLL_MS,
    refetchIntervalInBackground: false,
  });
}

export function useFinanceStudents(filters: Record<string, string> = {}, enabled = true) {
  const serialized = JSON.stringify(filters);
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.students(serialized),
    queryFn: () => fetchFinanceStudents(filters),
    enabled,
    staleTime: FINANCE_STALE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: VISIBLE_POLL_MS,
    refetchIntervalInBackground: false,
  });
}

export function useStudentPaymentHistory(studentId: string | null) {
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.studentHistory(studentId || ''),
    queryFn: () => fetchStudentPaymentHistory(studentId || ''),
    enabled: Boolean(studentId),
    staleTime: 10_000,
    refetchOnWindowFocus: true,
  });
}

export function useExpensesList(
  scope: ExpenseScopeMode,
  params: {
    period: FinancePeriodPreset;
    customStart?: string;
    customEnd?: string;
    memberId?: string;
    category?: string;
    status?: string;
    search?: string;
  },
  enabled = true
) {
  const range = getIstPeriodRange(params.period, params.customStart, params.customEnd);
  const queryObj: Record<string, string> = { scope };
  if (range.start) queryObj.dateFrom = range.start;
  if (range.end) queryObj.dateTo = range.end;
  if (scope === 'company' && params.memberId && params.memberId !== 'all') {
    queryObj.spentByMemberId = params.memberId;
  }
  if (params.category && params.category !== 'all') {
    queryObj.category = params.category;
  }
  if (params.status && params.status !== 'all') {
    queryObj.status = params.status;
  }
  if (params.search && params.search.trim()) {
    queryObj.search = params.search.trim();
  }
  const keyStr = JSON.stringify(queryObj);
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.expenses(scope, keyStr),
    queryFn: () => fetchExpensesApi(queryObj),
    enabled,
    staleTime: FINANCE_STALE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: VISIBLE_POLL_MS,
    refetchIntervalInBackground: false,
    retry: (count, err) => !(err instanceof FinanceApiError && (err.status === 401 || err.status === 403)) && count < 1,
  });
}

export function useMemberExpenseSummary(
  period: FinancePeriodPreset,
  customStart = '',
  customEnd = '',
  enabled = true
) {
  const df = period === 'custom' ? customStart : '';
  const dt = period === 'custom' ? customEnd : '';
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.memberSummary(period, df, dt),
    queryFn: () => fetchMemberExpenseSummaryApi(period, df, dt),
    enabled,
    staleTime: FINANCE_STALE_MS,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: VISIBLE_POLL_MS,
    refetchIntervalInBackground: false,
  });
}

export function useExpenseHistory(expenseId: string | null) {
  return useQuery({
    queryKey: FINANCE_QUERY_KEYS.expenseHistory(expenseId || ''),
    queryFn: () => fetchExpenseHistoryApi(expenseId || ''),
    enabled: Boolean(expenseId),
    staleTime: 10_000,
    refetchOnWindowFocus: true,
  });
}

export function useFinanceInvalidator() {
  const queryClient = useQueryClient();

  const invalidateAfterPaymentOrFee = (studentId?: string) => {
    queryClient.invalidateQueries({ queryKey: ['finance', 'summary'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'activity'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'batches'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'students'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'payments'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'revenue'] });
    if (studentId) {
      queryClient.invalidateQueries({ queryKey: ['finance', 'student-history'] });
    }
  };

  const invalidateAfterExpenseChange = (expenseId?: string) => {
    queryClient.invalidateQueries({ queryKey: ['finance', 'summary'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'activity'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'expenses'] });
    queryClient.invalidateQueries({ queryKey: ['finance', 'member-summary'] });
    if (expenseId) {
      queryClient.invalidateQueries({ queryKey: ['finance', 'expense-history'] });
    }
  };

  return { invalidateAfterPaymentOrFee, invalidateAfterExpenseChange };
}

export function useRecordPaymentMutation() {
  const { invalidateAfterPaymentOrFee } = useFinanceInvalidator();
  return useMutation({
    mutationFn: recordStudentPaymentApi,
    onSuccess: (_data, vars) => {
      invalidateAfterPaymentOrFee(vars.studentId);
    },
  });
}

export function useUpdateAssignedFeeMutation() {
  const { invalidateAfterPaymentOrFee } = useFinanceInvalidator();
  return useMutation({
    mutationFn: ({
      studentId,
      payload,
    }: {
      studentId: string;
      payload: Parameters<typeof updateStudentAssignedFeeApi>[1];
    }) => updateStudentAssignedFeeApi(studentId, payload),
    onSuccess: (_data, vars) => {
      invalidateAfterPaymentOrFee(vars.studentId);
    },
  });
}

export function useUpdateBatchFeeMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      batchName,
      payload,
    }: {
      batchName: string;
      payload: Parameters<typeof updateBatchAssignedFeeApi>[1];
    }) => updateBatchAssignedFeeApi(batchName, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEYS.all });
    },
  });
}

export function useReversePaymentMutation() {
  const { invalidateAfterPaymentOrFee } = useFinanceInvalidator();
  return useMutation({
    mutationFn: ({
      txnId,
      payload,
    }: {
      txnId: string;
      payload: Parameters<typeof reversePaymentApi>[1];
    }) => reversePaymentApi(txnId, payload),
    onSuccess: (data) => {
      invalidateAfterPaymentOrFee(data.student?.studentId);
    },
  });
}

export function useCreateExpenseMutation() {
  const { invalidateAfterExpenseChange } = useFinanceInvalidator();
  return useMutation({
    mutationFn: createExpenseApi,
    onSuccess: (data) => {
      invalidateAfterExpenseChange(data.expense?.expenseId);
    },
  });
}

export function useUpdateExpenseMutation() {
  const { invalidateAfterExpenseChange } = useFinanceInvalidator();
  return useMutation({
    mutationFn: ({
      expenseId,
      payload,
    }: {
      expenseId: string;
      payload: Record<string, unknown>;
    }) => updateExpenseApi(expenseId, payload),
    onSuccess: (_data, vars) => {
      invalidateAfterExpenseChange(vars.expenseId);
    },
  });
}

export function useReviewExpenseMutation() {
  const { invalidateAfterExpenseChange } = useFinanceInvalidator();
  return useMutation({
    mutationFn: ({
      expenseId,
      payload,
    }: {
      expenseId: string;
      payload: Parameters<typeof reviewExpenseApi>[1];
    }) => reviewExpenseApi(expenseId, payload),
    onSuccess: (_data, vars) => {
      invalidateAfterExpenseChange(vars.expenseId);
    },
  });
}

export function useDeleteExpenseMutation() {
  const { invalidateAfterExpenseChange } = useFinanceInvalidator();
  return useMutation({
    mutationFn: ({
      expenseId,
      reason,
      expectedVersion,
    }: {
      expenseId: string;
      reason?: string;
      expectedVersion?: number;
    }) => deleteExpenseApi(expenseId, reason, expectedVersion),
    onSuccess: (_data, vars) => {
      invalidateAfterExpenseChange(vars.expenseId);
    },
  });
}
