import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Handshake,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Menu,
  QrCode,
  RefreshCw,
  Settings,
  UserPlus,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import atidetoLogo from '@/assets/atideto/email-logo.png';
import atidetoWordmark from '@/assets/atideto/atideto.png';
import {
  AdminErpProvider,
  type AdminTab,
  deriveFinanceSubTab,
  formatAdminTabLabel,
  useAdminErp,
} from './admin/AdminErpContext';
import AdminRightDrawer from './admin/AdminRightDrawer';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

export type { AdminTab };

const OverviewTab = lazyWithRetry(() => import('./admin/tabs/OverviewTab'));
const AdmissionsIntakeTab = lazyWithRetry(() => import('./admin/tabs/AdmissionsIntakeTab'));
const StudentsDirectoryTab = lazyWithRetry(() => import('./admin/tabs/StudentsDirectoryTab'));
const AttendanceRegisterTab = lazyWithRetry(() => import('./admin/tabs/AttendanceRegisterTab'));
const InternshipsWorkspaceTab = lazyWithRetry(() => import('./admin/tabs/InternshipsWorkspaceTab'));
const CredentialsWorkspaceTab = lazyWithRetry(() => import('./admin/tabs/CredentialsWorkspaceTab'));
const ReportsAnalyticsTab = lazyWithRetry(() => import('./admin/tabs/ReportsAnalyticsTab'));
const MailsModule = lazyWithRetry(() => import('./mails/MailsModule'));
const FinanceHub = lazyWithRetry(() => import('./FinanceHub').then((m) => ({ default: m.FinanceHub })));
const CompanyCatalogueTab = lazyWithRetry(() =>
  import('./admin/tabs/OrganizationTabs').then((m) => ({ default: m.CompanyCatalogueTab }))
);
const CollaboratorsTab = lazyWithRetry(() =>
  import('./admin/tabs/OrganizationTabs').then((m) => ({ default: m.CollaboratorsTab }))
);
const ClientsTab = lazyWithRetry(() =>
  import('./admin/tabs/OrganizationTabs').then((m) => ({ default: m.ClientsTab }))
);
const StaffTab = lazyWithRetry(() =>
  import('./admin/tabs/OrganizationTabs').then((m) => ({ default: m.StaffTab }))
);
const DatabaseTab = lazyWithRetry(() =>
  import('./admin/tabs/SystemOpsTab').then((m) => ({ default: m.DatabaseTab }))
);
const SettingsTab = lazyWithRetry(() =>
  import('./admin/tabs/SystemOpsTab').then((m) => ({ default: m.SettingsTab }))
);

interface AdminErpProps {
  user: any;
  onSwitchToStudent?: () => void;
}

interface SidebarNavItem {
  id: AdminTab;
  label: string;
  icon: LucideIcon;
  matches?: (tab: AdminTab) => boolean;
}

