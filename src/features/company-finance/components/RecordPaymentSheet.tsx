import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, RefreshCw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from './MobileBottomSheet';
import { StatusPill } from './StateFeedback';
import {
  FINANCE_PAYMENT_METHODS,
  type StudentFinanceLedgerDto,
} from '../types/finance';
import {
  formatPaise,
  getPaymentStatusMeta,
  getTodayIstDate,
  paiseToInputString,
} from '../utilities/formatters';
import { generateIdempotencyKey } from '../services/financeService';
import {
  FINANCE_QUERY_KEYS,
  getErrorMessage,
  isSessionExpiredError,
  isVersionConflictError,
  useFinanceStudents,
  useRecordPaymentMutation,
} from '../hooks/useFinanceQueries';
import { validateStudentPaymentForm } from '../validation/financeSchemas';

interface RecordPaymentSheetProps {
  open: boolean;
  onClose: () => void;
  student: StudentFinanceLedgerDto | null;
  onRequireSignIn?: () => void;
}

export function RecordPaymentSheet({
  open,
  onClose,
  student: initialStudent,
  onRequireSignIn,
}: RecordPaymentSheetProps) {
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [amountInput, setAmountInput] = useState<string>('');
  const [method, setMethod] = useState<string>('UPI');
  const [paymentDate, setPaymentDate] = useState<string>(() => getTodayIstDate());
  const [referenceNo, setReferenceNo] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState<boolean>(false);
  const [attemptedSubmit, setAttemptedSubmit] = useState<boolean>(false);
  const queryClient = useQueryClient();

  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey('pay'));

  const needStudentPicker = open && !initialStudent;
  const studentsQuery = useFinanceStudents(
    studentSearch.trim() ? { search: studentSearch.trim() } : {},
    needStudentPicker
  );

  const activeStudent = useMemo(() => {
    if (initialStudent) return initialStudent;
    const list = studentsQuery.data?.students || [];
    return list.find((s) => s.studentId === selectedStudentId) || null;
  }, [initialStudent, selectedStudentId, studentsQuery.data?.students]);

  const pickerCandidates = useMemo(() => {
    const list = studentsQuery.data?.students || [];
    const q = studentSearch.trim().toLowerCase();
    return list
      .filter((s) => !s.feeWaived && s.assignedFeePaise !== null && s.outstandingPaise > 0)
      .filter(
        (s) =>
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.studentId.toLowerCase().includes(q) ||
          s.batch.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [studentSearch, studentsQuery.data?.students]);

  useEffect(() => {
    if (!open) return;
    idempotencyKeyRef.current = generateIdempotencyKey('pay');
    setServerError(null);
    setHasConflict(false);
    setAttemptedSubmit(false);
    setMethod('UPI');
    setPaymentDate(getTodayIstDate());
    setReferenceNo('');
    setNotes('');
    setStudentSearch('');
    if (initialStudent) {
      setSelectedStudentId(initialStudent.studentId);
      setAmountInput(
        initialStudent.outstandingPaise > 0
          ? paiseToInputString(initialStudent.outstandingPaise)
          : ''
      );
    } else {
      setSelectedStudentId('');
      setAmountInput('');
    }
  }, [open, initialStudent]);

  // Reset idempotency key ONLY if user edits core transaction values after a failed non-network error
  const handleAmountChange = (val: string) => {
    setAmountInput(val);
    setServerError(null);
  };

  const handleSelectPickerStudent = (st: StudentFinanceLedgerDto) => {
    idempotencyKeyRef.current = generateIdempotencyKey('pay');
    setSelectedStudentId(st.studentId);
    setAmountInput(st.outstandingPaise > 0 ? paiseToInputString(st.outstandingPaise) : '');
    setServerError(null);
    setAttemptedSubmit(false);
  };

  const validation = useMemo(
    () =>
      validateStudentPaymentForm({
        student: activeStudent,
        amountInput,
        paymentDate,
        method,
      }),
    [activeStudent, amountInput, paymentDate, method]
  );

  const mutation = useRecordPaymentMutation();

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAttemptedSubmit(true);
    setServerError(null);

    if (!validation.valid || !activeStudent) return;
    if (mutation.isPending) return;

    try {
      const result = await mutation.mutateAsync({
        studentId: activeStudent.studentId,
        amountPaise: validation.amountPaise,
        method,
        paymentDate,
        referenceNo: referenceNo.trim() || undefined,
        notes: notes.trim() || undefined,
        expectedVersion: activeStudent.feeVersion,
        idempotencyKey: idempotencyKeyRef.current,
      });

      toast.success(
        result.idempotentReplay
          ? `Payment already confirmed (${result.student.paidAmountFormatted} total paid).`
          : `Recorded ${formatPaise(validation.amountPaise)} for ${activeStudent.name}.`
      );
      idempotencyKeyRef.current = generateIdempotencyKey('pay');
      onClose();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        onRequireSignIn?.();
      }
      setHasConflict(isVersionConflictError(err));
      // Keep entered values + idempotencyKey intact for safe retry on network/timeout failure
      setServerError(getErrorMessage(err, 'Could not record payment. Check connection and retry.'));
    }
  };

  const fillFullDue = () => {
    if (!activeStudent) return;
    setAmountInput(paiseToInputString(activeStudent.outstandingPaise));
    setServerError(null);
  };

  const switchToCustom = () => {
    setAmountInput('');
    setServerError(null);
  };

  const footer = (
    <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5">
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
        disabled={mutation.isPending || !activeStudent || !validation.valid}
        className="min-h-[44px] flex-1 sm:flex-initial sm:min-w-[190px] px-5 rounded-lg bg-[#17202D] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
      >
        {mutation.isPending
          ? 'Saving Payment...'
          : validation.valid && activeStudent
          ? `Confirm ${formatPaise(validation.amountPaise)}`
          : 'Confirm Payment'}
      </button>
    </div>
  );

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title="Record Student Payment"
      subtitle={
        activeStudent
          ? `${activeStudent.name} · ${activeStudent.studentId}`
          : 'Select an internship student with pending balance'
      }
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {needStudentPicker && (
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#17202D]">
              Select Student With Pending Due
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by student name, ID, or batch..."
                className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-sm text-[#17202D] focus:outline-none focus:bg-white focus:border-[#17202D]"
              />
            </div>

            {studentsQuery.isLoading ? (
              <div className="text-xs text-[#667085] py-2">Loading pending students...</div>
            ) : pickerCandidates.length === 0 ? (
              <div className="p-3 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] text-xs text-[#667085]">
                No students with outstanding assigned fees match this search.
              </div>
            ) : (
              <div className="max-h-44 overflow-y-auto divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white">
                {pickerCandidates.map((st) => {
                  const selected = st.studentId === selectedStudentId;
                  return (
                    <button
                      key={st.studentId}
                      type="button"
                      onClick={() => handleSelectPickerStudent(st)}
                      className={`w-full min-h-[44px] px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected ? 'bg-[#17202D] text-white' : 'hover:bg-slate-50 text-[#17202D]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate">{st.name}</div>
                        <div
                          className={`text-[11px] truncate ${
                            selected ? 'text-slate-300' : 'text-[#667085]'
                          }`}
                        >
                          {st.studentId} · {st.batch || 'No Batch'}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold tabular-nums shrink-0 ${
                          selected ? 'text-white' : 'text-[#B42318]'
                        }`}
                      >
                        Due {formatPaise(st.outstandingPaise)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeStudent && (
          <>
            {/* Current Student Summary Card */}
            <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#17202D] truncate">
                    {activeStudent.name}
                  </div>
                  <div className="text-xs text-[#667085]">
                    {activeStudent.studentId} · {activeStudent.batch || 'Unassigned Batch'}
                  </div>
                </div>
                <StatusPill badge={getPaymentStatusMeta(activeStudent.paymentStatus)} />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E5E7EB] text-xs">
                <div>
                  <div className="text-[#667085]">Assigned Fee</div>
                  <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
                    {activeStudent.assignedFeePaise !== null
                      ? formatPaise(activeStudent.assignedFeePaise)
                      : 'Not Set'}
                  </div>
                </div>
                <div>
                  <div className="text-[#667085]">Received</div>
                  <div className="font-semibold text-[#167647] tabular-nums mt-0.5">
                    {formatPaise(activeStudent.paidAmountPaise)}
                  </div>
                </div>
                <div>
                  <div className="text-[#667085]">Remaining Due</div>
                  <div className="font-semibold text-[#B42318] tabular-nums mt-0.5">
                    {formatPaise(activeStudent.outstandingPaise)}
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Payment Actions */}
            {activeStudent.outstandingPaise > 0 && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={fillFullDue}
                  className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    amountInput === paiseToInputString(activeStudent.outstandingPaise)
                      ? 'bg-[#17202D] text-white border-[#17202D]'
                      : 'bg-white text-[#17202D] border-[#E5E7EB] hover:bg-slate-50'
                  }`}
                >
                  Full Due ({formatPaise(activeStudent.outstandingPaise)})
                </button>
                <button
                  type="button"
                  onClick={switchToCustom}
                  className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                    amountInput !== paiseToInputString(activeStudent.outstandingPaise)
                      ? 'bg-[#17202D] text-white border-[#17202D]'
                      : 'bg-white text-[#17202D] border-[#E5E7EB] hover:bg-slate-50'
                  }`}
                >
                  Custom Amount
                </button>
              </div>
            )}

            {/* Amount Input */}
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#17202D]">Received Amount (₹)</span>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-[#667085]">
                  ₹
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={amountInput}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  placeholder="Enter received amount"
                  className="w-full min-h-[48px] pl-8 pr-3 rounded-lg border border-[#E5E7EB] bg-white text-base font-semibold tabular-nums text-[#17202D] focus:outline-none focus:border-[#17202D]"
                />
              </div>
            </label>

            {/* Payment Method & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#17202D]">Payment Method</span>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
                >
                  {FINANCE_PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#17202D]">Payment Date (IST)</span>
                <input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
                />
              </label>
            </div>

            {/* Optional Ref & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#667085]">
                  Transaction Reference (Optional)
                </span>
                <input
                  type="text"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="UTR / UPI Ref / Receipt No"
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#667085]">Note (Optional)</span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Installment note"
                  className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
                />
              </label>
            </div>

            {/* Live After-Save Balance Preview */}
            {validation.valid && validation.preview && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#167647]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Preview After Server Confirmation</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-[#667085]">Updated Paid</div>
                    <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
                      {formatPaise(validation.preview.newPaidPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#667085]">Updated Due</div>
                    <div className="font-semibold text-[#17202D] tabular-nums mt-0.5">
                      {formatPaise(validation.preview.newOutstandingPaise)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#667085]">Updated Status</div>
                    <div className="font-semibold text-[#167647] mt-0.5">
                      {validation.preview.newStatus}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Validation or Server Error */}
            {((attemptedSubmit && validation.error) ||
              (amountInput.trim() !== '' && validation.error) ||
              serverError) && (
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
                      await studentsQuery.refetch();
                      setHasConflict(false);
                      setServerError(null);
                      idempotencyKeyRef.current = generateIdempotencyKey('pay');
                      toast.info('Refreshed latest student fee balance.');
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-white border border-rose-200 text-[#17202D] font-medium hover:bg-slate-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Latest Balance</span>
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </form>
    </MobileBottomSheet>
  );
}
