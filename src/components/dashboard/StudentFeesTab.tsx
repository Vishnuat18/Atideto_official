import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Download, Edit2, FileText, GraduationCap } from 'lucide-react';
import { toast } from 'sonner';
import { getStudentDueAmount, getStudentPaidAmount } from '@/lib/studentSorting';
import { BulkPaymentBar, PaginationControls } from './admin/ErpSharedUi';
import { exportRowsToCsv, printStudentFeeReceipt } from './admin/csvExport';

interface StudentFeesTabProps {
  students: any[];
  selectedStudentIds: string[];
  setSelectedStudentIds: React.Dispatch<React.SetStateAction<string[]>>;
  bulkTotalFeeChoice: string;
  setBulkTotalFeeChoice: (val: string) => void;
  bulkPaymentChoice: string;
  setBulkPaymentChoice: (val: string) => void;
  bulkPaymentAmount: string;
  setBulkPaymentAmount: (val: string) => void;
  onBulkPaymentUpdate: () => void;
  onEditStudent: (student: any) => void;
  onOpenDossier: (student: any) => void;
}

export function StudentFeesTab({
  students,
  selectedStudentIds,
  setSelectedStudentIds,
  bulkTotalFeeChoice,
  setBulkTotalFeeChoice,
  bulkPaymentChoice,
  setBulkPaymentChoice,
  bulkPaymentAmount,
  setBulkPaymentAmount,
  onBulkPaymentUpdate,
  onEditStudent,
  onOpenDossier,
}: StudentFeesTabProps) {
  const [feeFilter, setFeeFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      const pLower = String(s.paymentStatus || '').toLowerCase();
      const due = getStudentDueAmount(s);
      const isPaid =
        pLower.includes('full') || pLower.includes('waived') || (due === 0 && getStudentPaidAmount(s) > 0);
      if (feeFilter === 'paid' && !isPaid) return false;
      if (feeFilter === 'pending' && isPaid) return false;

      if (!q) return true;
      return (
        String(s.name || '').toLowerCase().includes(q) ||
        String(s.id || '').toLowerCase().includes(q) ||
        String(s.college || '').toLowerCase().includes(q) ||
        String(s.domain || s.course || '').toLowerCase().includes(q)
      );
    });
  }, [students, feeFilter, search]);

  const totals = useMemo(() => {
    let paidSum = 0;
    let dueSum = 0;
    let paidCount = 0;
    let dueCount = 0;
    for (const s of students) {
      const paid = getStudentPaidAmount(s);
      const due = getStudentDueAmount(s);
      const stLower = String(s.paymentStatus || '').toLowerCase();
      paidSum += paid;
      dueSum += due;
      if (due > 0 || stLower.includes('pending') || stLower.includes('fee not set') || stLower.includes('due')) {
        dueCount += 1;
      } else {
        paidCount += 1;
      }
    }
    return { paidSum, dueSum, paidCount, dueCount };
  }, [students]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const pageItems = filtered.slice(startIndex, startIndex + pageSize);

  const toggleSelect = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    const ids = filtered.map((s) => s.id);
    const allSelected = ids.length > 0 && ids.every((id) => selectedStudentIds.includes(id));
    if (allSelected) {
      setSelectedStudentIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      `student-fee-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Student ID', 'Name', 'College', 'Domain', 'Total Fee', 'Paid', 'Pending', 'Status'],
      filtered.map((s) => [
        s.id,
        s.name,
        s.college,
        s.domain || s.course,
        s.feeTotal || 'TBD',
        s.feePaid || '₹0',
        `₹${getStudentDueAmount(s).toLocaleString('en-IN')}`,
        s.paymentStatus || 'Pending Admin Decision',
      ])
    );
    toast.success(`Exported ${filtered.length} student fee records as CSV`);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-neutral-200/80 bg-white px-4 py-3.5 space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
            Fees Collected
          </span>
          <div className="font-heading text-2xl font-semibold tabular-nums text-emerald-700">
            ₹{totals.paidSum.toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-neutral-500">{totals.paidCount} cleared</p>
        </div>
        <div className="rounded-xl border border-neutral-200/80 bg-white px-4 py-3.5 space-y-1">
          <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
            Outstanding Dues
          </span>
          <div className="font-heading text-2xl font-semibold tabular-nums text-amber-700">
            ₹{totals.dueSum.toLocaleString('en-IN')}
          </div>
          <p className="text-xs text-neutral-500">{totals.dueCount} pending</p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white px-4 py-3.5">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              Fee Ledger Export
            </span>
            <p className="mt-1 text-xs text-neutral-600 tabular-nums">
              {filtered.length} records ready
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Download size={13} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-white p-2">
        <input
          type="text"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search name, ID, college, or domain..."
          className="h-9 flex-1 min-w-[200px] rounded-lg bg-neutral-50/80 px-3 text-xs font-medium text-neutral-950 focus:bg-white focus:outline-none"
        />

        <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5">
          {(
            [
              { id: 'all', label: `All (${students.length})` },
              { id: 'paid', label: `Paid (${totals.paidCount})` },
              { id: 'pending', label: `Due (${totals.dueCount})` },
            ] as const
          ).map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                setFeeFilter(pill.id);
                setPage(1);
              }}
              className={`h-7 rounded-md px-3 text-xs transition cursor-pointer ${
                feeFilter === pill.id
                  ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                  : 'text-neutral-500 hover:text-neutral-950'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      <BulkPaymentBar
        selectedStudentIds={selectedStudentIds}
        totalFilteredCount={filtered.length}
        bulkTotalFeeChoice={bulkTotalFeeChoice}
        setBulkTotalFeeChoice={setBulkTotalFeeChoice}
        bulkPaymentChoice={bulkPaymentChoice}
        setBulkPaymentChoice={setBulkPaymentChoice}
        bulkPaymentAmount={bulkPaymentAmount}
        setBulkPaymentAmount={setBulkPaymentAmount}
        onApply={onBulkPaymentUpdate}
        onToggleSelectAll={toggleAll}
        onClear={() => setSelectedStudentIds([])}
      />

      <div className="overflow-hidden rounded-xl border border-neutral-200/80 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-neutral-200/80 bg-neutral-50/70 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                <th className="w-8 py-2.5 pl-4 pr-2">
                  <input
                    type="checkbox"
                    checked={
                      filtered.length > 0 &&
                      filtered.every((s) => selectedStudentIds.includes(s.id))
                    }
                    onChange={toggleAll}
                    className="h-3.5 w-3.5 rounded accent-neutral-950 cursor-pointer"
                  />
                </th>
                <th className="px-3 py-2.5">Candidate</th>
                <th className="px-3 py-2.5">College &amp; Domain</th>
                <th className="px-3 py-2.5">Total Fee</th>
                <th className="px-3 py-2.5">Paid</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 text-xs">
              {pageItems.map((st) => {
                const isSelected = selectedStudentIds.includes(st.id);
                const due = getStudentDueAmount(st);
                const statusLower = String(st.paymentStatus || '').toLowerCase();
                const isPaid = statusLower.includes('full') || statusLower.includes('waived') || (due === 0 && getStudentPaidAmount(st) > 0);
                return (
                  <tr
                    key={st.id}
                    className={`transition hover:bg-neutral-50/70 ${
                      isSelected ? 'bg-neutral-50' : ''
                    }`}
                  >
                    <td className="py-3 pl-4 pr-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(st.id)}
                        className="h-3.5 w-3.5 rounded accent-neutral-950 cursor-pointer"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenDossier(st)}
                        className="text-left font-semibold text-neutral-950 hover:underline cursor-pointer"
                      >
                        {st.name}
                      </button>
                      <div className="font-mono text-[11px] text-neutral-500">{st.id}</div>
                    </td>
                    <td className="px-3 py-3 text-neutral-600">
                      <div className="max-w-[200px] truncate font-medium text-neutral-900">
                        {st.college}
                      </div>
                      <div className="max-w-[200px] truncate text-[11px] text-neutral-500">
                        {st.domain || st.course}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums text-neutral-950">
                      {st.feeTotal || 'TBD'}
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums text-emerald-700">
                      {st.feePaid || '₹0'}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          isPaid
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        {isPaid ? <CheckCircle2 size={11} /> : <Clock size={11} />}
                        <span>{st.paymentStatus || 'Pending'}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditStudent(st)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                        >
                          <Edit2 size={11} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const opened = printStudentFeeReceipt({
                              id: st.id,
                              name: st.name,
                              email: st.email,
                              college: st.college,
                              domain: st.domain,
                              course: st.course,
                              batch: st.academicBatch || st.batch,
                              feeTotal: st.feeTotal,
                              feePaid: st.feePaid,
                              feePending: `₹${due.toLocaleString('en-IN')}`,
                              feeStatus: st.paymentStatus,
                            });
                            if (!opened) {
                              toast.error('Pop-up blocked: allow pop-ups to open printable receipt');
                            }
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-neutral-950 px-2.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          <FileText size={11} />
                          <span>Receipt</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pageItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-500">
                    <GraduationCap size={20} className="mx-auto mb-1 text-neutral-400" />
                    No matching records
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PaginationControls
        total={filtered.length}
        page={safePage}
        totalPages={totalPages}
        startIndex={startIndex}
        endIndex={startIndex + pageItems.length}
        onPageChange={setPage}
      />
    </div>
  );
}
