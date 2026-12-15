import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart2,
  Calendar,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import type { DatePreset, ExpenseRecord, RevenueRecord } from '@/lib/financeTypes';
import { DATE_PRESETS } from '@/lib/financeTypes';
import { getPeriodBounds, getPeriodLabel } from '@/lib/financeCalculations';
import { getMigrationStatus, migrateHistoricalData, setMigrationStatus } from '@/lib/financeMigration';
import { hasAuthToken } from '@/lib/authToken';
import { toast } from 'sonner';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

const FinanceOverview = lazyWithRetry(() =>
  import('./FinanceOverview').then((m) => ({ default: m.FinanceOverview }))
);
const StudentFeesTab = lazyWithRetry(() =>
  import('./StudentFeesTab').then((m) => ({ default: m.StudentFeesTab }))
);
const RevenueTab = lazyWithRetry(() => import('./RevenueTab').then((m) => ({ default: m.RevenueTab })));
const ExpensesTab = lazyWithRetry(() => import('./ExpensesTab').then((m) => ({ default: m.ExpensesTab })));
const ProfitReportTab = lazyWithRetry(() =>
  import('./ProfitReportTab').then((m) => ({ default: m.ProfitReportTab }))
);

export type FinanceSubTab = 'overview' | 'student-fees' | 'revenue' | 'expenses' | 'profit';
export type RevenueViewMode = 'all' | 'client-payments';

interface FinanceHubProps {
  revenueList: RevenueRecord[];
  setRevenueList: React.Dispatch<React.SetStateAction<RevenueRecord[]>>;
  expenseList: ExpenseRecord[];
  setExpenseList: React.Dispatch<React.SetStateAction<ExpenseRecord[]>>;
  students: any[];
  crmClients: any[];
  paymentsList: any[];
  expensesList: any[];
  currentUserEmail: string;
  initialSubTab?: FinanceSubTab;
  initialRevenueView?: RevenueViewMode;
  selectedStudentIds?: string[];
  setSelectedStudentIds?: React.Dispatch<React.SetStateAction<string[]>>;
  bulkTotalFeeChoice?: string;
  setBulkTotalFeeChoice?: (val: string) => void;
  bulkPaymentChoice?: string;
  setBulkPaymentChoice?: (val: string) => void;
  bulkPaymentAmount?: string;
  setBulkPaymentAmount?: (val: string) => void;
  onBulkPaymentUpdate?: () => void;
  onEditStudent?: (student: any) => void;
  onOpenDossier?: (student: any) => void;
}

