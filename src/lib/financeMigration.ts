import type { RevenueRecord, ExpenseRecord } from './financeTypes';
import { parseCurrencyNumber } from './certificateStore';

export interface MigrationResult {
  revenue: RevenueRecord[];
  expenses: ExpenseRecord[];
}

/**
 * Legacy fallback mapper used strictly when MySQL /api/finance/* is unavailable.
 * Fixed in Phase 1 to NEVER double-count `paymentsList` and `students.feePaid` together,
 * and to NEVER fabricate today's IST date onto historical opening student balances.
 */
export async function migrateHistoricalData(
  paymentsList: any[],
  students: any[],
  crmClients: any[],
  expensesList: any[],
  currentUserEmail: string
): Promise<MigrationResult> {
  const now = Date.now();
  const revenue: RevenueRecord[] = [];
  const expenses: ExpenseRecord[] = [];
  const recordedStudentRefs = new Set<string>();

  let revenueCounter = 1;
  let expenseCounter = 1;

  (paymentsList || []).forEach((p) => {
    const statusLower = String(p.status || '').toLowerCase();
    const isConfirmed =
      statusLower === 'verified' ||
      statusLower === 'cleared' ||
      statusLower === 'success' ||
      statusLower === 'confirmed';
    if (!isConfirmed) return;

    const amount = p.amountPaise !== undefined ? Math.round(Number(p.amountPaise) / 100) : parseCurrencyNumber(p.amount);
    if (amount <= 0) return;

    const studentRef = String(p.studentId || p.student_id || p.studentName || p.student_name || p.payer || '')
      .trim()
      .toLowerCase();
    if (studentRef) recordedStudentRefs.add(studentRef);

    const isClientService = p.sourceType === 'client_service' || Boolean(p.clientId || p.client_id);
    revenue.push({
      id: p.txnId || p.txn_id || p.id || `REV-${new Date().getFullYear()}-${String(revenueCounter++).padStart(4, '0')}`,
      date: p.date || p.paymentDate || '',
      source: isClientService ? 'service' : 'internship',
      referenceId: p.studentId || p.student_id || p.clientId || p.client_id || '',
      payer: p.payerName || p.payer || p.studentName || p.student_name || 'Student',
      amount,
      method: p.method || 'UPI',
      status: 'confirmed',
      txnRef: p.txnId || p.txn_id || p.id,
      notes: p.notes || p.course || 'Payment ledger entry',
      createdBy: p.recordedByEmail || currentUserEmail,
      createdAt: now,
    });
  });

  // Include ONLY student opening balances that do not already appear in paymentsList
  (students || []).forEach((s) => {
    const sidKey = String(s.studentId || s.id || '').trim().toLowerCase();
    const nameKey = String(s.name || '').trim().toLowerCase();
    if ((sidKey && recordedStudentRefs.has(sidKey)) || (nameKey && recordedStudentRefs.has(nameKey))) {
      return;
    }
    const paid = s.paidAmountPaise !== undefined
      ? Math.round(Number(s.paidAmountPaise) / 100)
      : parseCurrencyNumber(s.feePaid);
    if (paid > 0) {
      revenue.push({
        id: `OPEN-${s.studentId || s.id || revenueCounter++}`,
        date: s.enrolledDate || s.startDate || s.issueDate || '',
        source: 'internship',
        referenceId: s.id,
        payer: s.name,
        amount: paid,
        method: 'Legacy Opening Balance',
        status: 'confirmed',
        txnRef: `OPEN-${s.id}`,
        notes: `Historical student opening paid balance (${s.domain || 'Internship'})`,
        createdBy: currentUserEmail,
        createdAt: now,
        isLegacySeed: true,
        reconciliationStatus: 'seed_baseline',
      });
    }
  });

  (crmClients || []).forEach((c) => {
    const received = c.receivedAmount || parseCurrencyNumber(c.amountPaid);
    if (received > 0) {
      const hasClientTxn = revenue.some(
        (r) => r.source === 'service' && (r.referenceId === c.id || r.payer === c.name)
      );
      if (!hasClientTxn) {
        revenue.push({
          id: `REV-CLT-${c.id || revenueCounter++}`,
          date: c.paymentDate || '',
          source: 'service',
          referenceId: c.id,
          payer: c.name,
          amount: received,
          method: 'Client Payment',
          status: 'confirmed',
          txnRef: `CLT-${c.id}`,
          notes: `Client project revenue: ${c.project || ''}`,
          createdBy: currentUserEmail,
          createdAt: now,
        });
      }
    }
  });

  (expensesList || []).forEach((e) => {
    const amount = e.numericAmount || parseCurrencyNumber(e.amount);
    if (amount > 0) {
      expenses.push({
        id: e.id || `EXP-${new Date().getFullYear()}-${String(expenseCounter++).padStart(4, '0')}`,
        title: e.title,
        category: e.category || 'Other Company Expenses',
        description: e.description || e.title,
        date: e.date || '',
        amount,
        status: e.status || 'approved',
        proofUrl: e.proofUrl || '',
        proofName: e.proofName || '',
        proofType: e.proofType || '',
        vendor: e.vendor,
        txnRef: e.txnRef || e.id,
        submittedBy: e.submittedBy || currentUserEmail,
        submittedAt: now,
        approvedBy: e.approvedBy || currentUserEmail,
        approvedAt: now,
      });
    }
  });

  return { revenue, expenses };
}

export function getMigrationStatus(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('finance_migrated') === 'true';
}

export function setMigrationStatus() {
  if (typeof window === 'undefined') return;
  localStorage.setItem('finance_migrated', 'true');
}
