import React, {
  createContext,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  DbStatus,
  SqlQueryResult,
  createStudentInDb,
  deleteRegistrationInDb,
  deleteStudentFromDb,
  getDatabaseOverview,
  getDatabaseStatus,
  getClientsFromDb,
  getPaymentsFromDb,
  getRegistrationsFromDb,
  getStaffFromDb,
  getStudentsFromDb,
  normalizeClientRecord,
  saveCloudStudents,
  subscribeToCloudSync,
  syncAllCloudData,
  updateRegistrationStatusInDb,
  updateStudentInDb,
  updateStudentsBulkInDb,
} from '@/lib/api';
import {
  broadcastFinanceMutation,
  fetchExpensesApi,
  fetchServiceRevenueApi,
  generateIdempotencyKey,
  recordStudentPaymentApi,
  syncFeesToCloudApi,
  updateBatchAssignedFeeApi,
  updateStudentAssignedFeeApi,
} from '@/lib/financeApi';
import { getAuthHeaders, hasAuthToken, clearAuthToken } from '@/lib/authToken';
import {
  StudentCohortRecord,
  addStudentToRegistry,
  bulkUpdateStudentsInRegistry,
  deduplicateAndMergeStudents,
  generateUniqueDocumentIds,
  getStoredClients,
  getStoredStudents,
  normalizeCollege,
  normalizeDomain,
  parseCurrencyNumber,
  removeStudentFromRegistry,
  saveFinalizedPayment,
  saveStoredClients,
  saveStoredStudents,
  toggleStudentCertificateHold,
  updateStudentInRegistry,
} from '@/lib/certificateStore';
import {
  STUDENT_SORT_OPTIONS,
  type StudentSortOption,
  getStudentDueAmount,
  isNewlyAddedStudent,
  isStudentCertIssued,
  sortStudentsList,
} from '@/lib/studentSorting';
import { calculateDurationFromDates } from '@/constants/registrationOptions';
import { formatStudentName } from '@/lib/nameFormatter';
import {
  groupRegistrationsIntoBatches,
  groupStudentsIntoBatches,
  type BatchUpdatePayload,
} from '@/components/dashboard/BatchGroupCards';
import {
  INITIAL_COURSES_LIST,
  INITIAL_EXPENSES_LIST,
  INITIAL_INTERNSHIPS_LIST,
  INITIAL_PAYMENTS_LIST,
  INITIAL_STAFF_MEMBERS,
  INITIAL_TASKS,
  normalizeStaffRecords,
} from './erpSeedData';

export type AdminTab =
  | 'overview'
  | 'all-students'
  | 'registrations'
  | 'qr-codes'
  | 'attendance'
  | 'internships'
  | 'reports'
  | 'student-payments'
  | 'client-payments'
  | 'company-expenses'
  | 'finance-payments'
  | 'billing'
  | 'finance-hub'
  | 'finance-overview'
  | 'finance-revenue'
  | 'finance-expenses'
  | 'finance-profit'
  | 'offer-letters'
  | 'cert-course'
  | 'cert-internship'
  | 'cert-attendance'
  | 'cert-project'
  | 'certificates'
  | 'document-generator'
  | 'mails'
  | 'company-catalogue'
  | 'collaborators'
  | 'clients'
  | 'staff'
  | 'database-operations'
  | 'database'
  | 'settings'
  | 'live-server'
  | 'courses'
  | 'projects'
  | 'leads'
  | 'follow-ups'
  | 'tasks'
  | 'finance'
  | 'performance';

export interface RightPanelState {
  isOpen: boolean;
  type:
    | 'student-report'
    | 'certificate-generator'
    | 'offer-letter-generator'
    | 'attendance-generator'
    | 'course-edit'
    | 'internship-edit'
    | 'crm-item'
    | 'add-student'
    | 'edit-student'
    | 'add-staff'
    | 'edit-staff'
    | 'view-staff'
    | 'add-client'
    | 'edit-client'
    | 'add-payment'
    | null;
  title: string;
  mode?: 'certificate' | 'offer-letter' | 'attendance';
  certVariant?: 'internship' | 'course' | 'project';
  data?: any;
}

export type QuickTaskFilter =
  | 'all'
  | 'recent'
  | 'payment-due'
  | 'cert-pending'
  | 'cert-hold'
  | 'low-attendance';

export type CredCompletionField =
  | 'offerLetterStatus'
  | 'courseCompletionStatus'
  | 'internshipCompletionStatus'
  | 'attendanceCertificateStatus'
  | 'projectCompletionStatus';

export const STATUS_FIELD_META: Record<
  'offer-letters' | 'cert-course' | 'cert-internship' | 'cert-attendance' | 'cert-project',
  {
    field: CredCompletionField;
    label: string;
    options: { value: string; label: string; color: string }[];
  }
> = {
  'offer-letters': {
    field: 'offerLetterStatus',
    label: 'Offer Letter',
    options: [
      { value: 'not_started', label: 'Not Started', color: 'text-slate-600' },
      { value: 'draft', label: 'Draft', color: 'text-blue-600' },
      { value: 'sent', label: 'Sent', color: 'text-amber-600' },
      { value: 'accepted', label: 'Accepted', color: 'text-emerald-600' },
      { value: 'rejected', label: 'Rejected', color: 'text-red-600' },
    ],
  },
  'cert-course': {
    field: 'courseCompletionStatus',
    label: 'Course Completion',
    options: [
      { value: 'not_started', label: 'Not Started', color: 'text-slate-600' },
      { value: 'in_progress', label: 'In Progress', color: 'text-blue-600' },
      { value: 'completed', label: 'Completed', color: 'text-amber-600' },
      { value: 'certified', label: 'Certified', color: 'text-emerald-600' },
    ],
  },
  'cert-internship': {
    field: 'internshipCompletionStatus',
    label: 'Internship Completion',
    options: [
      { value: 'not_started', label: 'Not Started', color: 'text-slate-600' },
      { value: 'in_progress', label: 'In Progress', color: 'text-blue-600' },
      { value: 'completed', label: 'Completed', color: 'text-amber-600' },
      { value: 'certified', label: 'Certified', color: 'text-emerald-600' },
    ],
  },
  'cert-attendance': {
    field: 'attendanceCertificateStatus',
    label: 'Attendance Certificate',
    options: [
      { value: 'not_started', label: 'Not Started', color: 'text-slate-600' },
      { value: 'generated', label: 'Generated', color: 'text-blue-600' },
      { value: 'verified', label: 'Verified', color: 'text-emerald-600' },
    ],
  },
  'cert-project': {
    field: 'projectCompletionStatus',
    label: 'Project Completion',
    options: [
      { value: 'not_started', label: 'Not Started', color: 'text-slate-600' },
      { value: 'in_progress', label: 'In Progress', color: 'text-blue-600' },
      { value: 'completed', label: 'Completed', color: 'text-amber-600' },
      { value: 'certified', label: 'Certified', color: 'text-emerald-600' },
    ],
  },
};

export function isCompletionTerminalStatus(value: string): boolean {
  return (
    value === 'completed' ||
    value === 'certified' ||
    value === 'accepted' ||
    value === 'verified' ||
    value === 'sent' ||
    value === 'generated'
  );
}

export function deriveFinanceSubTab(
  tab: AdminTab
): 'overview' | 'student-fees' | 'revenue' | 'expenses' | 'profit' {
  if (tab === 'student-payments' || tab === 'finance-payments' || tab === 'billing') {
    return 'student-fees';
  }
  if (tab === 'client-payments' || tab === 'finance-revenue') return 'revenue';
  if (tab === 'company-expenses' || tab === 'finance-expenses') return 'expenses';
  if (tab === 'finance-profit') return 'profit';
  return 'overview';
}

export function deriveCredentialGeneratorConfig(tab: string): {
  type: 'certificate-generator' | 'offer-letter-generator' | 'attendance-generator';
  mode: 'certificate' | 'offer-letter' | 'attendance';
  certVariant: 'internship' | 'course' | 'project';
} {
  if (tab === 'offer-letters') {
    return { type: 'offer-letter-generator', mode: 'offer-letter', certVariant: 'internship' };
  }
  if (tab === 'cert-attendance') {
    return { type: 'attendance-generator', mode: 'attendance', certVariant: 'internship' };
  }
  const certVariant: 'internship' | 'course' | 'project' =
    tab === 'cert-course' ? 'course' : tab === 'cert-project' ? 'project' : 'internship';
  return { type: 'certificate-generator', mode: 'certificate', certVariant };
}

export function formatAdminTabLabel(tab: AdminTab): string {
  const map: Partial<Record<AdminTab, string>> = {
    overview: 'Executive Overview',
    'all-students': 'Student Directory',
    registrations: 'Admissions & QR Intake',
    'qr-codes': 'Admissions & QR Intake',
    attendance: 'Attendance & Evaluation',
    internships: 'Internships & Tracks',
    reports: 'Reports & Dossier',
    'finance-hub': 'Finance Hub',
    'finance-overview': 'Finance Hub',
    'finance-revenue': 'Finance • Revenue',
    'finance-expenses': 'Finance • Expenses',
    'finance-profit': 'Finance • Profit Report',
    'student-payments': 'Finance • Student Fees',
    'client-payments': 'Finance • Client Payments',
    'company-expenses': 'Finance • Expenses',
    'finance-payments': 'Finance • Student Fees',
    billing: 'Finance • Student Fees',
    finance: 'Finance Hub',
    'offer-letters': 'Offer Letters',
    certificates: 'Certificates Studio',
    'cert-course': 'Certificates • Course',
    'cert-internship': 'Certificates • Internship',
    'cert-attendance': 'Certificates • Attendance',
    'cert-project': 'Certificates • Project',
    'document-generator': 'Certificates Studio',
    mails: 'Bulk Email & Zoho Dispatch',
    'company-catalogue': 'Courses & Catalogue',
    courses: 'Courses & Catalogue',
    collaborators: 'Academic & Industry Partners',
    clients: 'CRM Clients',
    leads: 'CRM Clients',
    staff: 'Team & Payouts',
    'database-operations': 'Live MySQL Console',
    'live-server': 'Live MySQL Console',
    database: 'Live MySQL Console',
    settings: 'Security & Portal Settings',
  };
  return map[tab] || tab.replace(/-/g, ' ');
}

