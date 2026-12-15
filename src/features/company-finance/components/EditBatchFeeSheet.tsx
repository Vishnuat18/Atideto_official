import React, { useEffect, useState } from 'react';
import { AlertCircle, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from './MobileBottomSheet';
import { FinanceApiError } from '../services/financeService';
import { getErrorMessage, isSessionExpiredError, useUpdateBatchFeeMutation } from '../hooks/useFinanceQueries';
import { formatPaise, paiseToInputString } from '../utilities/formatters';
import { parseCurrencyInputToPaise } from '../validation/financeSchemas';

interface EditBatchFeeSheetProps {
  open: boolean;
  onClose: () => void;
  batchName: string;
  studentCount: number;
  currentPerStudentFeePaise?: number | null;
  waivedCount?: number;
  onRequireSignIn?: () => void;
}

export function EditBatchFeeSheet({
  open,
  onClose,
  batchName,
  studentCount,
  currentPerStudentFeePaise = null,
  waivedCount = 0,
  onRequireSignIn,
}: EditBatchFeeSheetProps) {
  const [feeInput, setFeeInput] = useState('');
  const [requiresResolution, setRequiresResolution] = useState(false);
  const [confirmAdjustment, setConfirmAdjustment] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const mutation = useUpdateBatchFeeMutation();

  useEffect(() => {
    if (!open) return;
    setFeeInput(
      currentPerStudentFeePaise !== null && currentPerStudentFeePaise !== undefined
        ? paiseToInputString(currentPerStudentFeePaise)
        : ''
    );
    setRequiresResolution(false);
    setConfirmAdjustment(false);
    setServerError(null);
  }, [open, batchName, currentPerStudentFeePaise]);

  const parsedPaise = parseCurrencyInputToPaise(feeInput);
  const validAmount = parsedPaise !== null && parsedPaise >= 0;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setServerError(null);
    if (!validAmount || parsedPaise === null) {
      setServerError('Enter a valid total payment amount (₹0 or above).');
      return;
    }
    if (requiresResolution && !confirmAdjustment) {
      setServerError('Confirm adjustment above existing student receipts to proceed.');
      return;
    }
    if (mutation.isPending) return;

    try {
      const result = await mutation.mutateAsync({
        batchName,
        payload: {
          assignedFeePaise: parsedPaise,
          reason: `Updated batch total payment to ${formatPaise(parsedPaise)}`,
          ...(confirmAdjustment
            ? { resolutionNote: 'Authorized batch total adjustment preserving paid receipts' }
            : {}),
        },
      });
      toast.success(
        `Updated total payment (${formatPaise(parsedPaise)}) for ${result.updatedCount} student${
          result.updatedCount === 1 ? '' : 's'
        } in ${batchName}.`
      );
      onClose();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        onRequireSignIn?.();
      }
      if (
        err instanceof FinanceApiError &&
        err.code === 'FEE_BELOW_PAID_REQUIRES_RESOLUTION'
      ) {
        setRequiresResolution(true);
      }
      setServerError(getErrorMessage(err, 'Could not update batch total payment.'));
    }
  };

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
        disabled={mutation.isPending || !validAmount}
        className="min-h-[44px] flex-1 sm:flex-initial sm:min-w-[200px] px-5 rounded-lg bg-[#17202D] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
      >
        {mutation.isPending ? 'Updating Batch...' : 'Update Entire Batch'}
      </button>
    </div>
  );

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title="Edit Batch Total Payment"
      subtitle={`${batchName} · ${studentCount} student${studentCount === 1 ? '' : 's'}`}
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3 text-xs">
          <div>
            <div className="text-[#667085]">Batch Students</div>
            <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
              {studentCount}
              {waivedCount > 0 ? ` (${waivedCount} waived kept)` : ''}
            </div>
          </div>
          <div>
            <div className="text-[#667085]">Current Per Student</div>
            <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
              {currentPerStudentFeePaise !== null && currentPerStudentFeePaise !== undefined
                ? formatPaise(currentPerStudentFeePaise)
                : 'Mixed / Not Set'}
            </div>
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#17202D]">
            Total Payment per Student (₹) <span className="text-[#B42318]">*</span>
          </span>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-[#667085]">
              ₹
            </span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={feeInput}
              onChange={(e) => {
                setFeeInput(e.target.value);
                setRequiresResolution(false);
                setConfirmAdjustment(false);
                setServerError(null);
              }}
              placeholder="e.g. 2500"
              className="w-full min-h-[48px] pl-8 pr-3 rounded-lg border border-[#E5E7EB] bg-white text-base font-semibold tabular-nums text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </div>
        </label>

        {requiresResolution && (
          <label className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-[#9A650D] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmAdjustment}
              onChange={(e) => setConfirmAdjustment(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-[#17202D]"
            />
            <span className="leading-relaxed">
              Some students already paid more than {validAmount && parsedPaise !== null ? formatPaise(parsedPaise) : 'this fee'}. Confirm keeping their existing payment receipts untouched.
            </span>
          </label>
        )}

        {serverError && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-[#B42318]">
            {requiresResolution ? (
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{serverError}</span>
          </div>
        )}
      </form>
    </MobileBottomSheet>
  );
}
