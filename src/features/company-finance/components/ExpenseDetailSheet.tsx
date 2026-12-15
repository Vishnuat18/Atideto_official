import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  History,
  Paperclip,
  Trash2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from './MobileBottomSheet';
import { FinanceErrorState, StatusPill } from './StateFeedback';
import {
  formatIstTimestamp,
  formatPaise,
  formatShortIstDate,
  getExpenseStatusMeta,
} from '../utilities/formatters';
import {
  getErrorMessage,
  isSessionExpiredError,
  isVersionConflictError,
  useDeleteExpenseMutation,
  useExpenseHistory,
  useReviewExpenseMutation,
} from '../hooks/useFinanceQueries';
import type { CompanyExpenseDto, FinancePermissionsDto } from '../types/finance';

interface ExpenseDetailSheetProps {
  open: boolean;
  onClose: () => void;
  expenseId: string | null;
  actor: {
    memberId: string | null;
    email: string;
  };
  permissions?: FinancePermissionsDto;
  onEditExpense: (expense: CompanyExpenseDto) => void;
  onRequireSignIn?: () => void;
}

export function ExpenseDetailSheet({
  open,
  onClose,
  expenseId,
  actor,
  permissions,
  onEditExpense,
  onRequireSignIn,
}: ExpenseDetailSheetProps) {
  const detailQuery = useExpenseHistory(open ? expenseId : null);
  const reviewMutation = useReviewExpenseMutation();
  const deleteMutation = useDeleteExpenseMutation();

  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [voidMode, setVoidMode] = useState(false);
  const [voidReason, setVoidReason] = useState('');

  const expense = detailQuery.data?.expense || null;
  const history = detailQuery.data?.history || [];

  const isOwner = Boolean(
    expense &&
      ((actor.memberId &&
        (expense.spentByMemberId === actor.memberId ||
          expense.recordedByMemberId === actor.memberId)) ||
        (actor.email &&
          (expense.spentByEmail.toLowerCase() === actor.email.toLowerCase() ||
            expense.recordedByEmail.toLowerCase() === actor.email.toLowerCase())))
  );

  const canEdit = Boolean(
    expense &&
      (permissions?.isAdmin || (permissions?.canCreateExpense && isOwner && expense.status === 'pending_review'))
  );

  const canApproveOrReject = Boolean(expense && permissions?.canApproveExpenses);
  const canVoid = Boolean(
    expense &&
      (permissions?.isAdmin || (permissions?.canCreateExpense && isOwner && expense.status === 'pending_review'))
  );

  const handleApprove = async () => {
    if (!expense) return;
    try {
      await reviewMutation.mutateAsync({
        expenseId: expense.expenseId,
        payload: {
          status: 'approved',
          expectedVersion: expense.version,
        },
      });
      toast.success('Expense approved.');
    } catch (err) {
      if (isSessionExpiredError(err)) onRequireSignIn?.();
      if (isVersionConflictError(err)) detailQuery.refetch();
      toast.error(getErrorMessage(err, 'Could not approve expense.'));
    }
  };

  const handleReject = async () => {
    if (!expense) return;
    if (rejectReason.trim().length < 3) {
      toast.error('Enter a rejection reason (min 3 characters).');
      return;
    }
    try {
      await reviewMutation.mutateAsync({
        expenseId: expense.expenseId,
        payload: {
          status: 'rejected',
          rejectionReason: rejectReason.trim(),
          expectedVersion: expense.version,
        },
      });
      toast.success('Expense marked as rejected.');
      setRejectMode(false);
      setRejectReason('');
    } catch (err) {
      if (isSessionExpiredError(err)) onRequireSignIn?.();
      if (isVersionConflictError(err)) detailQuery.refetch();
      toast.error(getErrorMessage(err, 'Could not reject expense.'));
    }
  };

  const handleMarkReimbursed = async () => {
    if (!expense) return;
    try {
      await reviewMutation.mutateAsync({
        expenseId: expense.expenseId,
        payload: {
          status: expense.status,
          reimbursementStatus:
            expense.reimbursementStatus === 'reimbursed' ? 'pending' : 'reimbursed',
          expectedVersion: expense.version,
        },
      });
      toast.success('Reimbursement status updated (expense continues to count once).');
    } catch (err) {
      if (isSessionExpiredError(err)) onRequireSignIn?.();
      if (isVersionConflictError(err)) detailQuery.refetch();
      toast.error(getErrorMessage(err, 'Could not update reimbursement status.'));
    }
  };

  const handleVoid = async () => {
    if (!expense) return;
    if (voidReason.trim().length < 3) {
      toast.error('Provide an audit reason before voiding this expense.');
      return;
    }
    try {
      await deleteMutation.mutateAsync({
        expenseId: expense.expenseId,
        reason: voidReason.trim(),
        expectedVersion: expense.version,
      });
      toast.success('Expense voided and archived in audit log.');
      setVoidMode(false);
      setVoidReason('');
      onClose();
    } catch (err) {
      if (isSessionExpiredError(err)) onRequireSignIn?.();
      if (isVersionConflictError(err)) detailQuery.refetch();
      toast.error(getErrorMessage(err, 'Could not void expense.'));
    }
  };

  const footer = expense ? (
    <div className="space-y-2">
      {canApproveOrReject && !rejectMode && !voidMode && (
        <div className="grid grid-cols-2 gap-2">
          {expense.status !== 'approved' && (
            <button
              type="button"
              onClick={handleApprove}
              disabled={reviewMutation.isPending}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#167647] text-white text-xs font-medium hover:bg-emerald-800 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Approve</span>
            </button>
          )}
          {expense.status !== 'rejected' && (
            <button
              type="button"
              onClick={() => {
                setRejectMode(true);
                setRejectReason('');
              }}
              disabled={reviewMutation.isPending}
              className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[#B42318] text-xs font-medium hover:bg-rose-100 cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              <span>Reject</span>
            </button>
          )}
        </div>
      )}

      {!rejectMode && !voidMode && (
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEditExpense(expense);
              }}
              className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-1.5 px-4 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Expense</span>
            </button>
          )}
          {canVoid && (
            <button
              type="button"
              onClick={() => {
                setVoidMode(true);
                setVoidReason('');
              }}
              className="min-h-[44px] px-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white text-xs font-medium text-[#B42318] hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Void</span>
            </button>
          )}
        </div>
      )}
    </div>
  ) : undefined;

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title={expense ? `${expense.category} · ${formatPaise(expense.amountPaise)}` : 'Expense Details'}
      subtitle={expense ? `ID: ${expense.expenseId}` : undefined}
      footer={footer}
      maxWidthClass="sm:max-w-xl"
    >
      {detailQuery.isLoading ? (
        <div className="space-y-3 animate-pulse">
          <div className="h-24 rounded-xl bg-slate-100" />
          <div className="h-20 rounded-xl bg-slate-100" />
        </div>
      ) : detailQuery.isError ? (
        <FinanceErrorState
          message={getErrorMessage(detailQuery.error)}
          isUnauthorized={isSessionExpiredError(detailQuery.error)}
          onRetry={() => detailQuery.refetch()}
        />
      ) : expense ? (
        <div className="space-y-4">
          {/* Summary Box */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-4 space-y-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] text-[#667085]">
                  {formatShortIstDate(expense.expenseDate || expense.date, true)} · {expense.category}
                </div>
                <div className="text-xl font-bold text-[#17202D] tabular-nums mt-0.5">
                  {formatPaise(expense.amountPaise)}
                </div>
              </div>
              <StatusPill badge={getExpenseStatusMeta(expense.status)} />
            </div>

            {(expense.description || expense.title) &&
              (expense.description || expense.title).trim().toLowerCase() !==
                expense.category.trim().toLowerCase() && (
                <div className="pt-2 border-t border-[#E5E7EB] space-y-1">
                  <div className="text-[11px] text-[#667085]">Note</div>
                  <div className="text-sm text-[#17202D] font-medium">
                    {expense.description || expense.title}
                  </div>
                </div>
              )}

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E5E7EB]">
              <div>
                <div className="text-[#667085]">Spent By</div>
                <div className="font-medium text-[#17202D] mt-0.5 truncate">
                  {expense.spentByMemberId === 'DIRECT_COMPANY'
                    ? 'Direct Company Expense'
                    : expense.spentByName || expense.spentByEmail || 'Direct Company Expense'}
                </div>
              </div>
              <div>
                <div className="text-[#667085]">Recorded By</div>
                <div className="font-medium text-[#17202D] mt-0.5 truncate">
                  {expense.recordedByName || expense.recordedByEmail || 'System'}
                </div>
              </div>
            </div>

            {expense.fundingSource === 'member_personal' && (
              <div className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-[11px] text-[#667085]">
                  Reimbursing member does not double-count expense totals.
                </span>
                {permissions?.canApproveExpenses && (
                  <button
                    type="button"
                    onClick={handleMarkReimbursed}
                    disabled={reviewMutation.isPending}
                    className="min-h-[36px] px-2.5 rounded-md border border-[#E5E7EB] text-[11px] font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    {expense.reimbursementStatus === 'reimbursed'
                      ? 'Mark Pending'
                      : 'Mark Reimbursed'}
                  </button>
                )}
              </div>
            )}

            {expense.status === 'rejected' && expense.rejectionReason && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-[#B42318]">
                Rejection reason: {expense.rejectionReason}
              </div>
            )}

            {expense.proofUrl && (
              <div className="pt-2 border-t border-[#E5E7EB] space-y-2">
                {expense.proofType?.startsWith('image/') && (
                  <a href={expense.proofUrl} target="_blank" rel="noopener noreferrer" className="block">
                    <img
                      src={expense.proofUrl}
                      alt={expense.proofName || 'Receipt'}
                      className="max-h-40 rounded-lg border border-[#E5E7EB] object-contain bg-white"
                    />
                  </a>
                )}
                <a
                  href={expense.proofUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#17202D] hover:underline"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{expense.proofName || 'View Receipt Image'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>

          {rejectMode && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-[#B42318]">Reject Expense Entry</div>
              <input
                type="text"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting this expense"
                className="w-full min-h-[44px] px-3 rounded-lg border border-rose-200 bg-white text-sm text-[#17202D]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleReject}
                  disabled={reviewMutation.isPending}
                  className="min-h-[44px] px-4 rounded-lg bg-[#B42318] text-white text-xs font-medium cursor-pointer"
                >
                  Confirm Rejection
                </button>
                <button
                  type="button"
                  onClick={() => setRejectMode(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#667085] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {voidMode && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-[#B42318]">
                Void Expense (Preserved in Audit Trail)
              </div>
              <input
                type="text"
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding this record"
                className="w-full min-h-[44px] px-3 rounded-lg border border-rose-200 bg-white text-sm text-[#17202D]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleVoid}
                  disabled={deleteMutation.isPending}
                  className="min-h-[44px] px-4 rounded-lg bg-[#B42318] text-white text-xs font-medium cursor-pointer"
                >
                  {deleteMutation.isPending ? 'Voiding...' : 'Confirm Void'}
                </button>
                <button
                  type="button"
                  onClick={() => setVoidMode(false)}
                  className="min-h-[44px] px-4 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#667085] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Audit Modification History */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#667085] flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Modification & Audit History ({history.length})</span>
            </h3>
            {history.length === 0 ? (
              <div className="rounded-xl border border-[#E5E7EB] bg-white p-3.5 text-xs text-[#667085]">
                No audit modifications logged yet.
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#E5E7EB] bg-white p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-medium text-[#17202D]">
                      <span>{log.action.replace(/_/g, ' ')}</span>
                      <span className="text-[11px] font-normal text-[#667085]">
                        {formatIstTimestamp(log.createdAt)}
                      </span>
                    </div>
                    {log.reason && <div className="text-[#667085]">{log.reason}</div>}
                    <div className="text-[11px] text-[#667085]">
                      By {log.actorName || log.actorEmail}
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