function readArrayStorage<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return fallback;
}

const ALL_KNOWN_TABS = new Set<string>([
  'overview',
  'all-students',
  'registrations',
  'qr-codes',
  'attendance',
  'internships',
  'reports',
  'student-payments',
  'client-payments',
  'company-expenses',
  'finance-payments',
  'billing',
  'finance-hub',
  'finance-overview',
  'finance-revenue',
  'finance-expenses',
  'finance-profit',
  'offer-letters',
  'cert-course',
  'cert-internship',
  'cert-attendance',
  'cert-project',
  'certificates',
  'document-generator',
  'mails',
  'company-catalogue',
  'collaborators',
  'clients',
  'staff',
  'database-operations',
  'database',
  'settings',
  'live-server',
  'courses',
  'projects',
  'leads',
  'follow-ups',
  'tasks',
  'finance',
  'performance',
]);

interface AdminErpContextValue {
  user: any;
  activeTab: AdminTab;
  setActiveTab: (tab: AdminTab) => void;
  financeViewMode: 'all' | 'client-payments';
  setFinanceViewMode: React.Dispatch<React.SetStateAction<'all' | 'client-payments'>>;
  rightPanel: RightPanelState;
  setRightPanel: React.Dispatch<React.SetStateAction<RightPanelState>>;
  panelViewMode: Record<string, 'list' | 'grid'>;
  getViewMode: (tab: string, defaultMode?: 'list' | 'grid') => 'list' | 'grid';
  setViewMode: (tab: string, mode: 'list' | 'grid') => void;
  // Core domain collections
  students: any[];
  setStudents: React.Dispatch<React.SetStateAction<any[]>>;
  registrationsList: any[];
  setRegistrationsList: React.Dispatch<React.SetStateAction<any[]>>;
  crmClients: any[];
  setCrmClients: React.Dispatch<React.SetStateAction<any[]>>;
  staffMembers: any[];
  setStaffMembers: React.Dispatch<React.SetStateAction<any[]>>;
  paymentsList: any[];
  setPaymentsList: React.Dispatch<React.SetStateAction<any[]>>;
  expensesList: any[];
  setExpensesList: React.Dispatch<React.SetStateAction<any[]>>;
  revenueList: any[];
  setRevenueList: React.Dispatch<React.SetStateAction<any[]>>;
  expenseList: any[];
  setExpenseList: React.Dispatch<React.SetStateAction<any[]>>;
  coursesList: any[];
  setCoursesList: React.Dispatch<React.SetStateAction<any[]>>;
  internshipsList: any[];
  setInternshipsList: React.Dispatch<React.SetStateAction<any[]>>;
  tasks: any[];
  setTasks: React.Dispatch<React.SetStateAction<any[]>>;
  // Student filters & pagination
  filterSearch: string;
  setFilterSearch: React.Dispatch<React.SetStateAction<string>>;
  filterBatch: string;
  setFilterBatch: React.Dispatch<React.SetStateAction<string>>;
  filterCollege: string;
  setFilterCollege: React.Dispatch<React.SetStateAction<string>>;
  filterDegree: string;
  setFilterDegree: React.Dispatch<React.SetStateAction<string>>;
  filterDomain: string;
  setFilterDomain: React.Dispatch<React.SetStateAction<string>>;
  filterGradYear: string;
  setFilterGradYear: React.Dispatch<React.SetStateAction<string>>;
  filterStatus: string;
  setFilterStatus: React.Dispatch<React.SetStateAction<string>>;
  filterPayment: string;
  setFilterPayment: React.Dispatch<React.SetStateAction<string>>;
  filterCertStatus: string;
  setFilterCertStatus: React.Dispatch<React.SetStateAction<string>>;
  filterAttendanceRate: string;
  setFilterAttendanceRate: React.Dispatch<React.SetStateAction<string>>;
  quickTaskFilter: QuickTaskFilter;
  setQuickTaskFilter: React.Dispatch<React.SetStateAction<QuickTaskFilter>>;
  studentSortBy: StudentSortOption;
  setStudentSortBy: React.Dispatch<React.SetStateAction<StudentSortOption>>;
  resetAllStudentFilters: () => void;
  availableBatches: string[];
  availableColleges: string[];
  availableDegrees: string[];
  availableDomains: string[];
  availableGradYears: string[];
  availableStatuses: string[];
  availableRegistrationStatuses: string[];
  availablePayments: string[];
  availableCertStatuses: string[];
  availableAttendanceRates: string[];
  filteredStudents: any[];
  filteredRegistrations: any[];
  studentBatchGroups: ReturnType<typeof groupStudentsIntoBatches>;
  registrationBatchGroups: ReturnType<typeof groupRegistrationsIntoBatches>;
  // Pagination
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  pageSize: number;
  setPageSize: React.Dispatch<React.SetStateAction<number>>;
  paginateList: <T>(items: T[]) => {
    items: T[];
    total: number;
    totalPages: number;
    page: number;
    startIndex: number;
    endIndex: number;
  };
  // Bulk selection & shared bulk form state
  selectedStudentIds: string[];
  setSelectedStudentIds: React.Dispatch<React.SetStateAction<string[]>>;
  toggleSelectStudent: (id: string) => void;
  toggleSelectAllStudents: (list: any[]) => void;
  bulkPaymentChoice: string;
  setBulkPaymentChoice: React.Dispatch<React.SetStateAction<string>>;
  bulkTotalFeeChoice: string;
  setBulkTotalFeeChoice: React.Dispatch<React.SetStateAction<string>>;
  bulkPaymentAmount: string;
  setBulkPaymentAmount: React.Dispatch<React.SetStateAction<string>>;
  bulkStartDate: string;
  setBulkStartDate: React.Dispatch<React.SetStateAction<string>>;
  bulkEndDate: string;
  setBulkEndDate: React.Dispatch<React.SetStateAction<string>>;
  bulkDuration: string;
  setBulkDuration: React.Dispatch<React.SetStateAction<string>>;
  bulkIssueDate: string;
  setBulkIssueDate: React.Dispatch<React.SetStateAction<string>>;
  bulkDomainChoice: string;
  setBulkDomainChoice: React.Dispatch<React.SetStateAction<string>>;
  bulkManualDomain: string;
  setBulkManualDomain: React.Dispatch<React.SetStateAction<string>>;
  bulkCertStatusChoice: string;
  setBulkCertStatusChoice: React.Dispatch<React.SetStateAction<string>>;
  // Drawer forms
  staffForm: any;
  setStaffForm: React.Dispatch<React.SetStateAction<any>>;
  getPopulatedStaffForm: (member?: any) => any;
  clientForm: any;
  setClientForm: React.Dispatch<React.SetStateAction<any>>;
  editStudentForm: any;
  setEditStudentForm: React.Dispatch<React.SetStateAction<any>>;
  paymentForm: any;
  setPaymentForm: React.Dispatch<React.SetStateAction<any>>;
  newStudentForm: any;
  setNewStudentForm: React.Dispatch<React.SetStateAction<any>>;
  stepperStep: number;
  setStepperStep: React.Dispatch<React.SetStateAction<number>>;
  // Database / Scoped Table Inspector (loaded lazily inside SystemOpsTab)
  dbStatus: DbStatus | null;
  setDbStatus: React.Dispatch<React.SetStateAction<DbStatus | null>>;
  sqlQuery: string;
  setSqlQuery: React.Dispatch<React.SetStateAction<string>>;
  sqlResult: SqlQueryResult | null;
  sqlLoading: boolean;
  handleLoadTableOverview: (table?: string) => Promise<void>;
  refreshDbStatus: () => Promise<void>;
  // Sync & actions
  isSavingAll: boolean;
  isSyncingDb: boolean;
  syncAllDataFromDb: (showToast?: boolean) => Promise<void>;
  handleSaveAllErpContents: () => Promise<void>;
  handleLogout: () => Promise<void>;
  handleDeleteStudent: (studentId: string, studentName?: string) => Promise<void>;
  handleUpdateStudentStatus: (studentId: string, newStatus: string) => Promise<void>;
  handleUpdateStudentInternship: (
    studentId: string,
    updates: {
      course?: string;
      domain?: string;
      startDate?: string;
      endDate?: string;
      duration?: string;
      internshipStatus?: string;
    },
    immediate?: boolean
  ) => void;
  handleUpdateStudentAttendance: (
    studentId: string,
    updates: { attendance?: number; attendanceStatus?: string; score?: number }
  ) => Promise<void>;
  handleBulkAttendanceUpdate: (attendancePct: number, attendanceStatus?: string) => Promise<void>;
  handleUpdateCompletionStatus: (
    studentId: string,
    field: CredCompletionField,
    value: string
  ) => Promise<void>;
  handleBulkCertificateStatusUpdate: (overrideField?: CredCompletionField) => Promise<void>;
  handleBulkPaymentUpdate: () => Promise<void>;
  handleBulkScheduleUpdate: () => Promise<void>;
  handleUpdateBatch: (payload: BatchUpdatePayload) => Promise<void>;
  handleApproveRegistration: (reg: any) => Promise<void>;
  handleRejectRegistration: (reg: any) => Promise<void>;
  handleDeleteRegistration: (reg: any) => Promise<void>;
  handleEnrollStudent: (e: React.FormEvent) => void;
  handleUpdateInternshipTrack: (id: string, updates: Record<string, any>) => void;
  copyToClipboard: (text: string, label: string) => void;
}

const AdminErpContext = createContext<AdminErpContextValue | null>(null);

export function useAdminErp(): AdminErpContextValue {
  const ctx = useContext(AdminErpContext);
  if (!ctx) throw new Error('useAdminErp must be used inside AdminErpProvider');
  return ctx;
}

