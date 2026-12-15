export {
  FinanceApiError,
  FINANCE_QUERY_KEYS,
  generateIdempotencyKey,
  getFinanceActorScope,
  broadcastFinanceMutation,
  fetchFinanceMeta,
  fetchFinanceSummary,
  fetchFinanceActivity,
  fetchFinanceBatches,
  fetchFinanceStudents,
  fetchStudentPaymentHistory,
  updateStudentAssignedFeeApi,
  updateBatchAssignedFeeApi,
  recordStudentPaymentApi,
  reversePaymentApi,
  fetchExpensesApi,
  createExpenseApi,
  updateExpenseApi,
  reviewExpenseApi,
  deleteExpenseApi,
  fetchExpenseHistoryApi,
  fetchMemberExpenseSummaryApi,
} from '@/lib/financeApi';

const ALLOWED_PROOF_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);
const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export async function uploadOptionalExpenseReceipt(
  file: File
): Promise<{ proofUrl: string; proofName: string; proofType: string }> {
  if (!ALLOWED_PROOF_MIME_TYPES.has(file.type)) {
    throw new Error('Only PNG, JPG, or WebP receipt images are allowed.');
  }
  if (file.size > MAX_PROOF_BYTES) {
    throw new Error('Receipt file exceeds the 5 MB safety limit.');
  }

  const [{ storage }, { ref, uploadBytes, getDownloadURL }] = await Promise.all([
    import('@/lib/firebase'),
    import('firebase/storage'),
  ]);

  const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
  const storageRef = ref(storage, `company_expense_receipts/${Date.now()}_${safeName}`);
  const snapshot = await uploadBytes(storageRef, file, {
    contentType: file.type,
  });
  const proofUrl = await getDownloadURL(snapshot.ref);
  return {
    proofUrl,
    proofName: file.name,
    proofType: file.type,
  };
}
