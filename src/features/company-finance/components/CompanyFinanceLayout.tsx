import React from 'react';
import {
  ArrowLeft,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Plus,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import atidetoLogo from '@/assets/atideto/email-logo.png';
import { FINANCE_QUERY_KEYS, getErrorMessage, isSessionExpiredError, useFinanceMeta } from '../hooks/useFinanceQueries';
import { FinanceErrorState } from './StateFeedback';

interface CompanyFinanceLayoutProps {
  children: (ctx: {
    meta: ReturnType<typeof useFinanceMeta>['data'];
    onQuickAddExpense: () => void;
    onQuickRecordPayment: () => void;
    onRequireSignIn: () => void;
  }) => React.ReactNode;
  onQuickAddExpense: () => void;
  onQuickRecordPayment: () => void;
}

const NAV_ITEMS = [
  {
    key: 'overview',
    label: 'Overview',
    to: '/finance/overview',
    matches: (p: string) => p === '/finance' || p === '/finance/' || p.startsWith('/finance/overview'),
    icon: LayoutDashboard,
  },
  {
    key: 'internships',
    label: 'Internships',
    desktopLabel: 'Internship Payments',
    to: '/finance/internships',
    matches: (p: string) => p.startsWith('/finance/internships'),
    icon: GraduationCap,
  },
  {
    key: 'expenses',
    label: 'Expenses',
    to: '/finance/expenses',
    matches: (p: string) => p.startsWith('/finance/expenses'),
    icon: Receipt,
  },
];

export function CompanyFinanceLayout({
  children,
  onQuickAddExpense,
  onQuickRecordPayment,
}: CompanyFinanceLayoutProps) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isFetching = useIsFetching({ queryKey: FINANCE_QUERY_KEYS.all });
  const metaQuery = useFinanceMeta();

  const meta = metaQuery.data;
  const displayName = meta?.actor?.name || user?.name || 'Member';
  const displayRole = meta?.permissions?.isAdmin
    ? 'Administrator'
    : meta?.permissions?.isViewer
    ? 'Read-Only Viewer'
    : 'Company Member';

  const handleRequireSignIn = () => {
    navigate('/login', { state: { from: location }, replace: true });
  };

  const handleLogout = async () => {
    queryClient.removeQueries({ queryKey: FINANCE_QUERY_KEYS.all });
    await logout();
    navigate('/login', { replace: true });
  };

  const handleRefreshAll = () => {
    queryClient.invalidateQueries({ queryKey: FINANCE_QUERY_KEYS.all });
  };

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#17202D] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#E5E7EB] px-3.5 sm:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={atidetoLogo}
            alt="ATIDETO"
            className="w-7 h-7 rounded-md object-contain shrink-0"
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#17202D] leading-tight truncate">
              ATIDETO Finance
            </div>
            <div className="text-[11px] text-[#667085] leading-tight truncate">
              {displayName} · {displayRole}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRefreshAll}
            aria-label="Synchronize finance ledger"
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#667085] hover:text-[#17202D] hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching > 0 ? 'animate-spin' : ''}`} />
          </button>

          {meta?.permissions?.canCreateExpense && (
            <button
              type="button"
              onClick={onQuickAddExpense}
              className="hidden sm:inline-flex min-h-[36px] items-center gap-1.5 px-3 rounded-lg bg-[#17202D] text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Expense</span>
            </button>
          )}

          <Link
            to="/admin"
            className="min-h-[44px] sm:min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17202D] hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">ERP</span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            className="min-w-[44px] min-h-[44px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#667085] hover:text-[#B42318] hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-60 shrink-0 flex-col bg-white border-r border-[#E5E7EB] px-3 py-4 justify-between">
          <nav className="space-y-1" aria-label="Finance Navigation">
            <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-[#667085]">
              Workspace
            </div>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.matches(location.pathname);
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  className={`flex items-center gap-2.5 px-3 min-h-[40px] rounded-lg text-sm transition-colors ${
                    active
                      ? 'bg-[#17202D] text-white font-medium'
                      : 'text-[#667085] hover:bg-[#F7F8FA] hover:text-[#17202D]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.desktopLabel || item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-3 text-[11px] text-[#667085] space-y-1">
            <div className="font-semibold text-[#17202D]">Connected Ledger</div>
            <p className="leading-relaxed">
              Every payment & expense synchronizes automatically with ATIDETO ERP.
            </p>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <main className="flex-1 min-w-0 px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          {metaQuery.isError ? (
            <FinanceErrorState
              message={getErrorMessage(metaQuery.error)}
              isUnauthorized={isSessionExpiredError(metaQuery.error)}
              isForbidden={
                metaQuery.error instanceof Error &&
                'status' in metaQuery.error &&
                (metaQuery.error as { status?: number }).status === 403
              }
              onRetry={() => metaQuery.refetch()}
            />
          ) : (
            children({
              meta,
              onQuickAddExpense,
              onQuickRecordPayment,
              onRequireSignIn: handleRequireSignIn,
            })
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (single clean dock, >= 44px hit targets) */}
      <nav
        aria-label="Mobile Finance Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#E5E7EB] px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] grid grid-cols-3 gap-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.matches(location.pathname);
          return (
            <Link
              key={item.key}
              to={item.to}
              className={`min-h-[48px] rounded-lg flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-[#17202D]' : 'text-[#667085]'
              }`}
            >
              <span
                className={`px-3 py-1 rounded-md ${
                  active ? 'bg-[#17202D] text-white' : ''
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