export function AdminErpProvider({
  user,
  children,
}: {
  user: any;
  children: React.ReactNode;
}) {
  const navigate = useNavigate();

  const [activeTab, setActiveTabState] = useState<AdminTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const qTab = params.get('tab');
      if (qTab && ALL_KNOWN_TABS.has(qTab)) return qTab as AdminTab;
    } catch {
      /* ignore */
    }
    return 'overview';
  });

  const [financeViewMode, setFinanceViewMode] = useState<'all' | 'client-payments'>('all');
  const [rightPanel, setRightPanel] = useState<RightPanelState>({
    isOpen: false,
    type: null,
    title: '',
  });
  const [panelViewMode, setPanelViewMode] = useState<Record<string, 'list' | 'grid'>>({});

  // Collections
  const [students, setStudents] = useState<any[]>(() => {
    const s = getStoredStudents();
    return Array.isArray(s) ? s : [];
  });
  const [registrationsList, setRegistrationsList] = useState<any[]>(() =>
    readArrayStorage('atideto_registrations', [])
  );
  const [crmClients, setCrmClients] = useState<any[]>(() => {
    const c = getStoredClients();
    return Array.isArray(c) ? c : [];
  });
  const [staffMembers, setStaffMembers] = useState<any[]>(() =>
    normalizeStaffRecords(readArrayStorage('atideto_staff', INITIAL_STAFF_MEMBERS))
  );
  const [paymentsList, setPaymentsList] = useState<any[]>(() =>
    readArrayStorage('atideto_payments', INITIAL_PAYMENTS_LIST)
  );
  const [expensesList, setExpensesList] = useState<any[]>(() =>
    readArrayStorage('atideto_expenses', INITIAL_EXPENSES_LIST)
  );
  const [revenueList, setRevenueList] = useState<any[]>(() =>
    readArrayStorage('atideto_revenue', [])
  );
  const [expenseList, setExpenseList] = useState<any[]>(() =>
    readArrayStorage('atideto_expenses_new', [])
  );
  const [coursesList, setCoursesList] = useState<any[]>(() =>
    readArrayStorage('atideto_courses_catalogue', INITIAL_COURSES_LIST)
  );
  const [internshipsList, setInternshipsList] = useState<any[]>(() => {
    const parsed = readArrayStorage<any>('atideto_internships_catalogue', []);
    if (parsed.length > 0) {
      return parsed.map((item) => ({
        ...(item && typeof item === 'object' ? item : {}),
        status: item?.status || 'Active',
        startDate: item?.startDate || '2026-09-14',
        endDate: item?.endDate || '2026-10-14',
        duration: item?.duration || '30 Days',
      }));
    }
    return INITIAL_INTERNSHIPS_LIST;
  });
  const [tasks, setTasks] = useState<any[]>(INITIAL_TASKS);

  // Filters & sorting
  const [filterSearch, setFilterSearch] = useState('');
  const deferredFilterSearch = useDeferredValue(filterSearch);
  const [filterBatch, setFilterBatch] = useState('All Batches');
  const [filterCollege, setFilterCollege] = useState('All Colleges');
  const [filterDegree, setFilterDegree] = useState('All Degrees');
  const [filterDomain, setFilterDomain] = useState('All Domains');
  const [filterGradYear, setFilterGradYear] = useState('All Years');
  const [filterStatus, setFilterStatus] = useState('All Statuses');
  const [filterPayment, setFilterPayment] = useState('All Payments');
  const [filterCertStatus, setFilterCertStatus] = useState('All Credentials');
  const [filterAttendanceRate, setFilterAttendanceRate] = useState('All Rates');
  const [quickTaskFilter, setQuickTaskFilter] = useState<QuickTaskFilter>('all');
  const [studentSortBy, setStudentSortBy] = useState<StudentSortOption>('recent');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Bulk selection & controls
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [bulkPaymentChoice, setBulkPaymentChoice] = useState('Paid in Full');
  const [bulkTotalFeeChoice, setBulkTotalFeeChoice] = useState('₹700');
  const [bulkPaymentAmount, setBulkPaymentAmount] = useState('100% Full Paid');
  const [bulkStartDate, setBulkStartDate] = useState('2026-09-14');
  const [bulkEndDate, setBulkEndDate] = useState('2026-10-14');
  const [bulkDuration, setBulkDuration] = useState('30 Days');
  const [bulkIssueDate, setBulkIssueDate] = useState('2026-10-14');
  const [bulkDomainChoice, setBulkDomainChoice] = useState('');
  const [bulkManualDomain, setBulkManualDomain] = useState('');
  const [bulkCertStatusChoice, setBulkCertStatusChoice] = useState('');

  // Drawer form state
  const [stepperStep, setStepperStep] = useState(1);
  const [staffForm, setStaffForm] = useState<any>({
    id: '',
    emp_id: '',
    name: '',
    role: '',
    email: '',
    phone: '',
    department: 'Software Engineering',
    status: 'Active',
    account_holder: '',
    account_no: '',
    ifsc_code: '',
    branch: '',
    upi_link: '',
    scanner_image: '',
    instagram: '',
    facebook: '',
    linkedin: '',
    portfolio: '',
    other_socials: [],
  });
  const [clientForm, setClientForm] = useState<any>({
    id: '',
    name: '',
    type: 'Corporate Client',
    industry: '',
    contactPerson: '',
    email: '',
    phone: '',
    project: 'Website cum ERP',
    mouStatus: 'Mou not signed',
    contractValue: '₹15,000',
    amountPaid: '₹8,000',
    balanceDue: '₹7,000',
    quotationAmount: 15000,
    receivedAmount: 8000,
    activeProjects: 1,
    pipelineStatus: 'In Progress',
    tools: ['Enterprise Software'],
    area: ['Technology'],
  });
  const [editStudentForm, setEditStudentForm] = useState<any>({
    id: '',
    name: '',
    email: '',
    phone: '',
    college: '',
    degree: '',
    domain: '',
    startDate: '',
    attendance: 95,
    score: 95,
    status: 'Verified Enrolled',
    feePaid: '₹0',
    feeTotal: 'To Be Decided by Admin',
  });
  const [paymentForm, setPaymentForm] = useState({
    id: 'INV-2026-091',
    payer: '',
    type: 'Milestone Sprint Payment',
    amount: '₹5,000',
    method: 'Wire Transfer',
    status: 'Cleared',
  });
  const [newStudentForm, setNewStudentForm] = useState({
    name: '',
    registerNumber: '',
    email: '',
    phone: '',
    gender: 'Male',
    college: 'Mahendra College of Engineering',
    degree: 'B.Tech Information Technology',
    department: '',
    academicBatch: '',
    gradYear: '2027',
    domain: 'Full Stack Web Development',
    mode: 'Offline',
    startDate: '2026-09-14',
    endDate: '2026-10-14',
    duration: '30 Days',
    mentor: 'Karthik Ramanathan (AI & Web Lead)',
    feePaid: '₹0',
    feeTotal: 'To Be Decided by Admin',
    paymentStatus: 'Pending Admin Decision',
  });

  // SQL & Sync states
  const [dbStatus, setDbStatus] = useState<DbStatus | null>(null);
  const [sqlQuery, setSqlQuery] = useState(
    'SELECT student_id, name, email, phone, college, course, status FROM students LIMIT 50;'
  );
  const [sqlResult, setSqlResult] = useState<SqlQueryResult | null>(null);
  const [sqlLoading, setSqlLoading] = useState(false);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [isSyncingDb, setIsSyncingDb] = useState(false);

  // Per-student debounce timers for inline internship inputs
  const internshipDebounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingInternshipPatchRef = useRef<Record<string, Record<string, any>>>({});

  const setActiveTab = useCallback((tab: AdminTab) => {
    setActiveTabState(tab);
    setSelectedStudentIds([]);
    setCurrentPage(1);
    if (tab === 'client-payments' || tab === 'finance-revenue') {
      setFinanceViewMode('client-payments');
    } else if (tab === 'finance-hub' || tab === 'finance-overview') {
      setFinanceViewMode('all');
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState({}, '', url.toString());
    } catch {
      /* ignore */
    }
  }, []);

  const getViewMode = useCallback(
    (tab: string, defaultMode?: 'list' | 'grid'): 'list' | 'grid' => {
      if (panelViewMode[tab]) return panelViewMode[tab];
      if (defaultMode) return defaultMode;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      return isMobile ? 'grid' : 'list';
    },
    [panelViewMode]
  );

  const setViewMode = useCallback((tab: string, mode: 'list' | 'grid') => {
    setPanelViewMode((prev) => ({ ...prev, [tab]: mode }));
  }, []);

  // Reset pagination whenever filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [
    deferredFilterSearch,
    filterBatch,
    filterCollege,
    filterDegree,
    filterDomain,
    filterGradYear,
    filterStatus,
    filterPayment,
    filterCertStatus,
    filterAttendanceRate,
    quickTaskFilter,
    studentSortBy,
  ]);

  // Listen to storage sync events across tabs/components
  useEffect(() => {
    const handleStudentUpdate = () => setStudents(getStoredStudents());
    const handleClientsUpdate = () => setCrmClients(getStoredClients());
    window.addEventListener('atideto_payment_update', handleStudentUpdate);
    window.addEventListener('atideto-students-updated', handleStudentUpdate);
    window.addEventListener('atideto-clients-updated', handleClientsUpdate);
    return () => {
      window.removeEventListener('atideto_payment_update', handleStudentUpdate);
      window.removeEventListener('atideto-students-updated', handleStudentUpdate);
      window.removeEventListener('atideto-clients-updated', handleClientsUpdate);
    };
  }, []);

  // Dual-source authoritative sync: SQL + remote RTDB merged cleanly
  const syncAllDataFromDb = useCallback(async (showToast = false) => {
    try {
      if (showToast) setIsSyncingDb(true);
      let loadedSqlFinance = false;

      if (hasAuthToken()) {
        if (showToast) {
          await fetch('/api/sync/cloud-pull', {
            method: 'POST',
            headers: getAuthHeaders()
          }).catch(() => null);
        }

        const [dbStu, dbRegs, dbClients, dbStaff, dbPay, sqlExpRes, sqlRevRes] = await Promise.all([
          getStudentsFromDb().catch(() => []),
          getRegistrationsFromDb().catch(() => []),
          getClientsFromDb().catch(() => []),
          getStaffFromDb().catch(() => []),
          getPaymentsFromDb().catch(() => []),
          fetchExpensesApi().catch(() => null),
          fetchServiceRevenueApi().catch(() => null),
        ]);

        if (Array.isArray(dbStu) && dbStu.length > 0) {
          const merged = deduplicateAndMergeStudents(dbStu);
          setStudents(merged);
          saveStoredStudents(merged, true);
        }
        if (Array.isArray(dbRegs) && dbRegs.length > 0) {
          setRegistrationsList(dbRegs);
        }
        if (Array.isArray(dbClients) && dbClients.length > 0) {
          setCrmClients(dbClients);
          saveStoredClients(dbClients, true);
        }
        if (Array.isArray(dbStaff) && dbStaff.length > 0) {
          setStaffMembers(normalizeStaffRecords(dbStaff));
        }
        if (Array.isArray(dbPay)) {
          setPaymentsList(dbPay);
        }
        if (Array.isArray(sqlExpRes?.expenses)) {
          loadedSqlFinance = true;
          setExpenseList(
            sqlExpRes.expenses.map((e) => ({
              id: e.id,
              title: e.title,
              category: e.category as any,
              description: e.description,
              date: e.date,
              amount: e.amount,
              status: e.status,
              fundingSource: e.fundingSource,
              reimbursementStatus: e.reimbursementStatus,
              spentByMemberId: e.spentByMemberId,
              spentByName: e.spentByName,
              spentByEmail: e.spentByEmail,
              proofUrl: e.proofUrl || '',
              proofName: e.proofName || '',
              proofType: e.proofType || '',
              vendor: e.vendor,
              method: e.method,
              txnRef: e.txnRef,
              notes: e.notes,
              submittedBy: e.spentByEmail || e.recordedByEmail || '',
              submittedAt: Date.now(),
              approvedBy: e.approvedByEmail || undefined,
              rejectionReason: e.rejectionReason || undefined,
              version: e.version,
            }))
          );
        }
        if (Array.isArray(sqlRevRes?.entries)) {
          loadedSqlFinance = true;
          setRevenueList(
            sqlRevRes.entries
              .filter(
                (r) =>
                  r.reconciliationStatus !== 'ambiguous_zero_bulk' &&
                  r.reconciliationStatus !== 'reversal_pair' &&
                  !(r.entryType === 'refund' && r.reversesTxnId)
              )
              .map((r) => ({
                id: r.txnId,
                date: r.paymentDate,
                source: r.sourceType === 'internship_fee' ? 'internship' : 'service',
                referenceId: r.studentId || r.clientId || undefined,
                payer: r.payerName,
                amount: r.amountInr,
                method: r.method,
                status:
                  r.entryType === 'refund' || r.status === 'reversed'
                    ? 'refunded'
                    : r.status,
                txnRef: r.referenceNo || r.txnId,
                notes: r.notes,
                createdBy: r.recordedByEmail || '',
                createdAt: Date.now(),
                proofUrl: r.proofUrl || undefined,
                isLegacySeed: r.isLegacySeed,
                reconciliationStatus: r.reconciliationStatus,
                entryType: r.entryType,
                reversesTxnId: r.reversesTxnId || undefined,
                version: r.version,
              }))
          );
        }
      } else {
        const cloudData = await syncAllCloudData().catch(() => null);
        if (cloudData) {
          if (Array.isArray(cloudData.students) && cloudData.students.length > 0) {
            const merged = deduplicateAndMergeStudents(cloudData.students);
            setStudents(merged);
            saveStoredStudents(merged, true);
          }
          if (Array.isArray(cloudData.clients)) {
            const normClients = cloudData.clients.map(normalizeClientRecord);
            setCrmClients(normClients);
            saveStoredClients(normClients, true);
          }
          if (Array.isArray(cloudData.staff) && cloudData.staff.length > 0) {
            setStaffMembers(normalizeStaffRecords(cloudData.staff));
          }
          if (Array.isArray(cloudData.registrations)) {
            setRegistrationsList(cloudData.registrations);
          }
          if (!loadedSqlFinance) {
            if (Array.isArray(cloudData.payments)) setPaymentsList(cloudData.payments);
            if (Array.isArray(cloudData.expenses)) setExpenseList(cloudData.expenses);
            if (Array.isArray(cloudData.revenue)) setRevenueList(cloudData.revenue);
          }
        }
      }

      if (showToast) {
        toast.success('ERP synchronized with cloud & database ledger!');
      }
    } catch {
      if (showToast) toast.error('Failed to sync ERP data');
    } finally {
      if (showToast) setIsSyncingDb(false);
    }
  }, []);

  useEffect(() => {
    syncAllDataFromDb(false);

    const unsubscribeCloud = subscribeToCloudSync((fresh) => {
      if (hasAuthToken()) {
        // Re-merge with authoritative SQL ledgers rather than overwriting with raw RTDB arrays
        void syncAllDataFromDb(false);
        return;
      }
      if (Array.isArray(fresh.students) && fresh.students.length > 0) {
        const merged = deduplicateAndMergeStudents(fresh.students);
        setStudents(merged);
        saveStoredStudents(merged, true);
        setRightPanel((prev) => {
          if (prev.isOpen && prev.data?.id) {
            const updatedSt = fresh.students.find(
              (s: any) => s.id === prev.data.id || s.studentId === prev.data.id
            );
            if (updatedSt) return { ...prev, data: { ...prev.data, ...updatedSt } };
          }
          return prev;
        });
      }
      if (Array.isArray(fresh.clients)) {
        const normClients = fresh.clients.map(normalizeClientRecord);
        setCrmClients(normClients);
        saveStoredClients(normClients, true);
      }
      if (Array.isArray(fresh.staff)) {
        setStaffMembers(normalizeStaffRecords(fresh.staff));
      }
      if (Array.isArray(fresh.registrations)) setRegistrationsList(fresh.registrations);
      if (Array.isArray(fresh.payments)) setPaymentsList(fresh.payments);
      if (Array.isArray(fresh.expenses)) setExpenseList(fresh.expenses);
      if (Array.isArray(fresh.revenue)) setRevenueList(fresh.revenue);
    });

    let lastFocusSyncAt = 0;
    const handleFinanceSyncEvent = () => {
      syncAllDataFromDb(false);
    };
    const handleStorageSync = (ev: StorageEvent) => {
      if (ev.key === 'atideto_finance_sync_ts') {
        syncAllDataFromDb(false);
      }
    };
    const handleWindowFocus = () => {
      const now = Date.now();
      if (now - lastFocusSyncAt > 5000) {
        lastFocusSyncAt = now;
        syncAllDataFromDb(false);
      }
    };
    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && hasAuthToken()) {
        syncAllDataFromDb(false);
      }
    }, 45000);

    window.addEventListener('atideto_finance_mutated', handleFinanceSyncEvent);
    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      unsubscribeCloud();
      window.clearInterval(pollInterval);
      window.removeEventListener('atideto_finance_mutated', handleFinanceSyncEvent);
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('focus', handleWindowFocus);
      Object.values(internshipDebounceRef.current).forEach(clearTimeout);
    };
  }, [syncAllDataFromDb]);

  // Derived filter option lists
  const safeStudentsList = useMemo(
    () => (Array.isArray(students) ? students : []),
    [students]
  );

  const availableBatches = useMemo(() => {
    const set = new Set<string>();
    safeStudentsList.forEach((s) => {
      const b = String(s?.academicBatch || s?.batch || '').trim();
      if (b) set.add(b);
    });
    return ['All Batches', ...Array.from(set).sort()];
  }, [safeStudentsList]);

  const availableColleges = useMemo(() => {
    const map = new Map<string, string>();
    [...safeStudentsList, ...registrationsList].forEach((r) => {
      const normalized = normalizeCollege(r?.college || '');
      if (!normalized) return;
      const key = normalized.toLowerCase();
      if (!map.has(key)) map.set(key, normalized);
    });
    return ['All Colleges', ...Array.from(map.values()).sort((a, b) => a.localeCompare(b))];
  }, [safeStudentsList, registrationsList]);

  const availableDegrees = useMemo(() => {
    const map = new Map<string, string>();
    [...safeStudentsList, ...registrationsList].forEach((r) => {
      const val = String(r?.degree || '').trim();
      if (!val) return;
      const key = val.toLowerCase();
      if (!map.has(key)) map.set(key, val);
    });
    return ['All Degrees', ...Array.from(map.values()).sort((a, b) => a.localeCompare(b))];
  }, [safeStudentsList, registrationsList]);

  const availableDomains = useMemo(() => {
    const map = new Map<string, string>();
    [...safeStudentsList, ...registrationsList].forEach((r) => {
      const normalized = normalizeDomain(r?.domain || r?.course || r?.courseInterest || '');
      if (!normalized) return;
      const key = normalized.toLowerCase();
      if (!map.has(key)) map.set(key, normalized);
    });
    return ['All Domains', ...Array.from(map.values()).sort((a, b) => a.localeCompare(b))];
  }, [safeStudentsList, registrationsList]);

  const availableGradYears = useMemo(() => {
    const set = new Set<string>();
    [...safeStudentsList, ...registrationsList].forEach((r) => {
      const y = String(r?.gradYear || r?.grad_year || '').trim();
      if (y) set.add(y);
    });
    return ['All Years', ...Array.from(set).sort().reverse()];
  }, [safeStudentsList, registrationsList]);

  const availableStatuses = useMemo(() => {
    const canonical = ['Active', 'Verified Enrolled', 'Completed', 'On Hold'];
    const map = new Map<string, string>();
    [...canonical, ...safeStudentsList.map((s) => String(s?.status || '').trim())].forEach(
      (val) => {
        if (!val) return;
        const key = val.toLowerCase();
        if (!map.has(key)) map.set(key, val.charAt(0).toUpperCase() + val.slice(1));
      }
    );
    return ['All Statuses', ...Array.from(map.values())];
  }, [safeStudentsList]);

  const availableRegistrationStatuses = [
    'All Statuses',
    'Pending Verification',
    'Approved & Verified',
    'Rejected',
  ];

  const availablePayments = useMemo(() => {
    const canonical = [
      'Paid in Full',
      'Partial Paid',
      'Payment Due',
      'Pending Admin Decision',
      'Waived',
    ];
    const map = new Map<string, string>();
    [...canonical, ...safeStudentsList.map((s) => String(s?.paymentStatus || '').trim())].forEach(
      (val) => {
        if (!val) return;
        const key = val.toLowerCase();
        if (!map.has(key)) map.set(key, val);
      }
    );
    return ['All Payments', ...Array.from(map.values())];
  }, [safeStudentsList]);

  const availableCertStatuses = [
    'All Credentials',
    'Issued / Generated',
    'Not Generated',
    'On Hold',
  ];
  const availableAttendanceRates = [
    'All Rates',
    '100% Present',
    '>= 90% Regular',
    '< 90% Needs Attention',
  ];

  const resetAllStudentFilters = useCallback(() => {
    setFilterSearch('');
    setFilterBatch('All Batches');
    setFilterCollege('All Colleges');
    setFilterDegree('All Degrees');
    setFilterDomain('All Domains');
    setFilterGradYear('All Years');
    setFilterStatus('All Statuses');
    setFilterPayment('All Payments');
    setFilterCertStatus('All Credentials');
    setFilterAttendanceRate('All Rates');
    setStudentSortBy('recent');
    setQuickTaskFilter('all');
  }, []);

  const filteredStudents = useMemo(() => {
    const filtered = safeStudentsList.filter((s) => {
      if (!s) return false;
      const q = deferredFilterSearch.toLowerCase().trim();
      const name = String(s.name || '').toLowerCase();
      const email = String(s.email || '').toLowerCase();
      const phone = String(s.phone || '').toLowerCase();
      const id = String(s.id || s.studentId || '').toLowerCase();
      const regNo = String(s.registerNumber || '').toLowerCase();
      const certIdStr = String(s.certId || '').toLowerCase();
      const offerNoStr = String(s.offerNo || '').toLowerCase();
      const attCertStr = String(s.attendanceCertId || '').toLowerCase();
      const batchStr = String(s.academicBatch || s.batch || '').trim();
      const colStr = String(s.college || '');
      const degStr = String(s.degree || '');
      const domStr = String(s.domain || s.course || '');
      const gradStr = String(s.gradYear || '').trim();

      const matchesSearch =
        !q ||
        name.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        id.includes(q) ||
        regNo.includes(q) ||
        certIdStr.includes(q) ||
        offerNoStr.includes(q) ||
        attCertStr.includes(q) ||
        gradStr.toLowerCase().includes(q) ||
        colStr.toLowerCase().includes(q) ||
        (colStr && normalizeCollege(colStr).toLowerCase().includes(q)) ||
        (degStr && degStr.toLowerCase().includes(q)) ||
        (domStr && normalizeDomain(domStr).toLowerCase().includes(q));

      const matchesBatch = filterBatch === 'All Batches' || batchStr === filterBatch;
      const matchesCollege =
        filterCollege === 'All Colleges' ||
        normalizeCollege(colStr).toLowerCase() === normalizeCollege(filterCollege).toLowerCase();
      const matchesDegree =
        filterDegree === 'All Degrees' ||
        degStr.toLowerCase().trim() === filterDegree.toLowerCase().trim();
      const matchesDomain =
        filterDomain === 'All Domains' ||
        normalizeDomain(domStr).toLowerCase() === normalizeDomain(filterDomain).toLowerCase();
      const matchesGradYear = filterGradYear === 'All Years' || gradStr === filterGradYear;
      const matchesStatus =
        filterStatus === 'All Statuses' ||
        (s.status && String(s.status).toLowerCase() === filterStatus.toLowerCase());
      const matchesPayment =
        filterPayment === 'All Payments' ||
        (s.paymentStatus && String(s.paymentStatus).toLowerCase() === filterPayment.toLowerCase());
      const matchesCertStatus =
        filterCertStatus === 'All Credentials' ||
        (filterCertStatus === 'Issued / Generated' && isStudentCertIssued(s)) ||
        (filterCertStatus === 'Not Generated' && !isStudentCertIssued(s) && !s.certHold) ||
        (filterCertStatus === 'On Hold' && Boolean(s.certHold));
      const matchesAttendance =
        filterAttendanceRate === 'All Rates' ||
        (filterAttendanceRate === '100% Present' && (s.attendance ?? 95) >= 100) ||
        (filterAttendanceRate === '>= 90% Regular' && (s.attendance ?? 95) >= 90) ||
        (filterAttendanceRate === '< 90% Needs Attention' && (s.attendance ?? 95) < 90);
      const matchesQuickTask =
        quickTaskFilter === 'all' ||
        (quickTaskFilter === 'recent' && isNewlyAddedStudent(s)) ||
        (quickTaskFilter === 'payment-due' && getStudentDueAmount(s) > 0) ||
        (quickTaskFilter === 'cert-pending' && !isStudentCertIssued(s)) ||
        (quickTaskFilter === 'cert-hold' && Boolean(s.certHold)) ||
        (quickTaskFilter === 'low-attendance' && (s.attendance ?? 95) < 90);

      return (
        matchesSearch &&
        matchesBatch &&
        matchesCollege &&
        matchesDegree &&
        matchesDomain &&
        matchesGradYear &&
        matchesStatus &&
        matchesPayment &&
        matchesCertStatus &&
        matchesAttendance &&
        matchesQuickTask
      );
    });
    return sortStudentsList(filtered, studentSortBy);
  }, [
    safeStudentsList,
    deferredFilterSearch,
    filterBatch,
    filterCollege,
    filterDegree,
    filterDomain,
    filterGradYear,
    filterStatus,
    filterPayment,
    filterCertStatus,
    filterAttendanceRate,
    quickTaskFilter,
    studentSortBy,
  ]);

  const studentBatchGroups = useMemo(
    () => groupStudentsIntoBatches(filteredStudents as StudentCohortRecord[], studentSortBy),
    [filteredStudents, studentSortBy]
  );

  const filteredRegistrations = useMemo(() => {
    const filtered = registrationsList.filter((r) => {
      const q = deferredFilterSearch.toLowerCase().trim();
      const name = String(r.studentName || r.student_name || r.name || '').toLowerCase();
      const email = String(r.email || '').toLowerCase();
      const phone = String(r.phone || '').toLowerCase();
      const id = String(r.id || r.regId || r.reg_id || '').toLowerCase();
      const col = String(r.college || '');
      const deg = String(r.degree || '').toLowerCase();
      const dom = String(r.domain || r.courseInterest || r.course_interest || '');
      const gradStr = String(r.gradYear || r.grad_year || '').trim();
      const regStatus = String(r.stepStatus || r.status || 'Pending Verification').toLowerCase();

      const matchesSearch =
        !q ||
        name.includes(q) ||
        email.includes(q) ||
        phone.includes(q) ||
        id.includes(q) ||
        col.toLowerCase().includes(q) ||
        (col && normalizeCollege(col).toLowerCase().includes(q)) ||
        deg.includes(q) ||
        dom.toLowerCase().includes(q);

      const matchesCollege =
        filterCollege === 'All Colleges' ||
        normalizeCollege(col).toLowerCase() === normalizeCollege(filterCollege).toLowerCase();
      const matchesDegree =
        filterDegree === 'All Degrees' || deg === filterDegree.toLowerCase().trim();
      const matchesDomain =
        filterDomain === 'All Domains' ||
        normalizeDomain(dom).toLowerCase() === normalizeDomain(filterDomain).toLowerCase();
      const matchesGradYear = filterGradYear === 'All Years' || gradStr === filterGradYear;
      const matchesRegStatus =
        filterStatus === 'All Statuses' ||
        !availableRegistrationStatuses.some((o) => o.toLowerCase() === filterStatus.toLowerCase()) ||
        regStatus === filterStatus.toLowerCase();
      const matchesQuick = quickTaskFilter !== 'recent' || isNewlyAddedStudent(r);

      return (
        matchesSearch &&
        matchesCollege &&
        matchesDegree &&
        matchesDomain &&
        matchesGradYear &&
        matchesRegStatus &&
        matchesQuick
      );
    });
    return sortStudentsList(filtered, studentSortBy);
  }, [
    registrationsList,
    deferredFilterSearch,
    filterCollege,
    filterDegree,
    filterDomain,
    filterGradYear,
    filterStatus,
    quickTaskFilter,
    studentSortBy,
  ]);

  const registrationBatchGroups = useMemo(
    () => groupRegistrationsIntoBatches(filteredRegistrations),
    [filteredRegistrations]
  );

  const paginateList = useCallback(
    <T,>(items: T[]) => {
      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const safePage = Math.min(Math.max(1, currentPage), totalPages);
      const startIndex = (safePage - 1) * pageSize;
      const slice = items.slice(startIndex, startIndex + pageSize);
      return {
        items: slice,
        total,
        totalPages,
        page: safePage,
        startIndex,
        endIndex: startIndex + slice.length,
      };
    },
    [currentPage, pageSize]
  );

  // Selection helpers
  const toggleSelectStudent = useCallback((id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const toggleSelectAllStudents = useCallback(
    (list: any[]) => {
      const ids = list.map((s) => s.id);
      const allSelected = ids.length > 0 && ids.every((id) => selectedStudentIds.includes(id));
      if (allSelected) {
        setSelectedStudentIds((prev) => prev.filter((id) => !ids.includes(id)));
      } else {
        setSelectedStudentIds((prev) => Array.from(new Set([...prev, ...ids])));
      }
    },
    [selectedStudentIds]
  );

  // Staff helper
  const getPopulatedStaffForm = useCallback(
    (member?: any) => {
      let parsedSocials: Array<{ platform: string; url: string }> = [];
      if (Array.isArray(member?.other_socials)) {
        parsedSocials = member.other_socials;
      } else if (typeof member?.other_socials === 'string' && member.other_socials.trim()) {
        try {
          const parsed = JSON.parse(member.other_socials);
          if (Array.isArray(parsed)) parsedSocials = parsed;
        } catch {
          parsedSocials = [];
        }
      }

      return {
        id: member?.id ? String(member.id) : '',
        emp_id: member?.emp_id || (member ? '' : `EMP-0${staffMembers.length + 1}`),
        name: member?.name || '',
        role: member?.role || 'Team Member',
        email: member?.email || '',
        phone: member?.phone || '+91 94432 10000',
        department: member?.department || 'Software Engineering',
        status: member?.status || 'Active',
        account_holder: member?.account_holder || member?.accountHolder || '',
        account_no: member?.account_no || member?.accountNo || '',
        ifsc_code: member?.ifsc_code || member?.ifscCode || '',
        branch: member?.branch || '',
        upi_link: member?.upi_link || member?.upiLink || '',
        scanner_image: member?.scanner_image || member?.scannerImage || '',
        instagram: member?.instagram || '',
        facebook: member?.facebook || '',
        linkedin: member?.linkedin || '',
        portfolio: member?.portfolio || '',
        other_socials: parsedSocials,
      };
    },
    [staffMembers.length]
  );

  // Student CRUD & debounced inline internship editor
  const handleDeleteStudent = useCallback(
    async (studentId: string, studentName?: string) => {
      const targetName = studentName || studentId;
      if (
        window.confirm(
          `Are you sure you want to completely delete ${targetName} (${studentId}) from the ERP cohort? This action will remove them permanently from Cloud & MySQL.`
        )
      ) {
        try {
          const updated = removeStudentFromRegistry(studentId);
          setStudents(updated);
          setSelectedStudentIds((prev) => prev.filter((id) => id !== studentId));
          await deleteStudentFromDb(studentId);
          toast.success(`Successfully deleted student ${targetName}`);
        } catch {
          toast.error(`Error removing student ${targetName} from remote DB`);
        }
      }
    },
    []
  );

  const handleUpdateStudentStatus = useCallback(async (studentId: string, newStatus: string) => {
    const updated = updateStudentInRegistry(studentId, { status: newStatus as any });
    setStudents(updated);
    try {
      await updateStudentInDb(studentId, { status: newStatus });
    } catch {
      /* handled by local storage fallback */
    }
    toast.success(`Updated candidate status to ${newStatus}`);
  }, []);

  const handleUpdateStudentInternship = useCallback(
    (
      studentId: string,
      updates: {
        course?: string;
        domain?: string;
        startDate?: string;
        endDate?: string;
        duration?: string;
        internshipStatus?: string;
      },
      immediate = false
    ) => {
      const updated = updateStudentInRegistry(studentId, updates);
      setStudents(updated);

      const mergedPatch = {
        ...(pendingInternshipPatchRef.current[studentId] || {}),
        ...updates,
      };
      pendingInternshipPatchRef.current[studentId] = mergedPatch;

      if (internshipDebounceRef.current[studentId]) {
        clearTimeout(internshipDebounceRef.current[studentId]);
      }

      const flush = async () => {
        const patchToSync = pendingInternshipPatchRef.current[studentId];
        delete pendingInternshipPatchRef.current[studentId];
        delete internshipDebounceRef.current[studentId];
        if (!patchToSync) return;
        try {
          await updateStudentInDb(studentId, patchToSync);
        } catch {
          /* local cache already updated */
        }
      };

      if (immediate) {
        void flush();
        toast.success('Updated student internship details!');
      } else {
        internshipDebounceRef.current[studentId] = setTimeout(() => {
          void flush();
        }, 400);
      }
    },
    []
  );

  const handleUpdateStudentAttendance = useCallback(
    async (
      studentId: string,
      updates: { attendance?: number; attendanceStatus?: string; score?: number }
    ) => {
      const updated = updateStudentInRegistry(studentId, updates as any);
      setStudents(updated);
      try {
        await updateStudentInDb(studentId, updates);
      } catch {
        /* ignore */
      }
      toast.success('Updated attendance / evaluation telemetry');
    },
    []
  );

  const handleBulkAttendanceUpdate = useCallback(
    async (attendancePct: number, attendanceStatus?: string) => {
      if (selectedStudentIds.length === 0) {
        toast.error('Please select at least one student first');
        return;
      }
      const clamped = Math.max(0, Math.min(100, Math.round(attendancePct)));
      const updates: Record<string, any> = {
        attendance: clamped,
        ...(attendanceStatus ? { attendanceStatus } : {}),
      };
      const updated = bulkUpdateStudentsInRegistry(selectedStudentIds, updates);
      setStudents(updated);
      saveStoredStudents(updated);
      try {
        await updateStudentsBulkInDb(selectedStudentIds, updates);
      } catch (err) {
        console.warn('Bulk attendance sync notice:', err);
      }
      toast.success(`Marked ${clamped}% attendance for ${selectedStudentIds.length} students!`);
      setSelectedStudentIds([]);
    },
    [selectedStudentIds]
  );

  const handleUpdateCompletionStatus = useCallback(
    async (studentId: string, field: CredCompletionField, value: string) => {
      const dateField = `${field}Date`;
      const finalUpdates: Record<string, any> = {
        [field]: value,
        ...(isCompletionTerminalStatus(value)
          ? { [dateField]: new Date().toISOString().split('T')[0] }
          : { [dateField]: undefined }),
      };

      const updated = updateStudentInRegistry(studentId, finalUpdates as any);
      setStudents(updated);
      try {
        await updateStudentInDb(studentId, finalUpdates);
      } catch {
        /* ignore */
      }
      toast.success(`Updated ${field.replace(/([A-Z])/g, ' $1').trim()}`);
    },
    []
  );

  const handleBulkCertificateStatusUpdate = useCallback(
    async (overrideField?: CredCompletionField) => {
      if (selectedStudentIds.length === 0) return;

      const meta = STATUS_FIELD_META[activeTab as keyof typeof STATUS_FIELD_META];
      const field = overrideField || meta?.field;
      if (!field) {
        toast.error('Select a specific credential category to apply a bulk status');
        return;
      }
      const newStatus = bulkCertStatusChoice;
      if (!newStatus) {
        toast.error('Please select a status to apply');
        return;
      }

      const updates: Record<string, any> = {
        [field]: newStatus,
        ...(isCompletionTerminalStatus(newStatus)
          ? { [`${field}Date`]: new Date().toISOString().split('T')[0] }
          : {}),
      };

      const updated = bulkUpdateStudentsInRegistry(selectedStudentIds, updates);
      setStudents(updated);
      saveStoredStudents(updated);

      try {
        await updateStudentsBulkInDb(selectedStudentIds, updates);
      } catch (err) {
        console.warn('Bulk credential status DB update warning:', err);
      }

      toast.success(
        `Updated credential status to "${newStatus}" for ${selectedStudentIds.length} students!`
      );
      setSelectedStudentIds([]);
      setBulkCertStatusChoice('');
    },
    [activeTab, bulkCertStatusChoice, selectedStudentIds]
  );

  const handleBulkPaymentUpdate = useCallback(async () => {
    if (selectedStudentIds.length === 0) {
      toast.error('Please select at least one student for bulk fee update');
      return;
    }

    const textStatus = bulkPaymentChoice.trim() || 'Paid in Full';
    const stLower = textStatus.toLowerCase();
    const isFull = stLower.includes('full') || stLower.includes('100%');
    const isPartial = stLower.includes('partial') || stLower.includes('50%');
    const isWaived = stLower.includes('waived');

    const totalNum = parseCurrencyNumber(bulkTotalFeeChoice);
    const hasFeeOverride = Boolean(String(bulkTotalFeeChoice || '').trim()) || isWaived;
    const bulkBatchId = generateIdempotencyKey('bulk-pay');

    let succeeded = 0;
    const failures: string[] = [];

    for (const sId of selectedStudentIds) {
      const current = students.find((s) => s.id === sId);
      if (!current) continue;
      let latestVersion = current.feeVersion;

      try {
        // 1. Update assigned fee or waiver if specified
        if (hasFeeOverride) {
          const feeRes = await updateStudentAssignedFeeApi(sId, {
            assignedFeeInr: isWaived ? undefined : (totalNum > 0 ? totalNum : bulkTotalFeeChoice.trim()),
            feeWaived: isWaived,
            reason: `Bulk fee assignment (${textStatus})`,
            resolutionNote: isWaived ? 'Fee waived via bulk update' : undefined,
            expectedVersion: latestVersion,
          });
          latestVersion = feeRes.student.feeVersion;
        }

        // 2. Record incremental payment ONLY when actual cash delta > 0
        if (!isWaived) {
          const effectiveAssigned =
            totalNum > 0 ? totalNum : parseCurrencyNumber(current.feeTotal);
          const alreadyPaid = parseCurrencyNumber(current.feePaid);
          let targetPaid = alreadyPaid;

          if (isFull && effectiveAssigned > 0) {
            targetPaid = effectiveAssigned;
          } else if (isPartial && effectiveAssigned > 0) {
            targetPaid = Math.round(effectiveAssigned * 0.5);
          } else {
            const explicitAmt = parseCurrencyNumber(bulkPaymentAmount);
            if (explicitAmt > 0) targetPaid = alreadyPaid + explicitAmt;
          }

          const delta = Math.max(0, targetPaid - alreadyPaid);
          if (delta > 0) {
            await recordStudentPaymentApi({
              studentId: sId,
              amountInr: delta,
              method: 'Admin Bulk Payment',
              notes: `Bulk settlement (${textStatus})`,
              expectedVersion: latestVersion,
              idempotencyKey: `${bulkBatchId}-${sId}`,
            });
          }
        }
        succeeded += 1;
      } catch (err: any) {
        failures.push(`${current.name || sId}: ${err?.message || 'failed'}`);
      }
    }

    const refreshed = await getStudentsFromDb();
    if (Array.isArray(refreshed) && refreshed.length > 0) {
      const merged = deduplicateAndMergeStudents(refreshed);
      setStudents(merged);
      saveStoredStudents(merged, true);
    }
    const refreshedPayments = await getPaymentsFromDb().catch(() => null);
    if (Array.isArray(refreshedPayments)) {
      setPaymentsList(refreshedPayments);
    }

    if (failures.length > 0) {
      toast.error(`Updated ${succeeded} students; ${failures.length} failed: ${failures[0]}`);
    } else {
      toast.success(`Updated fees & payment ledger cleanly for ${succeeded} students!`);
      setSelectedStudentIds([]);
    }
    broadcastFinanceMutation('erp_bulk_payment');
  }, [
    bulkPaymentAmount,
    bulkPaymentChoice,
    bulkTotalFeeChoice,
    selectedStudentIds,
    students,
  ]);

  const handleBulkScheduleUpdate = useCallback(async () => {
    if (selectedStudentIds.length === 0) {
      toast.error('Please select at least one student for schedule update');
      return;
    }

    const finalDomain =
      bulkDomainChoice === 'Other' && bulkManualDomain.trim()
        ? bulkManualDomain.trim()
        : bulkDomainChoice && bulkDomainChoice !== 'Keep Current Domain'
        ? bulkDomainChoice
        : undefined;

    const updates: Partial<StudentCohortRecord> = {
      startDate: bulkStartDate,
      endDate: bulkEndDate,
      duration: bulkDuration,
      issueDate: bulkIssueDate,
      ...(finalDomain ? { domain: finalDomain, course: finalDomain } : {}),
    };

    const updated = bulkUpdateStudentsInRegistry(selectedStudentIds, updates);
    setStudents(updated);
    saveStoredStudents(updated);

    try {
      await updateStudentsBulkInDb(selectedStudentIds, updates);
    } catch (err) {
      console.warn('Bulk schedule DB sync notice:', err);
    }

    toast.success(
      `Updated schedule (${bulkStartDate} → ${bulkEndDate}, ${bulkDuration})${
        finalDomain ? ` & ${finalDomain}` : ''
      } for ${selectedStudentIds.length} students!`
    );
    setSelectedStudentIds([]);
  }, [
    bulkDomainChoice,
    bulkDuration,
    bulkEndDate,
    bulkIssueDate,
    bulkManualDomain,
    bulkStartDate,
    selectedStudentIds,
  ]);

  const handleUpdateBatch = useCallback(async (payload: BatchUpdatePayload) => {
    const { studentIds, updates } = payload;
    if (!studentIds.length) return;

    let formattedFee = updates.price?.trim();
    if (
      formattedFee &&
      !formattedFee.startsWith('₹') &&
      !isNaN(Number(formattedFee.replace(/[^\d.]/g, '')))
    ) {
      const num = Number(formattedFee.replace(/[^\d.]/g, ''));
      if (num > 0) formattedFee = '₹' + num.toLocaleString('en-IN');
    }

    const patch: Partial<StudentCohortRecord> = {};
    if (updates.batchLabel) patch.academicBatch = updates.batchLabel;
    if (updates.startDate) patch.startDate = updates.startDate;
    if (updates.endDate) patch.endDate = updates.endDate;
    if (updates.duration) patch.duration = updates.duration;
    if (formattedFee) patch.feeTotal = formattedFee;

    const updatedCohort = bulkUpdateStudentsInRegistry(studentIds, patch);
    setStudents(updatedCohort);
    saveStoredStudents(updatedCohort);

    try {
      if (Object.keys(patch).length > 0) {
        await updateStudentsBulkInDb(studentIds, patch);
      }
      if (formattedFee && hasAuthToken()) {
        const targetBatches = Array.from(
          new Set(
            studentIds
              .map((sId) => {
                const targetSt = students.find((s) => s.id === sId || s.studentId === sId);
                return String(targetSt?.academicBatch || targetSt?.batch || '').trim();
              })
              .filter(Boolean)
          )
        );
        const batchMatchesAll =
          targetBatches.length === 1 &&
          students.filter((s) => String(s.academicBatch || s.batch || '').trim() === targetBatches[0]).length ===
            studentIds.length;
        if (batchMatchesAll) {
          await updateBatchAssignedFeeApi(targetBatches[0], {
            assignedFeeInr: formattedFee,
            reason: 'Batch fee configuration updated via ERP',
            resolutionNote: 'Authorized batch configuration update via ERP',
          }).catch(() => null);
        } else {
          for (const sId of studentIds) {
            const targetSt = students.find((s) => s.id === sId || s.studentId === sId);
            await updateStudentAssignedFeeApi(sId, {
              assignedFeeInr: formattedFee,
              reason: 'Batch fee configuration updated via ERP',
              expectedVersion: targetSt?.feeVersion,
            }).catch(() => null);
          }
        }
        const refreshed = await getStudentsFromDb().catch(() => []);
        if (Array.isArray(refreshed) && refreshed.length > 0) {
          const merged = deduplicateAndMergeStudents(refreshed);
          setStudents(merged);
          saveStoredStudents(merged, true);
        }
      }
      broadcastFinanceMutation('erp_batch_updated');
    } catch (err) {
      console.warn('Batch update DB sync notice:', err);
    }
    toast.success(`Updated batch settings for ${studentIds.length} students!`);
  }, [students]);

  const handleApproveRegistration = useCallback(async (reg: any) => {
    const regId = reg.regId || reg.id;
    try {
      await updateRegistrationStatusInDb(regId, { stepStatus: 'Approved & Verified' });
      setRegistrationsList((prev) =>
        prev.map((r) =>
          r.regId === regId || r.id === regId ? { ...r, stepStatus: 'Approved & Verified' } : r
        )
      );
      await updateStudentInDb(regId, { status: 'Active' });
      setStudents((prev) =>
        prev.map((s) => (s.id === regId || s.studentId === regId ? { ...s, status: 'Active' } : s))
      );
      toast.success(`Candidate ${reg.studentName || reg.name} approved & marked active in ERP!`);
    } catch (err: any) {
      toast.error(`Approval failed: ${err.message}`);
    }
  }, []);

  const handleRejectRegistration = useCallback(async (reg: any) => {
    const regId = reg.regId || reg.id;
    try {
      await updateRegistrationStatusInDb(regId, { stepStatus: 'Rejected' });
      setRegistrationsList((prev) =>
        prev.map((r) =>
          r.regId === regId || r.id === regId ? { ...r, stepStatus: 'Rejected' } : r
        )
      );
      toast.info(`Application for ${reg.studentName || reg.name} marked as rejected`);
    } catch (err: any) {
      toast.error(`Failed: ${err.message}`);
    }
  }, []);

  const handleDeleteRegistration = useCallback(async (reg: any) => {
    const regId = reg.regId || reg.id;
    const name = reg.studentName || reg.name || regId;
    if (window.confirm(`Delete candidate registration for ${name}?`)) {
      try {
        await deleteRegistrationInDb(regId);
        setRegistrationsList((prev) => prev.filter((r) => r.regId !== regId && r.id !== regId));
        toast.success(`Removed registration for ${name}`);
      } catch (err: any) {
        toast.error(`Failed to delete: ${err.message}`);
      }
    }
  }, []);

  const handleEnrollStudent = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const formattedName = formatStudentName(newStudentForm.name);
      if (!formattedName) {
        toast.error('Please enter the student full name');
        return;
      }

      const existingStudents = getStoredStudents();
      const providedRegister = String(newStudentForm.registerNumber || '').trim();
      const newEmail = String(newStudentForm.email || '').trim().toLowerCase();

      if (providedRegister) {
        const duplicateRegister = existingStudents.some((s) =>
          [s.id, s.studentId, s.registerNumber]
            .filter(Boolean)
            .some((val) => String(val).trim().toLowerCase() === providedRegister.toLowerCase())
        );
        if (duplicateRegister) {
          toast.error(
            `Register number ${providedRegister} already exists. Please use a unique register number.`
          );
          return;
        }
      }

      if (newEmail) {
        const duplicateEmail = existingStudents.some(
          (s) => (s.email || '').trim().toLowerCase() === newEmail
        );
        if (duplicateEmail) {
          toast.error(`A student with email ${newEmail} already exists.`);
          return;
        }
      }

      let newId = providedRegister;
      if (!newId) {
        let maxRegisterSuffix = 0;
        for (const s of existingStudents) {
          for (const value of [s.id, s.studentId, s.registerNumber]) {
            const match = String(value || '').match(/^621523205(\d{1,3})$/);
            if (match) maxRegisterSuffix = Math.max(maxRegisterSuffix, parseInt(match[1], 10));
          }
        }
        newId = `621523205${String(Math.max(maxRegisterSuffix + 1, 121)).padStart(3, '0')}`;
      }

      const documentIds = generateUniqueDocumentIds(existingStudents);
      const createdAt = new Date().toISOString();
      const cleanDomain = String(newStudentForm.domain || '').trim();
      const cleanStartDate = String(newStudentForm.startDate || '').trim();
      const cleanEndDate = String(newStudentForm.endDate || '').trim();
      const cleanDuration =
        String(newStudentForm.duration || '').trim() ||
        (cleanStartDate && cleanEndDate
          ? calculateDurationFromDates(cleanStartDate, cleanEndDate)
          : '');
      const rawFeeTotal = String(newStudentForm.feeTotal || '').trim();
      const rawFeePaid = String(newStudentForm.feePaid || '').trim();
      const parsedTotal = parseCurrencyNumber(rawFeeTotal);
      const parsedPaid = parseCurrencyNumber(rawFeePaid);
      const derivedPaymentStatus =
        parsedTotal > 0
          ? parsedPaid >= parsedTotal
            ? 'Fully Paid'
            : parsedPaid > 0
            ? 'Partially Paid'
            : 'Payment Due'
          : newStudentForm.paymentStatus || 'Pending Admin Decision';

      const newRecord = {
        id: newId,
        studentId: newId,
        registerNumber: providedRegister || newId,
        name: formattedName,
        email: newEmail,
        phone: String(newStudentForm.phone || '').trim(),
        gender: String((newStudentForm as any).gender || '').trim(),
        college: String(newStudentForm.college || '').trim(),
        degree: String(newStudentForm.degree || '').trim(),
        department: String((newStudentForm as any).department || '').trim(),
        academicBatch: String((newStudentForm as any).academicBatch || '').trim(),
        gradYear: String(newStudentForm.gradYear || '').trim(),
        mode: String((newStudentForm as any).mode || '').trim(),
        course: cleanDomain,
        domain: cleanDomain,
        startDate: cleanStartDate,
        endDate: cleanEndDate,
        duration: cleanDuration,
        certId: documentIds.certId,
        offerNo: documentIds.offerNo,
        attendanceCertId: documentIds.attendanceCertId,
        batch: String((newStudentForm as any).academicBatch || '').trim() || '2026-MEC',
        status: 'Verified Enrolled',
        internshipStatus: 'Active Industrial Track',
        internshipDuration: cleanDuration,
        mentor: newStudentForm.mentor,
        attendance: 100,
        score: 95,
        enrolled: createdAt.slice(0, 10),
        createdAt,
        feePaid: rawFeePaid || '₹0',
        feeTotal: rawFeeTotal || 'To Be Decided by Admin',
        paymentStatus: derivedPaymentStatus,
        tools: cleanDomain.toLowerCase().includes('data')
          ? ['Python', 'SQL', 'Power BI', 'Pandas']
          : ['React', 'Node.js', 'Express', 'MongoDB'],
        area: cleanDomain.toLowerCase().includes('data')
          ? ['Data Analytics', 'BI Dashboards']
          : ['Full Stack', 'Web Development'],
      };

      const updatedRegistry = addStudentToRegistry(newRecord as any);
      setStudents(updatedRegistry);
      toast.success(`Candidate ${newRecord.name} successfully registered into ERP Cohort!`);
      createStudentInDb(newRecord).catch(() => {});

      setRightPanel({
        isOpen: true,
        type: 'student-report',
        title: `Student Dossier: ${newRecord.name}`,
        data: newRecord,
      });
      setNewStudentForm({
        name: '',
        registerNumber: '',
        email: '',
        phone: '',
        gender: 'Male',
        college: 'Mahendra College of Engineering',
        degree: 'B.Tech Information Technology',
        department: '',
        academicBatch: '',
        gradYear: '2027',
        domain: 'Full Stack Web Development',
        mode: 'Offline',
        startDate: '2026-09-14',
        endDate: '2026-10-14',
        duration: '30 Days',
        mentor: 'Karthik Ramanathan (AI & Web Lead)',
        feePaid: '₹0',
        feeTotal: 'To Be Decided by Admin',
        paymentStatus: 'Pending Admin Decision',
      });
    },
    [newStudentForm]
  );

  const handleUpdateInternshipTrack = useCallback((id: string, updates: Record<string, any>) => {
    setInternshipsList((prev) => {
      const updated = prev.map((item) => (item.id === id ? { ...item, ...updates } : item));
      try {
        localStorage.setItem('atideto_internships_catalogue', JSON.stringify(updated));
      } catch {
        /* ignore */
      }
      return updated;
    });
    toast.success('Updated internship track details');
  }, []);

  const refreshDbStatus = useCallback(async () => {
    try {
      const status = await getDatabaseStatus();
      if (status) setDbStatus(status);
    } catch {
      /* ignore */
    }
  }, []);

  const handleLoadTableOverview = useCallback(
    async (table = 'students') => {
      setSqlLoading(true);
      try {
        const res = await getDatabaseOverview(table);
        setSqlResult(res);
        if (!res.success) {
          toast.error(res.error || 'Failed to inspect table');
        }
      } catch (e: any) {
        toast.error(`Error: ${e.message}`);
      } finally {
        setSqlLoading(false);
      }
    },
    []
  );

  const handleSaveAllErpContents = useCallback(async () => {
    setIsSavingAll(true);
    try {
      saveStoredStudents(students);
      saveStoredClients(crmClients);
      try {
        localStorage.setItem('atideto_expenses', JSON.stringify(expensesList));
        localStorage.setItem('atideto_payments', JSON.stringify(paymentsList));
        localStorage.setItem('atideto_staff', JSON.stringify(staffMembers));
        localStorage.setItem('atideto_internships_catalogue', JSON.stringify(internshipsList));
        localStorage.setItem('atideto_courses_catalogue', JSON.stringify(coursesList));
        localStorage.setItem('atideto_registrations', JSON.stringify(registrationsList));
      } catch {
        /* ignore */
      }

      // Never push stale whole-array React fee state over authoritative RTDB/MySQL balances.
      // When authenticated, reconcile authoritative MySQL fees into RTDB and refresh locally.
      if (hasAuthToken()) {
        await syncFeesToCloudApi(false).catch(() => null);
        const refreshed = await getStudentsFromDb().catch(() => null);
        if (Array.isArray(refreshed) && refreshed.length > 0) {
          const merged = deduplicateAndMergeStudents(refreshed);
          setStudents(merged);
          saveStoredStudents(merged, true);
        }
      } else {
        await Promise.allSettled([
          saveCloudStudents(students),
        ]);
      }

      window.dispatchEvent(new Event('atideto_payment_update'));
      window.dispatchEvent(new CustomEvent('atideto-students-updated', { detail: students }));
      window.dispatchEvent(new CustomEvent('atideto-clients-updated', { detail: crmClients }));

      toast.success('ERP records saved and synced cleanly!');
    } catch {
      toast.success('ERP records saved locally.');
    } finally {
      setIsSavingAll(false);
    }
  }, [
    coursesList,
    crmClients,
    expensesList,
    internshipsList,
    paymentsList,
    registrationsList,
    staffMembers,
    students,
  ]);

  const handleLogout = useCallback(async () => {
    localStorage.removeItem('atideto_sql_user');
    localStorage.removeItem('atideto_dashboard_mode');
    clearAuthToken();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('atideto_auth_change'));
    }
    try {
      const [{ signOut }, { auth }] = await Promise.all([
        import('firebase/auth'),
        import('@/lib/firebase'),
      ]);
      await signOut(auth);
    } catch {
      /* ignore */
    }
    toast.success('Signed out cleanly');
    navigate('/login');
  }, [navigate]);

  const copyToClipboard = useCallback((text: string, label: string) => {
    if (!text) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      toast.success(`Copied ${label} to clipboard!`);
    } else {
      toast.info(text);
    }
  }, []);

  const value = useMemo<AdminErpContextValue>(
    () => ({
      user,
      activeTab,
      setActiveTab,
      financeViewMode,
      setFinanceViewMode,
      rightPanel,
      setRightPanel,
      panelViewMode,
      getViewMode,
      setViewMode,
      students,
      setStudents,
      registrationsList,
      setRegistrationsList,
      crmClients,
      setCrmClients,
      staffMembers,
      setStaffMembers,
      paymentsList,
      setPaymentsList,
      expensesList,
      setExpensesList,
      revenueList,
      setRevenueList,
      expenseList,
      setExpenseList,
      coursesList,
      setCoursesList,
      internshipsList,
      setInternshipsList,
      tasks,
      setTasks,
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
      studentBatchGroups,
      registrationBatchGroups,
      currentPage,
      setCurrentPage,
      pageSize,
      setPageSize,
      paginateList,
      selectedStudentIds,
      setSelectedStudentIds,
      toggleSelectStudent,
      toggleSelectAllStudents,
      bulkPaymentChoice,
      setBulkPaymentChoice,
      bulkTotalFeeChoice,
      setBulkTotalFeeChoice,
      bulkPaymentAmount,
      setBulkPaymentAmount,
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
      bulkCertStatusChoice,
      setBulkCertStatusChoice,
      staffForm,
      setStaffForm,
      getPopulatedStaffForm,
      clientForm,
      setClientForm,
      editStudentForm,
      setEditStudentForm,
      paymentForm,
      setPaymentForm,
      newStudentForm,
      setNewStudentForm,
      stepperStep,
      setStepperStep,
      dbStatus,
      setDbStatus,
      sqlQuery,
      setSqlQuery,
      sqlResult,
      sqlLoading,
      handleLoadTableOverview,
      refreshDbStatus,
      isSavingAll,
      isSyncingDb,
      syncAllDataFromDb,
      handleSaveAllErpContents,
      handleLogout,
      handleDeleteStudent,
      handleUpdateStudentStatus,
      handleUpdateStudentInternship,
      handleUpdateStudentAttendance,
      handleBulkAttendanceUpdate,
      handleUpdateCompletionStatus,
      handleBulkCertificateStatusUpdate,
      handleBulkPaymentUpdate,
      handleBulkScheduleUpdate,
      handleUpdateBatch,
      handleApproveRegistration,
      handleRejectRegistration,
      handleDeleteRegistration,
      handleEnrollStudent,
      handleUpdateInternshipTrack,
      copyToClipboard,
    }),
    [
      user,
      activeTab,
      setActiveTab,
      financeViewMode,
      rightPanel,
      panelViewMode,
      getViewMode,
      setViewMode,
      students,
      registrationsList,
      crmClients,
      staffMembers,
      paymentsList,
      expensesList,
      revenueList,
      expenseList,
      coursesList,
      internshipsList,
      tasks,
      filterSearch,
      filterBatch,
      filterCollege,
      filterDegree,
      filterDomain,
      filterGradYear,
      filterStatus,
      filterPayment,
      filterCertStatus,
      filterAttendanceRate,
      quickTaskFilter,
      studentSortBy,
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
      studentBatchGroups,
      registrationBatchGroups,
      currentPage,
      pageSize,
      paginateList,
      selectedStudentIds,
      toggleSelectStudent,
      toggleSelectAllStudents,
      bulkPaymentChoice,
      bulkTotalFeeChoice,
      bulkPaymentAmount,
      bulkStartDate,
      bulkEndDate,
      bulkDuration,
      bulkIssueDate,
      bulkDomainChoice,
      bulkManualDomain,
      bulkCertStatusChoice,
      staffForm,
      getPopulatedStaffForm,
      clientForm,
      editStudentForm,
      paymentForm,
      newStudentForm,
      stepperStep,
      dbStatus,
      sqlQuery,
      sqlResult,
      sqlLoading,
      handleLoadTableOverview,
      refreshDbStatus,
      isSavingAll,
      isSyncingDb,
      syncAllDataFromDb,
      handleSaveAllErpContents,
      handleLogout,
      handleDeleteStudent,
      handleUpdateStudentStatus,
      handleUpdateStudentInternship,
      handleUpdateStudentAttendance,
      handleBulkAttendanceUpdate,
      handleUpdateCompletionStatus,
      handleBulkCertificateStatusUpdate,
      handleBulkPaymentUpdate,
      handleBulkScheduleUpdate,
      handleUpdateBatch,
      handleApproveRegistration,
      handleRejectRegistration,
      handleDeleteRegistration,
      handleEnrollStudent,
      handleUpdateInternshipTrack,
      copyToClipboard,
    ]
  );

  return <AdminErpContext.Provider value={value}>{children}</AdminErpContext.Provider>;
}

export { STUDENT_SORT_OPTIONS, type StudentSortOption };