const SIDEBAR_GROUPS: { title: string; items: SidebarNavItem[] }[] = [
  {
    title: 'Cohort & Operations',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      {
        id: 'qr-codes',
        label: 'Admissions & QR',
        icon: QrCode,
        matches: (t) => t === 'qr-codes' || t === 'registrations',
      },
      { id: 'all-students', label: 'Student Directory', icon: GraduationCap },
      { id: 'attendance', label: 'Attendance Register', icon: CalendarCheck },
      { id: 'internships', label: 'Internships & Tracks', icon: Briefcase },
      { id: 'reports', label: 'Reports & Dossier', icon: BarChart3 },
    ],
  },
  {
    title: 'Credentials & Comms',
    items: [
      { id: 'offer-letters', label: 'Offer Letters', icon: FileText },
      {
        id: 'certificates',
        label: 'Certificates Studio',
        icon: Award,
        matches: (t) =>
          t === 'certificates' ||
          t.startsWith('cert-') ||
          t === 'document-generator',
      },
      { id: 'mails', label: 'Bulk Email (Zoho)', icon: Mail },
    ],
  },
  {
    title: 'Finance Hub',
    items: [
      {
        id: 'finance-hub',
        label: 'Finance Overview',
        icon: Wallet,
        matches: (t) => t === 'finance-hub' || t === 'finance-overview' || t === 'finance',
      },
      {
        id: 'student-payments',
        label: 'Student Fees',
        icon: CreditCard,
        matches: (t) =>
          t === 'student-payments' || t === 'finance-payments' || t === 'billing',
      },
      {
        id: 'client-payments',
        label: 'Client Revenue',
        icon: Building2,
        matches: (t) => t === 'client-payments' || t === 'finance-revenue',
      },
      {
        id: 'company-expenses',
        label: 'Expenses & Profit',
        icon: FileSpreadsheet,
        matches: (t) =>
          t === 'company-expenses' || t === 'finance-expenses' || t === 'finance-profit',
      },
    ],
  },
  {
    title: 'Organization & System',
    items: [
      {
        id: 'company-catalogue',
        label: 'Courses & Products',
        icon: BookOpen,
        matches: (t) => t === 'company-catalogue' || t === 'courses',
      },
      { id: 'collaborators', label: 'Partners & MOUs', icon: Handshake },
      {
        id: 'clients',
        label: 'CRM Clients',
        icon: ClipboardCheck,
        matches: (t) => t === 'clients' || t === 'leads',
      },
      { id: 'staff', label: 'Founders & Team', icon: Users },
      {
        id: 'database-operations',
        label: 'Database Console',
        icon: Database,
        matches: (t) =>
          t === 'database-operations' || t === 'live-server' || t === 'database',
      },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

function AdminErpShell({ rawUser }: { rawUser: any }) {
  const {
    user,
    activeTab,
    setActiveTab,
    students,
    crmClients,
    paymentsList,
    expensesList,
    revenueList,
    setRevenueList,
    expenseList,
    setExpenseList,
    selectedStudentIds,
    setSelectedStudentIds,
    bulkTotalFeeChoice,
    setBulkTotalFeeChoice,
    bulkPaymentChoice,
    setBulkPaymentChoice,
    bulkPaymentAmount,
    setBulkPaymentAmount,
    handleBulkPaymentUpdate,
    setEditStudentForm,
    setRightPanel,
    financeViewMode,
    isSavingAll,
    isSyncingDb,
    syncAllDataFromDb,
    handleSaveAllErpContents,
    handleLogout,
  } = useAdminErp();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const displayName = user?.name || user?.displayName || rawUser?.name || 'Admin';
  const displayEmail = user?.email || rawUser?.email || 'admin@atideto.in';

  const renderWorkspace = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewTab />;
      case 'qr-codes':
      case 'registrations':
        return <AdmissionsIntakeTab />;
      case 'all-students':
        return <StudentsDirectoryTab />;
      case 'attendance':
        return <AttendanceRegisterTab />;
      case 'internships':
        return <InternshipsWorkspaceTab />;
      case 'reports':
      case 'performance':
        return <ReportsAnalyticsTab />;
      case 'offer-letters':
      case 'certificates':
      case 'cert-course':
      case 'cert-internship':
      case 'cert-attendance':
      case 'cert-project':
      case 'document-generator':
        return <CredentialsWorkspaceTab />;
      case 'mails':
        return <MailsModule />;
      case 'finance-hub':
      case 'finance-overview':
      case 'finance-revenue':
      case 'finance-expenses':
      case 'finance-profit':
      case 'student-payments':
      case 'client-payments':
      case 'company-expenses':
      case 'finance-payments':
      case 'billing':
      case 'finance':
        return (
          <FinanceHub
            revenueList={revenueList}
            setRevenueList={setRevenueList}
            expenseList={expenseList}
            setExpenseList={setExpenseList}
            students={students}
            crmClients={crmClients}
            paymentsList={paymentsList}
            expensesList={expensesList}
            currentUserEmail={displayEmail}
            initialSubTab={deriveFinanceSubTab(activeTab)}
            initialRevenueView={
              activeTab === 'client-payments' || activeTab === 'finance-revenue'
                ? 'client-payments'
                : financeViewMode
            }
            selectedStudentIds={selectedStudentIds}
            setSelectedStudentIds={setSelectedStudentIds}
            bulkTotalFeeChoice={bulkTotalFeeChoice}
            setBulkTotalFeeChoice={setBulkTotalFeeChoice}
            bulkPaymentChoice={bulkPaymentChoice}
            setBulkPaymentChoice={setBulkPaymentChoice}
            bulkPaymentAmount={bulkPaymentAmount}
            setBulkPaymentAmount={setBulkPaymentAmount}
            onBulkPaymentUpdate={handleBulkPaymentUpdate}
            onEditStudent={(st) => {
              setEditStudentForm({ ...st });
              setRightPanel({
                isOpen: true,
                type: 'edit-student',
                title: `Edit Student Fees: ${st.name}`,
                data: st,
              });
            }}
            onOpenDossier={(st) =>
              setRightPanel({
                isOpen: true,
                type: 'student-report',
                title: `Student Dossier: ${st.name}`,
                data: st,
              })
            }
          />
        );
      case 'company-catalogue':
      case 'courses':
        return <CompanyCatalogueTab />;
      case 'collaborators':
        return <CollaboratorsTab />;
      case 'clients':
      case 'leads':
      case 'projects':
      case 'follow-ups':
        return <ClientsTab />;
      case 'staff':
      case 'tasks':
        return <StaffTab />;
      case 'database-operations':
      case 'live-server':
      case 'database':
        return <DatabaseTab />;
      case 'settings':
        return <SettingsTab />;
      default:
        return <OverviewTab />;
    }
  };

  const tabLoadingFallback = (
    <div className="p-16 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col items-center justify-center gap-3 text-xs font-semibold text-slate-500">
      <Loader2 size={22} className="animate-spin text-black" />
      <span>Loading {formatAdminTabLabel(activeTab)}...</span>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-neutral-950 flex flex-col font-sans">
      {/* Top Bar */}
      <header className="h-14 px-4 sm:px-6 bg-white/95 backdrop-blur-md border-b border-neutral-200/80 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden p-1.5 rounded-lg border border-neutral-200 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            aria-label="Toggle navigation drawer"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="flex items-center gap-2 cursor-pointer"
          >
            <img src={atidetoLogo} alt="Atideto" className="w-6 h-6 object-contain" />
            <img
              src={atidetoWordmark}
              alt="Atideto Technologies"
              className="h-[18px] object-contain hidden sm:block"
            />
          </button>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-neutral-400 pl-3 border-l border-neutral-200 truncate">
            <ChevronRight size={12} />
            <span className="font-medium text-neutral-900 truncate">
              {formatAdminTabLabel(activeTab)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isSyncingDb}
            onClick={() => syncAllDataFromDb(true)}
            className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200 text-xs font-medium text-neutral-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Sync cloud data across devices"
          >
            <RefreshCw size={12} className={isSyncingDb ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Sync</span>
          </button>

          <button
            type="button"
            disabled={isSavingAll}
            onClick={handleSaveAllErpContents}
            className="h-8 px-2.5 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-200 text-xs font-medium text-neutral-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 size={12} />
            <span className="hidden sm:inline">{isSavingAll ? 'Saving...' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setRightPanel({
                isOpen: true,
                type: 'add-student',
                title: 'Enroll Candidate',
              })
            }
            className="hidden sm:inline-flex h-8 px-3 rounded-lg bg-neutral-950 hover:bg-neutral-800 text-white text-xs font-medium items-center gap-1.5 cursor-pointer"
          >
            <UserPlus size={13} />
            <span>Enroll</span>
          </button>

          <div className="relative pl-1" ref={profileRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen((v) => !v)}
              className="w-8 h-8 rounded-full bg-neutral-900 text-white font-semibold text-xs flex items-center justify-center hover:ring-2 hover:ring-neutral-200 cursor-pointer transition"
              title={displayName}
            >
              {String(displayName).charAt(0).toUpperCase()}
            </button>
            {isProfileOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-neutral-200 shadow-lg p-2 space-y-1 z-50 text-xs">
                <div className="px-2.5 py-2 border-b border-neutral-100">
                  <div className="font-semibold text-neutral-950 truncate">{displayName}</div>
                  <div className="text-[11px] text-neutral-500 truncate">{displayEmail}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsProfileOpen(false);
                    setActiveTab('settings');
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-neutral-100 text-left font-medium text-neutral-700 flex items-center gap-2 cursor-pointer"
                >
                  <Settings size={13} />
                  <span>Settings &amp; 2FA</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-rose-50 text-left font-medium text-rose-700 flex items-center gap-2 cursor-pointer"
                >
                  <LogOut size={13} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside
          className={`hidden lg:flex flex-col border-r border-neutral-200/80 bg-white shrink-0 transition-all duration-200 ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
        >
          <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
            {SIDEBAR_GROUPS.map((group) => (
              <div key={group.title} className="space-y-0.5">
                {!sidebarCollapsed && (
                  <div className="px-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-neutral-400">
                    {group.title}
                  </div>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = item.matches ? item.matches(activeTab) : activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[13px] transition cursor-pointer ${
                        isActive
                          ? 'bg-neutral-950 text-white font-medium'
                          : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 font-normal'
                      } ${sidebarCollapsed ? 'justify-center' : ''}`}
                    >
                      <Icon size={15} className="shrink-0" />
                      {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="pt-1">
              <Link
                to="/finance"
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[12.5px] font-medium text-neutral-900 bg-neutral-100 hover:bg-neutral-200/80 transition ${
                  sidebarCollapsed ? 'justify-center' : 'justify-between'
                }`}
                title="Open Mobile Finance Tracker (/finance)"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Wallet size={15} className="shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">Finance Tracker</span>}
                </span>
                {!sidebarCollapsed && <ArrowUpRight size={13} className="shrink-0 text-neutral-500" />}
              </Link>
            </div>
          </div>

          <div className="p-2.5 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              className="w-full py-1.5 rounded-lg hover:bg-neutral-100 text-[11.5px] font-medium text-neutral-500 cursor-pointer"
            >
              {sidebarCollapsed ? '→' : '← Collapse'}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/40 lg:hidden flex"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-72 max-w-[85vw] h-full bg-white p-4 overflow-y-auto space-y-5 shadow-2xl"
            >
              {SIDEBAR_GROUPS.map((group) => (
                <div key={group.title} className="space-y-0.5">
                  <div className="px-2 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-neutral-400">
                    {group.title}
                  </div>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = item.matches
                      ? item.matches(activeTab)
                      : activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-[13px] cursor-pointer ${
                          isActive
                            ? 'bg-neutral-950 text-white font-medium'
                            : 'text-neutral-600 hover:bg-neutral-100 font-normal'
                        }`}
                      >
                        <Icon size={15} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <Link
                to="/finance"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full min-h-[44px] flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium bg-neutral-950 text-white"
              >
                <span className="flex items-center gap-2">
                  <Wallet size={15} />
                  <span>Open Mobile Finance Tracker</span>
                </span>
                <ArrowUpRight size={14} />
              </Link>
            </div>
          </div>
        )}

        {/* Active Workspace Pane */}
        <main className="flex-1 min-w-0 px-4 py-6 sm:px-8 pb-20 lg:pb-10 overflow-y-auto">
          <Suspense fallback={tabLoadingFallback}>{renderWorkspace()}</Suspense>
        </main>
      </div>

      {/* Mobile Bottom Dock */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 h-14 bg-white/95 backdrop-blur-md border-t border-neutral-200 px-2 flex items-center justify-around z-30">
        {[
          { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
          { id: 'all-students' as const, label: 'Students', icon: GraduationCap },
          { id: 'qr-codes' as const, label: 'Admissions', icon: QrCode },
          { id: 'certificates' as const, label: 'Credentials', icon: Award },
          { id: 'finance-hub' as const, label: 'Finance', icon: Wallet },
        ].map((nav) => {
          const Icon = nav.icon;
          const active = activeTab === nav.id;
          return (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium cursor-pointer ${
                active ? 'text-neutral-950' : 'text-neutral-400'
              }`}
            >
              <div className={`p-1 rounded-md ${active ? 'bg-neutral-950 text-white' : ''}`}>
                <Icon size={15} />
              </div>
              <span>{nav.label}</span>
            </button>
          );
        })}
      </nav>

      <AdminRightDrawer />
    </div>
  );
}

export default function AdminErpDashboard({ user: rawUser }: AdminErpProps) {
  const effectiveUser = rawUser || { name: 'Admin', email: 'admin@atideto.in', role: 'admin' };
  return (
    <AdminErpProvider user={effectiveUser}>
      <AdminErpShell rawUser={effectiveUser} />
    </AdminErpProvider>
  );
}
