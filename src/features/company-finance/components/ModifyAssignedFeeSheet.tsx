import React, { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, RefreshCw, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from './MobileBottomSheet';
import {
  formatPaise,
  paiseToInputString,
} from '../utilities/formatters';
import {
  FINANCE_QUERY_KEYS,
  getErrorMessage,
  isSessionExpiredError,
  isVersionConflictError,
  useUpdateAssignedFeeMutation,
} from '../hooks/useFinanceQueries';
import { validateModifyFeeForm } from '../validation/financeSchemas';
import type { StudentFinanceLedgerDto } from '../types/finance';

interface ModifyAssignedFeeSheetProps {
  open: boolean;
  onClose: () => void;
  student: StudentFinanceLedgerDto | null;
  onRequireSignIn?: () => void;
}

export function ModifyAssignedFeeSheet({
  open,
  onClose,
  student,
  onRequireSignIn,
}: ModifyAssignedFeeSheetProps) {
  const [assignedFeeInput, setAssignedFeeInput] = useState('');
  const [feeWaived, setFeeWaived] = useState(false);
  const [reason, setReason] = useState('');
  const [resolutionNote, setResolutionNote] = useState('');
  const [confirmedChange, setConfirmedChange] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!open || !student) return;
    setFeeWaived(Boolean(student.feeWaived));
    setAssignedFeeInput(
      student.assignedFeePaise !== null && student.assignedFeePaise !== undefined
        ? paiseToInputString(student.assignedFeePaise)
        : ''
    );
    setReason('');
    setResolutionNote('');
    setConfirmedChange(false);
    setServerError(null);
    setHasConflict(false);
    setAttemptedSubmit(false);
  }, [open, student]);

  const validation = useMemo(
    () =>
      validateModifyFeeForm({
        student,
        assignedFeeInput,
        feeWaived,
        reason,
        resolutionNote,
      }),
    [student, assignedFeeInput, feeWaived, reason, resolutionNote]
  );

  const mutation = useUpdateAssignedFeeMutation();

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAttemptedSubmit(true);
    setServerError(null);
    if (!student || !validation.valid || !confirmedChange) return;
    if (mutation.isPending) return;

    try {
      await mutation.mutateAsync({
        studentId: student.studentId,
        payload: {
          assignedFeePaise: validation.newFeePaise,
          feeWaived,
          reason: reason.trim(),
          resolutionNote: resolutionNote.trim() || undefined,
          expectedVersion: student.feeVersion,
        },
      });
      toast.success(`Updated assigned fee for ${student.name}. Payment receipts preserved.`);
      onClose();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        onRequireSignIn?.();
      }
      setHasConflict(isVersionConflictError(err));
      setServerError(getErrorMessage(err, 'Failed to update assigned student fee.'));
    }
  };

  if (!student) return null;

  const footer = (
    <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5">
      <button
        type="button"
        onClick={onClose}
        disabled={mutation.isPending}
        className="min-h-[44px] px-4 rounded-lg border border-[#E5E7EB] bg-white text-sm font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={() => handleSubmit()}
        disabled={mutation.isPending || !validation.valid || !confirmedChange}
        className="min-h-[44px] px-5 rounded-lg bg-[#17202D] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {mutation.isPending ? 'Updating Fee...' : 'Save Fee Modification'}
      </button>
    </div>
  );

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title="Modify Assigned Student Fee"
      subtitle={`${student.name} · ${student.studentId}`}
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3.5 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[#667085]">Original Assigned Fee</span>
            <span className="font-semibold text-[#17202D] tabular-nums">
              {student.feeWaived
                ? 'Waived (₹0)'
                : student.assignedFeePaise !== null
                ? formatPaise(student.assignedFeePaise)
                : 'Fee Not Set'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#667085]">Already Received (Preserved)</span>
            <span className="font-semibold text-[#167647] tabular-nums">
              {formatPaise(student.paidAmountPaise)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#667085]">Current Outstanding</span>
            <span className="font-semibold text-[#17202D] tabular-nums">
              {formatPaise(student.outstandingPaise)}
            </span>
          </div>
        </div>

        <label className="flex items-center gap-3 min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white cursor-pointer">
          <input
            type="checkbox"
            checked={feeWaived}
            onChange={(e) => {
              setFeeWaived(e.target.checked);
              setServerError(null);
            }}
            className="w-4 h-4 accent-[#17202D]"
          />
          <span className="text-sm font-medium text-[#17202D]">
            Waive internship fee completely (₹0 balance due)
          </span>
        </label>

        {!feeWaived && (
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#17202D]">Updated Fee Amount (₹)</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={assignedFeeInput}
              onChange={(e) => {
                setAssignedFeeInput(e.target.value);
                setServerError(null);
              }}
              placeholder="e.g. 800"
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-base font-semibold tabular-nums text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </label>
        )}

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#17202D]">
            Modification Reason <span className="text-[#B42318]">*</span>
          </span>
          <input
            type="text"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setServerError(null);
            }}
            placeholder="e.g. Scholarship discount approved by founder"
            className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
          />
        </label>

        {validation.requiresResolution && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2">
            <div className="flex items-start gap-2 text-xs text-[#9A650D] font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Updated fee is lower than {formatPaise(student.paidAmountPaise)} already collected.
                Receipts are never erased — enter an authorized adjustment/credit resolution note.
              </span>
            </div>
            <input
              type="text"
              value={resolutionNote}
              onChange={(e) => setResolutionNote(e.target.value)}
              placeholder="Authorized resolution note (e.g. Excess adjusted manually)"
              className="w-full min-h-[44px] px-3 rounded-lg border border-amber-300 bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </div>
        )}

        {/* Before & After Preview */}
        {validation.preview && (
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 space-y-2 text-xs">
            <div className="font-semibold text-[#17202D]">Before → After Preview</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[#667085]">Updated Fee</div>
                <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
                  {feeWaived
                    ? 'Waived (₹0)'
                    : validation.newFeePaise !== null
                    ? formatPaise(validation.newFeePaise)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Updated Outstanding</div>
                <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
                  {formatPaise(validation.preview.newOutstandingPaise)} · {validation.preview.newStatus}
                </div>
              </div>
            </div>
          </div>
        )}

        <label className="flex items-start gap-3 p-3 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmedChange}
            onChange={(e) => setConfirmedChange(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-[#17202D]"
          />
          <span className="text-xs text-[#17202D] leading-relaxed">
            I confirm this authorized fee adjustment and understand existing payment receipts remain audited.
          </span>
        </label>

        {((attemptedSubmit && validation.error) || serverError) && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-[#B42318] space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError || validation.error}</span>
            </div>
            {hasConflict && (
              <button
                type="button"
                onClick={async () => {
                  await queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEYS.all });
                  setHasConflict(false);
                  setServerError(null);
                  toast.info('Refreshed latest student fee balance.');
                  onClose();
                }}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-white border border-rose-200 text-[#17202D] font-medium hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Latest Balance</span>
              </button>
            )}
          </div>
        )}
      </form>
    </MobileBottomSheet>
  );
}
