import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { STANDARD_DOMAINS } from '@/constants/internshipDomains';
import { STUDENT_SORT_OPTIONS, type StudentSortOption } from '@/lib/studentSorting';
import { useAdminErp } from './AdminErpContext';

export function ErpPageHeader({
  title,
  point,
  meta,
  actions,
}: {
  title: string;
  point?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-neutral-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">
            {title}
          </h1>
          {meta}
        </div>
        {point && (
          <p className="mt-0.5 text-xs font-medium text-neutral-500">{point}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function ErpStatTile({
  label,
  value,
  point,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: string | number;
  point?: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'rose';
  onClick?: () => void;
}) {
  const dotClass = {
    neutral: 'bg-neutral-400',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500',
    rose: 'bg-rose-500',
  }[tone];

  const valClass = {
    neutral: 'text-neutral-950',
    emerald: 'text-emerald-700',
    amber: 'text-amber-700',
    rose: 'text-rose-700',
  }[tone];

  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          {label}
        </span>
        <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      </div>
      <div className={`mt-2 font-heading text-2xl font-semibold tabular-nums tracking-tight ${valClass}`}>
        {value}
      </div>
      {point && (
        <div className="mt-1 truncate text-[11.5px] font-normal text-neutral-500">{point}</div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full rounded-xl border border-neutral-200/80 bg-white px-4 py-3.5 text-left transition hover:border-neutral-400 cursor-pointer"
      >
        {content}
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-neutral-200/80 bg-white px-4 py-3.5">
      {content}
    </div>
  );
}

export function ViewSwitcher({
  tab,
  defaultMode = 'list',
}: {
  tab: string;
  defaultMode?: 'list' | 'grid';
}) {
  const { getViewMode, setViewMode } = useAdminErp();
  const currentMode = getViewMode(tab, defaultMode);

  return (
    <div className="inline-flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5 select-none">
      <button
        type="button"
        onClick={() => setViewMode(tab, 'list')}
        className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs transition cursor-pointer ${
          currentMode === 'list'
            ? 'bg-white text-neutral-950 font-medium shadow-2xs'
            : 'text-neutral-500 hover:text-neutral-900'
        }`}
      >
        <List size={13} />
        <span>Table</span>
      </button>
      <button
        type="button"
        onClick={() => setViewMode(tab, 'grid')}
        className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs transition cursor-pointer ${
          currentMode === 'grid'
            ? 'bg-white text-neutral-950 font-medium shadow-2xs'
            : 'text-neutral-500 hover:text-neutral-900'
        }`}
      >
        <LayoutGrid size={13} />
        <span>Cards</span>
      </button>
    </div>
  );
}

export function BatchFilterChips() {
  const { availableBatches, filterBatch, setFilterBatch } = useAdminErp();
  if (availableBatches.length <= 2) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {availableBatches.map((batch) => (
        <button
          key={batch}
          type="button"
          onClick={() => setFilterBatch(batch)}
          className={`h-7 rounded-lg px-2.5 text-[11.5px] font-medium border transition cursor-pointer ${
            filterBatch === batch
              ? 'border-neutral-950 bg-neutral-950 text-white'
              : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300 hover:text-neutral-950'
          }`}
        >
          {batch}
        </button>
      ))}
    </div>
  );
}

export function PaginationControls({
  total,
  page,
  totalPages,
  startIndex,
  endIndex,
  onPageChange,
  pageSize,
  onPageSizeChange,
}: {
  total: number;
  page: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (nextPage: number) => void;
  pageSize?: number;
  onPageSizeChange?: (nextSize: number) => void;
}) {
  if (total <= 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-white px-4 py-2.5 text-xs">
      <div className="font-medium text-neutral-500 tabular-nums">
        <span className="text-neutral-900 font-semibold">{startIndex + 1}–{endIndex}</span> of{' '}
        <span className="text-neutral-900 font-semibold">{total}</span>
      </div>

      <div className="flex items-center gap-2">
        {onPageSizeChange && pageSize && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-xs font-medium text-neutral-700 cursor-pointer focus:border-neutral-950 focus:outline-none"
            aria-label="Rows per page"
          >
            {[15, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft size={13} />
          <span>Prev</span>
        </button>

        <span className="px-1.5 text-xs font-medium text-neutral-600 tabular-nums">
          {page} / {totalPages}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
}

export interface StudentFilterToolbarOptions {
  showBatch?: boolean;
  showDomain?: boolean;
  showStatus?: boolean;
  showPayment?: boolean;
  showCollege?: boolean;
  showDegree?: boolean;
  showGradYear?: boolean;
  showCertStatus?: boolean;
  showAttendanceRate?: boolean;
  isRegistrationTab?: boolean;
  countLabel?: string;
}

export function StudentFilterToolbar(options: StudentFilterToolbarOptions) {
  const {
    filterSearch,
    setFilterSearch,
    filterBatch,
    setFilterBatch,
    filterCollege,
    setFilterCollege,
    filterDegree,
    setFilterDegree,
    filterDomain,
    setFilterDomain,
    filterGradYear,
    setFilterGradYear,
    filterStatus,
    setFilterStatus,
    filterPayment,
    setFilterPayment,
    filterCertStatus,
    setFilterCertStatus,
    filterAttendanceRate,
    setFilterAttendanceRate,
    quickTaskFilter,
    setQuickTaskFilter,
    studentSortBy,
    setStudentSortBy,
    resetAllStudentFilters,
    availableBatches,
    availableColleges,
    availableDegrees,
    availableDomains,
    availableGradYears,
    availableStatuses,
    availableRegistrationStatuses,
    availablePayments,
    availableCertStatuses,
    availableAttendanceRates,
    filteredStudents,
    filteredRegistrations,
  } = useAdminErp();

  const [expandedFilters, setExpandedFilters] = useState(false);

  const isReg = Boolean(options.isRegistrationTab);
  const showBatch = options.showBatch !== false && !isReg && availableBatches.length > 2;
  const showCollege = options.showCollege !== false;
  const showDegree = options.showDegree === true;
  const showDomain = options.showDomain !== false;
  const showGradYear = options.showGradYear !== false;
  const showStatus = options.showStatus !== false;
  const showPayment = options.showPayment === true;
  const showCertStatus = options.showCertStatus === true && !isReg;
  const showAttendanceRate = options.showAttendanceRate === true;
  const statusOptions = isReg ? availableRegistrationStatuses : availableStatuses;

  const activeChips: { label: string; clear: () => void }[] = [];
  if (filterBatch !== 'All Batches') {
    activeChips.push({ label: `Batch: ${filterBatch}`, clear: () => setFilterBatch('All Batches') });
  }
  if (filterCollege !== 'All Colleges') {
    activeChips.push({ label: filterCollege, clear: () => setFilterCollege('All Colleges') });
  }
  if (filterDegree !== 'All Degrees') {
    activeChips.push({ label: filterDegree, clear: () => setFilterDegree('All Degrees') });
  }
  if (filterDomain !== 'All Domains') {
    activeChips.push({ label: filterDomain, clear: () => setFilterDomain('All Domains') });
  }
  if (filterGradYear !== 'All Years') {
    activeChips.push({ label: `Class ${filterGradYear}`, clear: () => setFilterGradYear('All Years') });
  }
  if (filterStatus !== 'All Statuses') {
    activeChips.push({ label: filterStatus, clear: () => setFilterStatus('All Statuses') });
  }
  if (filterPayment !== 'All Payments') {
    activeChips.push({ label: filterPayment, clear: () => setFilterPayment('All Payments') });
  }
  if (filterCertStatus !== 'All Credentials') {
    activeChips.push({ label: filterCertStatus, clear: () => setFilterCertStatus('All Credentials') });
  }
  if (filterAttendanceRate !== 'All Rates') {
    activeChips.push({ label: filterAttendanceRate, clear: () => setFilterAttendanceRate('All Rates') });
  }
  if (quickTaskFilter !== 'all') {
    activeChips.push({
      label: quickTaskFilter.replace('-', ' '),
      clear: () => setQuickTaskFilter('all'),
    });
  }

  const secondaryCount = activeChips.length;
  const activeCount = isReg ? filteredRegistrations.length : filteredStudents.length;
  const hasSecondaryControls =
    showCollege ||
    showDegree ||
    showDomain ||
    showGradYear ||
    showPayment ||
    showCertStatus ||
    showAttendanceRate;

  const selectCls =
    'h-9 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800 focus:border-neutral-950 focus:outline-none cursor-pointer';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200/80 bg-white p-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
            size={14}
          />
          <input
            type="text"
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
            placeholder="Search name, ID, email, or college..."
            className="h-9 w-full rounded-lg border border-transparent bg-neutral-50/80 pl-9 pr-8 text-xs font-medium text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-300 focus:bg-white focus:outline-none transition"
          />
          {filterSearch && (
            <button
              type="button"
              onClick={() => setFilterSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {showBatch && (
          <select
            value={filterBatch}
            onChange={(e) => setFilterBatch(e.target.value)}
            className={selectCls}
          >
            {availableBatches.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        )}

        {showStatus && (
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className={selectCls}
          >
            {statusOptions.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        )}

        <select
          value={studentSortBy}
          onChange={(e) => setStudentSortBy(e.target.value as StudentSortOption)}
          className={selectCls}
          aria-label="Sort records"
        >
          {STUDENT_SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label.replace(/^Sort:\s*/, '')}
            </option>
          ))}
        </select>

        {hasSecondaryControls && (
          <button
            type="button"
            onClick={() => setExpandedFilters((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition cursor-pointer ${
              expandedFilters || secondaryCount > 0
                ? 'border-neutral-950 bg-neutral-950 text-white'
                : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>Filters</span>
            {secondaryCount > 0 && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                {secondaryCount}
              </span>
            )}
          </button>
        )}

        <span className="hidden sm:inline-block px-2 text-xs font-medium text-neutral-400 tabular-nums">
          {activeCount} {options.countLabel || (isReg ? 'pending' : 'results')}
        </span>
      </div>

      {expandedFilters && hasSecondaryControls && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-2.5">
          {showCollege && (
            <select
              value={filterCollege}
              onChange={(e) => setFilterCollege(e.target.value)}
              className={`${selectCls} max-w-[210px]`}
            >
              {availableColleges.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {showDomain && (
            <select
              value={filterDomain}
              onChange={(e) => setFilterDomain(e.target.value)}
              className={`${selectCls} max-w-[200px]`}
            >
              {availableDomains.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
          {showDegree && (
            <select
              value={filterDegree}
              onChange={(e) => setFilterDegree(e.target.value)}
              className={`${selectCls} max-w-[190px]`}
            >
              {availableDegrees.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
          {showGradYear && (
            <select
              value={filterGradYear}
              onChange={(e) => setFilterGradYear(e.target.value)}
              className={selectCls}
            >
              {availableGradYears.map((y) => (
                <option key={y} value={y}>
                  {y === 'All Years' ? 'All Years' : `Class ${y}`}
                </option>
              ))}
            </select>
          )}
          {showPayment && (
            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value)}
              className={selectCls}
            >
              {availablePayments.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          )}
          {showCertStatus && (
            <select
              value={filterCertStatus}
              onChange={(e) => setFilterCertStatus(e.target.value)}
              className={selectCls}
            >
              {availableCertStatuses.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
          {showAttendanceRate && (
            <select
              value={filterAttendanceRate}
              onChange={(e) => setFilterAttendanceRate(e.target.value)}
              className={selectCls}
            >
              {availableAttendanceRates.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={chip.clear}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-700 hover:border-neutral-400 cursor-pointer"
            >
              <span className="truncate max-w-[160px]">{chip.label}</span>
              <X size={11} className="text-neutral-400" />
            </button>
          ))}
          <button
            type="button"
            onClick={resetAllStudentFilters}
            className="h-6 px-2 text-[11px] font-medium text-neutral-500 hover:text-neutral-950 cursor-pointer"
          >
            Reset all
          </button>
        </div>
      )}
    </div>
  );
}

export function BulkScheduleBar() {
  const {
    selectedStudentIds,
    setSelectedStudentIds,
    filteredStudents,
    toggleSelectAllStudents,
    handleBulkScheduleUpdate,
    bulkStartDate,
    setBulkStartDate,
    bulkEndDate,
    setBulkEndDate,
    bulkDuration,
    setBulkDuration,
    bulkIssueDate,
    setBulkIssueDate,
    bulkDomainChoice,
    setBulkDomainChoice,
    bulkManualDomain,
    setBulkManualDomain,
  } = useAdminErp();

  if (selectedStudentIds.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-neutral-950/15 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 min-w-7 items-center justify-center rounded-md bg-neutral-950 px-2 text-xs font-semibold tabular-nums text-white">
            {selectedStudentIds.length}
          </span>
          <span className="text-xs font-semibold text-neutral-900">
            Selected for batch schedule
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleBulkScheduleUpdate}
            className="h-8 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            Apply ({selectedStudentIds.length})
          </button>
          <button
            type="button"
            onClick={() => toggleSelectAllStudents(filteredStudents)}
            className="h-8 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            {selectedStudentIds.length === filteredStudents.length ? 'Deselect all' : 'Select all'}
          </button>
          <button
            type="button"
            onClick={() => setSelectedStudentIds([])}
            className="h-8 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 border-t border-neutral-100 pt-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Start Date</label>
          <input
            type="date"
            value={bulkStartDate}
            onChange={(e) => setBulkStartDate(e.target.value)}
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">End Date</label>
          <input
            type="date"
            value={bulkEndDate}
            onChange={(e) => setBulkEndDate(e.target.value)}
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Duration</label>
          <input
            type="text"
            list="erp-bulk-duration-options"
            value={bulkDuration}
            onChange={(e) => setBulkDuration(e.target.value)}
            placeholder="e.g. 30 Days, 1 Month"
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          />
          <datalist id="erp-bulk-duration-options">
            {['7 Days', '15 Days', '30 Days', '45 Days', '60 Days', '90 Days', '1 Month', '3 Months', '6 Months'].map(
              (d) => (
                <option key={d} value={d} />
              )
            )}
          </datalist>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Issue Date</label>
          <input
            type="date"
            value={bulkIssueDate}
            onChange={(e) => setBulkIssueDate(e.target.value)}
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Domain</label>
          <select
            value={bulkDomainChoice}
            onChange={(e) => setBulkDomainChoice(e.target.value)}
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          >
            <option value="">Keep current</option>
            {STANDARD_DOMAINS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
            <option value="Other">Custom domain</option>
          </select>
          {bulkDomainChoice === 'Other' && (
            <input
              type="text"
              value={bulkManualDomain}
              onChange={(e) => setBulkManualDomain(e.target.value)}
              placeholder="Custom domain..."
              className="mt-1 h-8 w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-xs"
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function BulkPaymentBar({
  selectedStudentIds,
  totalFilteredCount,
  bulkTotalFeeChoice,
  setBulkTotalFeeChoice,
  bulkPaymentChoice,
  setBulkPaymentChoice,
  bulkPaymentAmount,
  setBulkPaymentAmount,
  onApply,
  onToggleSelectAll,
  onClear,
}: {
  selectedStudentIds: string[];
  totalFilteredCount: number;
  bulkTotalFeeChoice: string;
  setBulkTotalFeeChoice: (val: string) => void;
  bulkPaymentChoice: string;
  setBulkPaymentChoice: (val: string) => void;
  bulkPaymentAmount: string;
  setBulkPaymentAmount: (val: string) => void;
  onApply: () => void;
  onToggleSelectAll: () => void;
  onClear: () => void;
}) {
  if (selectedStudentIds.length === 0) return null;

  return (
    <div className="space-y-3 rounded-xl border border-neutral-950/15 bg-white p-4 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 min-w-7 items-center justify-center rounded-md bg-neutral-950 px-2 text-xs font-semibold tabular-nums text-white">
            {selectedStudentIds.length}
          </span>
          <span className="text-xs font-semibold text-neutral-900">
            Selected for fee settlement
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApply}
            className="h-8 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            Apply Fee ({selectedStudentIds.length})
          </button>
          <button
            type="button"
            onClick={onToggleSelectAll}
            className="h-8 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            {selectedStudentIds.length === totalFilteredCount ? 'Deselect all' : 'Select all'}
          </button>
          <button
            type="button"
            onClick={onClear}
            className="h-8 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 border-t border-neutral-100 pt-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Total Fee</label>
          <input
            type="text"
            value={bulkTotalFeeChoice}
            onChange={(e) => setBulkTotalFeeChoice(e.target.value)}
            placeholder="₹700 (blank keeps current)"
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Payment Status</label>
          <select
            value={bulkPaymentChoice}
            onChange={(e) => setBulkPaymentChoice(e.target.value)}
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          >
            <option value="Paid in Full">Paid in Full</option>
            <option value="Partial Paid">Partial Paid (50%)</option>
            <option value="Payment Due">Payment Due</option>
            <option value="Pending Admin Decision">Pending Decision</option>
            <option value="Waived">Waived</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-medium text-neutral-500">Paid Amount Override</label>
          <input
            type="text"
            value={bulkPaymentAmount}
            onChange={(e) => setBulkPaymentAmount(e.target.value)}
            placeholder="Optional (e.g. ₹700)"
            className="h-8 w-full rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-900"
          />
        </div>
      </div>
    </div>
  );
}
