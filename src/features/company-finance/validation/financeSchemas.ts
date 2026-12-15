import type { StudentFinanceLedgerDto } from '../types/finance';

export function parseCurrencyInputToPaise(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw * 100);
  }
  const clean = String(raw).replace(/[₹,\s]/g, '').trim();
  if (!clean || clean.startsWith('-')) return null;
  if (!/^\d+(?:\.\d{1,2})?$/.test(clean)) return null;
  const num = Number(clean);
  if (!Number.isFinite(num) || num < 0 || num > 100_000_000) return null;
  return Math.round(num * 100);
}

export interface PaymentValidationResult {
  valid: boolean;
  error: string | null;
  amountPaise: number;
  preview: {
    newPaidPaise: number;
    newOutstandingPaise: number;
    newStatus: string;
  } | null;
}

export function validateStudentPaymentForm(params: {
  student: StudentFinanceLedgerDto | null;
  amountInput: string;
  paymentDate: string;
  method: string;
  allowOverpayment?: boolean;
}): PaymentValidationResult {
  const { student, amountInput, paymentDate, method, allowOverpayment = false } = params;
  if (!student) {
    return { valid: false, error: 'Select a student first.', amountPaise: 0, preview: null };
  }
  if (student.feeWaived) {
    return {
      valid: false,
      error: 'Student fee is marked as waived. Modify the fee setting before recording a payment.',
      amountPaise: 0,
      preview: null,
    };
  }
  if (student.assignedFeePaise === null || student.assignedFeePaise === undefined) {
    return {
      valid: false,
      error: 'Assigned fee is not set yet. Ask an administrator to assign the fee before recording payment.',
      amountPaise: 0,
      preview: null,
    };
  }

  const amountPaise = parseCurrencyInputToPaise(amountInput);
  if (amountPaise === null || amountPaise <= 0) {
    return {
      valid: false,
      error: 'Enter a valid payment amount greater than ₹0.',
      amountPaise: 0,
      preview: null,
    };
  }

  if (!allowOverpayment && amountPaise > student.outstandingPaise) {
    return {
      valid: false,
      error: `Payment exceeds remaining due of ₹${(student.outstandingPaise / 100).toLocaleString('en-IN')}.`,
      amountPaise,
      preview: null,
    };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(paymentDate || '').trim())) {
    return {
      valid: false,
      error: 'Select a valid payment date.',
      amountPaise,
      preview: null,
    };
  }

  if (!String(method || '').trim()) {
    return { valid: false, error: 'Choose a payment method.', amountPaise, preview: null };
  }

  const newPaidPaise = student.paidAmountPaise + amountPaise;
  const newOutstandingPaise = Math.max(0, student.assignedFeePaise - newPaidPaise);
  const newStatus =
    newOutstandingPaise === 0
      ? 'Fully Paid'
      : newPaidPaise > 0
      ? 'Partially Paid'
      : 'Payment Due';

  return {
    valid: true,
    error: null,
    amountPaise,
    preview: {
      newPaidPaise,
      newOutstandingPaise,
      newStatus,
    },
  };
}

export interface FeeModificationValidationResult {
  valid: boolean;
  error: string | null;
  requiresResolution: boolean;
  newFeePaise: number | null;
  preview: {
    newOutstandingPaise: number;
    newStatus: string;
  } | null;
}

export function validateModifyFeeForm(params: {
  student: StudentFinanceLedgerDto | null;
  assignedFeeInput: string;
  feeWaived: boolean;
  reason: string;
  resolutionNote: string;
}): FeeModificationValidationResult {
  const { student, assignedFeeInput, feeWaived, reason, resolutionNote } = params;
  if (!student) {
    return {
      valid: false,
      error: 'Student record missing.',
      requiresResolution: false,
      newFeePaise: null,
      preview: null,
    };
  }

  const cleanReason = reason.trim();
  if (cleanReason.length < 3) {
    return {
      valid: false,
      error: 'Enter a clear modification reason (at least 3 characters).',
      requiresResolution: false,
      newFeePaise: null,
      preview: null,
    };
  }

  if (feeWaived) {
    return {
      valid: true,
      error: null,
      requiresResolution: student.paidAmountPaise > 0 && !resolutionNote.trim(),
      newFeePaise: 0,
      preview: {
        newOutstandingPaise: 0,
        newStatus: 'Waived',
      },
    };
  }

  const newFeePaise = parseCurrencyInputToPaise(assignedFeeInput);
  if (newFeePaise === null) {
    return {
      valid: false,
      error: 'Enter a valid non-negative fee amount in INR.',
      requiresResolution: false,
      newFeePaise: null,
      preview: null,
    };
  }

  const belowPaid = newFeePaise < student.paidAmountPaise;
  if (belowPaid && resolutionNote.trim().length < 3) {
    return {
      valid: false,
      error: 'New fee is below amount already received. Enter an authorized resolution note.',
      requiresResolution: true,
      newFeePaise,
      preview: {
        newOutstandingPaise: 0,
        newStatus: 'Fully Paid',
      },
    };
  }

  const newOutstandingPaise = Math.max(0, newFeePaise - student.paidAmountPaise);
  const newStatus =
    newFeePaise === 0 || newOutstandingPaise === 0
      ? 'Fully Paid'
      : student.paidAmountPaise > 0
      ? 'Partially Paid'
      : 'Payment Due';

  return {
    valid: true,
    error: null,
    requiresResolution: belowPaid,
    newFeePaise,
    preview: {
      newOutstandingPaise,
      newStatus,
    },
  };
}

export interface QuickExpenseValidationResult {
  valid: boolean;
  error: string | null;
  amountPaise: number;
}

export function validateQuickExpenseForm(params: {
  amountInput: string;
  category: string;
  reason?: string;
  date: string;
}): QuickExpenseValidationResult {
  const amountPaise = parseCurrencyInputToPaise(params.amountInput);
  if (amountPaise === null || amountPaise <= 0) {
    return { valid: false, error: 'Enter a valid expense amount greater than ₹0.', amountPaise: 0 };
  }
  if (!String(params.category || '').trim()) {
    return { valid: false, error: 'Select an expense category.', amountPaise };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(params.date || '').trim())) {
    return { valid: false, error: 'Select a valid spending date.', amountPaise };
  }
  return { valid: true, error: null, amountPaise };
}
