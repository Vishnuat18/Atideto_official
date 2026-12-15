import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Image as ImageIcon,
  Paperclip,
  Upload,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { MobileBottomSheet } from './MobileBottomSheet';
import {
  CANONICAL_EXPENSE_CATEGORIES,
  type CompanyExpenseDto,
  type FinanceMemberDto,
  type FinancePermissionsDto,
} from '../types/finance';
import {
  formatPaise,
  getTodayIstDate,
  paiseToInputString,
} from '../utilities/formatters';
import {
  generateIdempotencyKey,
  uploadOptionalExpenseReceipt,
} from '../services/financeService';
import {
  getErrorMessage,
  isSessionExpiredError,
  useCreateExpenseMutation,
  useUpdateExpenseMutation,
} from '../hooks/useFinanceQueries';
import { validateQuickExpenseForm } from '../validation/financeSchemas';

interface QuickAddExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  actor: {
    memberId: string | null;
    email: string;
    name: string;
  };
  permissions?: FinancePermissionsDto;
  members?: FinanceMemberDto[];
  categories?: string[];
  editExpense?: CompanyExpenseDto | null;
  onRequireSignIn?: () => void;
}

export function QuickAddExpenseSheet({
  open,
  onClose,
  actor,
  permissions,
  members = [],
  categories = [],
  editExpense = null,
  onRequireSignIn,
}: QuickAddExpenseSheetProps) {
  const isEditing = Boolean(editExpense);
  const categoryOptions = React.useMemo(
    () => (categories.length > 0 ? categories : [...CANONICAL_EXPENSE_CATEGORIES]),
    [categories]
  );

  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<string>(categoryOptions[0] || 'Food & Snacks');
  const [date, setDate] = useState(() => getTodayIstDate());
  const [spentByMemberId, setSpentByMemberId] = useState<string>(actor.memberId || '');

  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [proofType, setProofType] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [serverError, setServerError] = useState<string | null>(null);
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey('exp'));

  useEffect(() => {
    if (!open) return;
    idempotencyKeyRef.current = generateIdempotencyKey('exp');
    setServerError(null);
    setUploadError(null);
    setAttemptedSubmit(false);

    if (editExpense) {
      setAmountInput(paiseToInputString(editExpense.amountPaise));
      setCategory(editExpense.category || categoryOptions[0]);
      setDate(editExpense.expenseDate || editExpense.date || getTodayIstDate());
      setSpentByMemberId(editExpense.spentByMemberId || actor.memberId || '');
      setProofUrl(editExpense.proofUrl || '');
      setProofName(editExpense.proofName || '');
      setProofType(editExpense.proofType || '');
    } else {
      setAmountInput('');
      setCategory(
        categoryOptions.includes('Food & Snacks') ? 'Food & Snacks' : categoryOptions[0]
      );
      setDate(getTodayIstDate());
      setSpentByMemberId(actor.memberId || '');
      setProofUrl('');
      setProofName('');
      setProofType('');
    }
  }, [open, editExpense, actor.memberId, categoryOptions]);

  const validation = useMemo(
    () =>
      validateQuickExpenseForm({
        amountInput,
        category,
        date,
      }),
    [amountInput, category, date]
  );

  const createMutation = useCreateExpenseMutation();
  const updateMutation = useUpdateExpenseMutation();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadingProof(true);
    try {
      const uploaded = await uploadOptionalExpenseReceipt(file);
      setProofUrl(uploaded.proofUrl);
      setProofName(uploaded.proofName);
      setProofType(uploaded.proofType);
      toast.success(`Receipt attached: ${uploaded.proofName}`);
    } catch (err) {
      setUploadError(getErrorMessage(err, 'Could not upload receipt attachment.'));
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAttemptedSubmit(true);
    setServerError(null);
    if (!validation.valid || isSaving || uploadingProof) return;

    const fallbackSummary = category || 'Company Expense';

    try {
      if (isEditing && editExpense) {
        const resolvedDescription = editExpense.description || editExpense.title || fallbackSummary;
        const resolvedTitle = editExpense.title || fallbackSummary;
        await updateMutation.mutateAsync({
          expenseId: editExpense.expenseId,
          payload: {
            title: resolvedTitle,
            category,
            description: resolvedDescription,
            date,
            amountPaise: validation.amountPaise,
            fundingSource: editExpense.fundingSource || 'company_account',
            reimbursementStatus:
              editExpense.fundingSource === 'member_personal'
                ? editExpense.reimbursementStatus || 'pending'
                : 'not_applicable',
            vendor: editExpense.vendor || '',
            method: editExpense.method || 'UPI',
            txnRef: editExpense.txnRef || '',
            notes: editExpense.notes || '',
            proofUrl: proofUrl || null,
            proofName: proofName || null,
            proofType: proofType || null,
            expectedVersion: editExpense.version,
          },
        });
        toast.success(`Updated expense (${formatPaise(validation.amountPaise)}).`);
      } else {
        const payload: Parameters<typeof createMutation.mutateAsync>[0] = {
          title: fallbackSummary,
          category,
          description: fallbackSummary,
          date,
          amountPaise: validation.amountPaise,
          fundingSource: 'company_account',
          reimbursementStatus: 'not_applicable',
          method: 'UPI',
          proofUrl: proofUrl || undefined,
          proofName: proofName || undefined,
          proofType: proofType || undefined,
          idempotencyKey: idempotencyKeyRef.current,
        };

        if (permissions?.isAdmin && spentByMemberId && spentByMemberId !== actor.memberId) {
          payload.spentByMemberId = spentByMemberId;
          if (spentByMemberId === 'DIRECT_COMPANY') {
            payload.spentByName = 'Direct Company Expense';
            payload.spentByEmail = '';
          } else {
            const matched = members.find((m) => m.memberId === spentByMemberId);
            if (matched) {
              payload.spentByName = matched.name;
              payload.spentByEmail = matched.email;
            }
          }
        }

        const result = await createMutation.mutateAsync(payload);
        toast.success(
          result.idempotentReplay
            ? `Expense already recorded (${formatPaise(validation.amountPaise)}).`
            : `Saved company expense: ${formatPaise(validation.amountPaise)}.`
        );
        idempotencyKeyRef.current = generateIdempotencyKey('exp');
      }
      onClose();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        onRequireSignIn?.();
      }
      setServerError(getErrorMessage(err, 'Could not save expense. Your entries are preserved — retry when ready.'));
    }
  };

  const footer = (
    <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5">
      <button
        type="button"
        onClick={onClose}
        disabled={isSaving}
        className="min-h-[44px] px-4 rounded-lg border border-[#E5E7EB] bg-white text-sm font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={() => handleSubmit()}
        disabled={isSaving || uploadingProof}
        className="min-h-[44px] flex-1 sm:flex-initial sm:min-w-[180px] px-5 rounded-lg bg-[#17202D] text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
      >
        {isSaving
          ? 'Saving Expense...'
          : uploadingProof
          ? 'Uploading Receipt...'
          : isEditing
          ? 'Save Changes'
          : 'Save Expense'}
      </button>
    </div>
  );

  return (
    <MobileBottomSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit Company Expense' : 'Add Company Expense'}
      subtitle="Company-related spending only (excludes unrelated personal expenses)"
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Spent By Indicator / Admin Attribution Selector */}
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="text-[#667085] shrink-0">Spent by</span>
          {!isEditing && permissions?.isAdmin && members.length > 0 ? (
            <select
              value={spentByMemberId}
              onChange={(e) => setSpentByMemberId(e.target.value)}
              className="min-h-[36px] max-w-[230px] px-2.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D]"
            >
              {actor.memberId && (
                <option value={actor.memberId}>{actor.name} (Me)</option>
              )}
              {members
                .filter((m) => m.memberId !== actor.memberId)
                .map((m) => (
                  <option key={m.memberId} value={m.memberId}>
                    {m.name} {!m.isActive ? '(Inactive)' : ''}
                  </option>
                ))}
              <option value="DIRECT_COMPANY">Direct Company Expense</option>
            </select>
          ) : (
            <span className="font-semibold text-[#17202D] truncate">
              {isEditing
                ? editExpense?.spentByName || editExpense?.spentByEmail || 'Direct Company Expense'
                : `${actor.name || actor.email} (Current Member)`}
            </span>
          )}
        </div>

        {/* Field 1: Amount */}
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#17202D]">
            Amount (₹) <span className="text-[#B42318]">*</span>
          </span>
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
              onChange={(e) => {
                setAmountInput(e.target.value);
                setServerError(null);
              }}
              placeholder="350"
              className="w-full min-h-[48px] pl-8 pr-3 rounded-lg border border-[#E5E7EB] bg-white text-base font-semibold tabular-nums text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </div>
        </label>

        {/* Field 2 & 4: Category + Spending Date */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#17202D]">
              Category <span className="text-[#B42318]">*</span>
            </span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
            >
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#17202D]">
              Spending Date (IST) <span className="text-[#B42318]">*</span>
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-[#E5E7EB] bg-white text-sm text-[#17202D] focus:outline-none focus:border-[#17202D]"
            />
          </label>
        </div>

        {/* Upload Receipt / Evidence Image */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#17202D]">
              Evidence / Receipt Image (Optional)
            </span>
            <span className="text-[11px] text-[#667085]">PNG, JPG, WebP ≤ 5 MB</span>
          </div>

          <div className="rounded-xl border border-dashed border-[#D1D5DB] bg-[#F7F8FA]/60 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-h-[44px] inline-flex items-center gap-2 px-3.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingProof
                    ? 'Uploading Receipt...'
                    : proofUrl
                    ? 'Replace Receipt Image'
                    : 'Upload Receipt Image'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReceiptChange}
                  disabled={uploadingProof}
                  className="sr-only"
                />
              </label>

              {proofUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setProofUrl('');
                    setProofName('');
                    setProofType('');
                    setUploadError(null);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-1 px-3 rounded-lg border border-rose-200 bg-white text-xs font-medium text-[#B42318] hover:bg-rose-50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>

            {proofUrl ? (
              <div className="flex items-center gap-3 rounded-lg border border-[#E5E7EB] bg-white p-2">
                <img
                  src={proofUrl}
                  alt={proofName || 'Uploaded receipt'}
                  className="w-12 h-12 rounded-md object-cover border border-[#E5E7EB] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="inline-flex items-center gap-1 text-xs font-medium text-[#167647] truncate max-w-full">
                    <Paperclip className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{proofName || 'Receipt attached'}</span>
                  </div>
                  <div className="text-[11px] text-[#667085]">Uploaded as evidence image</div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-[11px] text-[#667085]">
                <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                <span>Optional: attach a photo of the bill or payment receipt</span>
              </div>
            )}
          </div>

          {uploadError && (
            <p className="text-xs text-[#B42318]">
              {uploadError} (You can retry upload or save without a receipt image.)
            </p>
          )}
        </div>

        {((attemptedSubmit && validation.error) || serverError) && (
          <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-[#B42318]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{serverError || validation.error}</span>
          </div>
        )}
      </form>
    </MobileBottomSheet>
  );
}
