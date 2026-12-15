import React, { useState } from 'react';
import { CreditCard, Edit3, History, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from './MobileBottomSheet';
import { FinanceErrorState, StatusPill } from './StateFeedback';
import {
  formatIstTimestamp,
  formatPaise,
  formatShortIstDate,
  getPaymentStatusMeta,
} from '../utilities/formatters';
import {
  getErrorMessage,
  isSessionExpiredError,
  useReversePaymentMutation,
  useStudentPaymentHistory,
} from '../hooks/useFinanceQueries';
import type { FinancePermissionsDto, StudentFinanceLedgerDto } from '../types/finance';

interface StudentPaymentDetailSheetProps {
  open: boolean;
  onClose: () => void;
  studentId: string | null;
  permissions: FinancePermissionsDto | undefined;
  onOpenRecordPayment: (student: StudentFinanceLedgerDto) => void;
  onOpenModifyFee: (student: StudentFinanceLedgerDto) => void;
  onRequireSignIn?: () => void;
}

export function StudentPaymentDetailSheet({
  open,
  onClose,
  studentId,
  permissions,
  onOpenRecordPayment,
  onOpenModifyFee,
  onRequireSignIn,
}: StudentPaymentDetailSheetProps) {
  const historyQuery = useStudentPaymentHistory(open ? studentId : null);
  const reverseMutation = useReversePaymentMutation();
  const [reversingTxnId, setReversingTxnId] = useState<string | null>(null);
  const [reverseReason, setReverseReason] = useState('');

  const student = historyQuery.data?.student || null;
  const transactions = historyQuery.data?.transactions || [];
  const feeHistory = historyQuery.data?.feeHistory || [];

  const handleConfirmReversal = async (txnId: string) => {
    if (reverseReason.trim().length < 3) {
      toast.error('Enter a valid reversal reason (min 3 chars).');
      return;
    }
    try {
      await reverseMutation.mutateAsync({
        txnId,
        payload: { reason: reverseReason.trim() },
      });
      toast.success('Payment transaction reversed with audit entry.');
      setReversingTxnId(null);
      setReverseReason('');
    } catch (err) {
      if (isSessionExpiredError(err)) onRequireSignIn?.();
      toast.error(getErrorMessage(err, 'Failed to reverse payment.'));
    }
  };

  const footer = student ? (
    <div className="flex flex-col sm:flex-row gap-2.5">
      {permissions?.canModifyStudentFee && (
        <button
          type="button"
          onClick={() => onOpenModifyFee(student)}
          className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-4 rounded-lg border border-[#E5E7EB] bg-white text-sm font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
        >
          <Edit3 className="w-4 h-4" />
          <span>Modify Fee</span>
        </button>
      )}
      {permissions?.canRecordPayment && !student.feeWaived && student.outstandingPaise > 0 && (
        <button
          type="button"
          onClick={() => onOpenRecordPayment(student)}
          className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-4 rounded-lg bg-[#17202D] text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
        >
          <CreditCard className="w-4 h-4" />
          <span>Record Payment</span>
        </button>
      )}
    </div>
  ) : undefined;

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title={student ? student.name : 'Student Payment Ledger'}
      subtitle={student ? `${student.studentId} · ${student.college || 'College'}` : undefined}
      footer={footer}
      maxWidthClass="sm:max-w-xl"
    >
      {historyQuery.isLoading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-24 rounded-xl bg-slate-100" />
          <div className="h-28 rounded-xl bg-slate-100" />
        </div>
      ) : historyQuery.isError ? (
        <FinanceErrorState
          message={getErrorMessage(historyQuery.error)}
          isUnauthorized={isSessionExpiredError(historyQuery.error)}
          onRetry={() => historyQuery.refetch()}
        />
      ) : student ? (
        <div className="space-y-5">
          {/* Student Overview Ledger */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-[#667085]">
                {student.batch || 'Unassigned Batch'} · {student.domain || 'Internship'}
              </div>
              <StatusPill badge={getPaymentStatusMeta(student.paymentStatus)} />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E5E7EB] text-xs">
              <div>
                <div className="text-[#667085]">Assigned Fee</div>
                <div className="text-sm font-semibold text-[#17202D] tabular-nums mt-0.5">
                  {student.feeWaived
                    ? 'Waived'
                    : student.assignedFeePaise !== null
                    ? formatPaise(student.assignedFeePaise)
                    : 'Not Set'}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Confirmed Paid</div>
                <div className="text-sm font-semibold text-[#167647] tabular-nums mt-0.5">
                  {formatPaise(student.paidAmountPaise)}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Outstanding</div>
                <div className="text-sm font-semibold text-[#B42318] tabular-nums mt-0.5">
                  {formatPaise(student.outstandingPaise)}
                </div>
              </div>
            </div>
            {student.legacyOpeningPaidPaise > 0 && (
              <div className="text-[11px] text-[#667085] pt-1 border-t border-[#E5E7EB]">
                Includes {formatPaise(student.legacyOpeningPaidPaise)} pre-stabilization opening balance.
              </div>
            )}
          </div>

          {/* Payment Transactions */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
                Payment Receipts ({transactions.length})
              </h3>
            </div>
            {transactions.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 text-xs text-[#667085]">
                No post-stabilization payment transactions recorded yet.
              </div>
            ) : (
              <div className="space-y-2">
                {transactions.map((txn) => {
                  const isReversed = txn.status === 'reversed' || txn.entryType === 'refund';
                  const canReverse =
                    permissions?.canReversePayments &&
                    txn.status === 'confirmed' &&
                    txn.entryType === 'payment';

                  return (
                    <div
                      key={txn.txnId}
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        isReversed
                          ? 'border-rose-200 bg-rose-50/50'
                          : 'border-[#E5E7EB] bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#17202D] text-sm tabular-nums">
                          {txn.entryType === 'refund' ? '-' : ''}
                          {formatPaise(txn.amountPaise)}
                        </span>
                        <span className="text-[#667085]">
                          {formatShortIstDate(txn.paymentDate, true)} · {txn.method}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#667085]">
                        <span>
                          Recorded by <strong className="text-[#17202D] font-medium">{txn.recordedByName || txn.recordedByEmail || 'Member'}</strong>
                          {txn.referenceNo ? ` · Ref: ${txn.referenceNo}` : ''}
                        </span>
                        <span className="uppercase font-medium">
                          {txn.status}
                        </span>
                      </div>
                      {txn.notes && (
                        <div className="text-[11px] text-[#667085]">{txn.notes}</div>
                      )}

                      {canReverse && reversingTxnId !== txn.txnId && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setReversingTxnId(txn.txnId);
                              setReverseReason('');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B42318] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Reverse Transaction</span>
                          </button>
                        </div>
                      )}

                      {reversingTxnId === txn.txnId && (
                        <div className="pt-2 space-y-2 border-t border-[#E5E7EB]">
                          <input
                            type="text"
                            value={reverseReason}
                            onChange={(e) => setReverseReason(e.target.value)}
                            placeholder="Mandatory reversal reason"
                            className="w-full min-h-[40px] px-2.5 rounded-lg border border-rose-200 bg-white text-xs text-[#17202D]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmReversal(txn.txnId)}
                              disabled={reverseMutation.isPending}
                              className="min-h-[36px] px-3 rounded-lg bg-[#B42318] text-white text-xs font-medium cursor-pointer"
                            >
                              {reverseMutation.isPending ? 'Reversing...' : 'Confirm Reversal'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setReversingTxnId(null)}
                              className="min-h-[36px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-xs text-[#667085] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Assigned Fee Adjustment Audit Trail */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#667085] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Fee Modification History ({feeHistory.length})</span>
            </h3>
            {feeHistory.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-xs text-[#667085]">
                No assigned fee adjustments logged.
              </div>
            ) : (
              <div className="space-y-2">
                {feeHistory.map((h: {
                  id: number;
                  previousFeePaise: number | null;
                  updatedFeePaise: number | null;
                  updatedWaived?: boolean;
                  reason?: string;
                  resolutionNote?: string;
                  changedByName?: string;
                  changedByEmail?: string;
                  createdAt?: string;
                }) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-medium text-[#17202D]">
                      <span className="tabular-nums">
                        {h.previousFeePaise !== null ? formatPaise(h.previousFeePaise) : 'Not Set'}
                        {' → '}
                        {h.updatedWaived
                          ? 'Waived'
                          : h.updatedFeePaise !== null
                          ? formatPaise(h.updatedFeePaise)
                          : 'Not Set'}
                      </span>
                      <span className="text-[11px] font-normal text-[#667085]">
                        {formatIstTimestamp(h.createdAt)}
                      </span>
                    </div>
                    <div className="text-[#17202D]">{h.reason}</div>
                    {h.resolutionNote && (
                      <div className="text-[11px] text-[#9A650D]">
                        Resolution: {h.resolutionNote}
                      </div>
                    )}
                    <div className="text-[11px] text-[#667085]">
                      Changed by {h.changedByName || h.changedByEmail || 'Admin'}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </MobileBottomSheet>
  );
}