export function FinanceHub({
  revenueList,
  setRevenueList,
  expenseList,
  setExpenseList,
  students,
  crmClients,
  paymentsList,
  expensesList,
  currentUserEmail,
  initialSubTab = 'overview',
  initialRevenueView = 'all',
  selectedStudentIds = [],
  setSelectedStudentIds,
  bulkTotalFeeChoice = '₹700',
  setBulkTotalFeeChoice,
  bulkPaymentChoice = 'Paid in Full',
  setBulkPaymentChoice,
  bulkPaymentAmount = '100% Full Paid',
  setBulkPaymentAmount,
  onBulkPaymentUpdate,
  onEditStudent,
  onOpenDossier,
}: FinanceHubProps) {
  const [activeSubTab, setActiveSubTab] = useState<FinanceSubTab>(initialSubTab);
  const [revenueViewMode, setRevenueViewMode] = useState<RevenueViewMode>(initialRevenueView);
  const [datePreset, setDatePreset] = useState<DatePreset>('this_month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [migrationDone, setMigrationDone] = useState(false);

  // Sync sub-tab & revenue filter when parent workspace navigation updates props
  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setRevenueViewMode(initialRevenueView);
  }, [initialRevenueView]);

  const period = useMemo(() => {
    if (datePreset === 'custom') {
      return {
        start: customStart,
        end: customEnd,
        label: getPeriodLabel('custom', customStart, customEnd),
      };
    }
    const bounds = getPeriodBounds(datePreset);
    return { ...bounds, label: getPeriodLabel(datePreset) };
  }, [datePreset, customStart, customEnd]);

  useEffect(() => {
    // Only backfill legacy local data in offline demo mode when SQL auth is inactive
    if (!migrationDone && !hasAuthToken() && !getMigrationStatus() && revenueList.length === 0 && expenseList.length === 0) {
      migrateHistoricalData(paymentsList, students, crmClients, expensesList, currentUserEmail).then(
        (result) => {
          setRevenueList(result.revenue);
          setExpenseList(result.expenses);
          setMigrationStatus();
          setMigrationDone(true);
        }
      );
    } else {
      setMigrationStatus();
      setMigrationDone(true);
    }
  }, []);

  const handleDatePresetChange = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== 'custom') setShowCustomPicker(false);
  };

  const handleCustomDateChange = (start: string, end: string) => {
    setCustomStart(start);
    setCustomEnd(end);
    setDatePreset('custom');
  };

  const subTabs: { id: FinanceSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: 'Overview', icon: <TrendingUp size={15} /> },
    { id: 'student-fees', label: 'Student Fees', icon: <GraduationCap size={15} /> },
    { id: 'revenue', label: 'Revenue & Clients', icon: <Wallet size={15} /> },
    { id: 'expenses', label: 'Expenses', icon: <FileSpreadsheet size={15} /> },
    { id: 'profit', label: 'Profit Report', icon: <BarChart2 size={15} /> },
  ];

  const fallbackLoader = (
    <div className="p-12 rounded-2xl bg-white border border-[#E2E8F0] flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
      <Loader2 size={16} className="animate-spin" />
      <span>Loading financial workspace...</span>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-col gap-3 border-b border-neutral-200/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl font-semibold tracking-tight text-neutral-950 sm:text-2xl">
            Finance
          </h1>
          <p className="mt-0.5 text-xs font-medium text-neutral-500">
            Student fees, revenue, expenses &amp; net margin
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex h-9 flex-wrap items-center rounded-lg border border-neutral-200 bg-neutral-100/70 p-0.5">
            {subTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs transition cursor-pointer ${
                  activeSubTab === tab.id
                    ? 'bg-white text-neutral-950 font-medium shadow-2xs'
                    : 'text-neutral-500 hover:text-neutral-950'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
          <Link
            to="/finance"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-medium text-white hover:bg-neutral-800 transition"
          >
            <span>Mobile Tracker</span>
            <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>

      {activeSubTab !== 'student-fees' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-neutral-200/80 bg-white px-3 py-2">
          <div className="flex flex-wrap items-center gap-1">
            {DATE_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => handleDatePresetChange(preset.value)}
                className={`h-7 rounded-md px-2.5 text-xs font-medium transition cursor-pointer ${
                  datePreset === preset.value
                    ? 'bg-neutral-950 text-white'
                    : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {showCustomPicker && datePreset === 'custom' && (
            <div className="flex items-center gap-2 border-l border-neutral-200 pl-3">
              <input
                type="date"
                value={customStart}
                onChange={(e) => handleCustomDateChange(e.target.value, customEnd)}
                className="h-7 rounded-md border border-neutral-200 px-2 text-xs"
                max={customEnd || undefined}
              />
              <span className="text-xs text-neutral-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => handleCustomDateChange(customStart, e.target.value)}
                className="h-7 rounded-md border border-neutral-200 px-2 text-xs"
                min={customStart || undefined}
              />
              <button
                type="button"
                onClick={() => setShowCustomPicker(false)}
                className="p-1 text-neutral-400 hover:text-neutral-900 cursor-pointer"
              >
                <X size={13} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-neutral-500">
            <span className="tabular-nums">{period.label}</span>
            <button
              type="button"
              onClick={() => setShowCustomPicker(true)}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <Calendar size={11} />
              <span>Custom</span>
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={fallbackLoader}>
        {activeSubTab === 'overview' && (
          <FinanceOverview
            revenueList={revenueList}
            expenseList={expenseList}
            period={period}
            students={students}
            crmClients={crmClients}
          />
        )}
        {activeSubTab === 'student-fees' && (
          <StudentFeesTab
            students={students}
            selectedStudentIds={selectedStudentIds}
            setSelectedStudentIds={setSelectedStudentIds || (() => {})}
            bulkTotalFeeChoice={bulkTotalFeeChoice}
            setBulkTotalFeeChoice={setBulkTotalFeeChoice || (() => {})}
            bulkPaymentChoice={bulkPaymentChoice}
            setBulkPaymentChoice={setBulkPaymentChoice || (() => {})}
            bulkPaymentAmount={bulkPaymentAmount}
            setBulkPaymentAmount={setBulkPaymentAmount || (() => {})}
            onBulkPaymentUpdate={onBulkPaymentUpdate || (() => {})}
            onEditStudent={onEditStudent || (() => {})}
            onOpenDossier={onOpenDossier || (() => {})}
          />
        )}
        {activeSubTab === 'revenue' && (
          <RevenueTab
            revenueList={revenueList}
            setRevenueList={setRevenueList}
            period={period}
            students={students}
            crmClients={crmClients}
            currentUserEmail={currentUserEmail}
            initialViewMode={revenueViewMode}
            onViewModeChange={setRevenueViewMode}
          />
        )}
        {activeSubTab === 'expenses' && (
          <ExpensesTab
            expenseList={expenseList}
            setExpenseList={setExpenseList}
            period={period}
            currentUserEmail={currentUserEmail}
          />
        )}
        {activeSubTab === 'profit' && (
          <ProfitReportTab
            revenueList={revenueList}
            expenseList={expenseList}
            period={period}
          />
        )}
      </Suspense>
    </div>
  );
}
