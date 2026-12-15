import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Download,
  Edit2,
  ExternalLink,
  GraduationCap,
  Link2,
  Loader2,
  Mail,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Save,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { toast } from 'sonner';

import SendQrOfferLettersModal from './SendQrOfferLettersModal';

import {
  addStudentToRegistry,
  getStoredStudents,
  saveStoredStudents,
  updateStudentInRegistry,
  type StudentCohortRecord
} from '@/lib/certificateStore';
import { getStudentPaidAmount } from '@/lib/studentSorting';
import { saveCloudStudents } from '@/lib/cloudSync';
import { syncStudentToSqlApi, updateStudentInDb } from '@/lib/api';
import { formatStudentName } from '@/lib/nameFormatter';
import {
  buildQrPosterDataUrl,
  createQrDataUrl,
  downloadDataUrl,
  sanitizeFileSegment
} from '@/lib/qrPoster';
import {
  createQrCampaign,
  deleteQrCampaign,
  deleteQrSubmission,
  fetchQrCampaigns,
  fetchQrSubmissions,
  getQrFormUrl,
  importQrCampaignSubmissionsApi,
  markQrSubmissionImported,
  submitQrForm,
  updateQrSubmission,
  type QrCampaign,
  type QrSubmission
} from '@/lib/qrStore';
import {
  calculateAutomaticEndDate,
  DEGREE_OPTIONS,
  SPECIALIZATION_OPTIONS
} from '@/constants/registrationOptions';
import { STANDARD_DOMAINS } from '@/constants/internshipDomains';

const emptyCreateForm = {
  collegeName: '',
  label: '',
  amount: '',
  startDate: '',
  endDate: '',
  duration: ''
};

const COUNTRY_CODES = ['+91', '+1', '+44', '+61', '+971', '+65', '+49', '+33', '+81'];
const MODES = ['Industrial Hybrid', 'Online', 'Offline / On-campus'];

interface ManualStudentForm {
  fullName: string;
  gender: string;
  email: string;
  countryCode: string;
  phone: string;
  collegeName: string;
  registerNo: string;
  degree: string;
  department: string;
  academicBatch: string;
  domain: string;
  mode: string;
  startDate: string;
  endDate: string;
  duration: string;
  amount: string;
}

const emptyManualStudentForm = (campaign?: QrCampaign | null): ManualStudentForm => {
  const start = campaign?.startDate || new Date().toISOString().slice(0, 10);
  const end =
    campaign?.endDate || calculateAutomaticEndDate(start, campaign?.duration || '30 Days');
  const dur = campaign?.duration || '30 Days';
  return {
    fullName: '',
    gender: 'Male',
    email: '',
    countryCode: '+91',
    phone: '',
    collegeName: campaign?.collegeName || '',
    registerNo: '',
    degree: 'B.E',
    department: 'Computer Science and Engineering',
    academicBatch: campaign?.label || '2022 - 2026',
    domain: 'Full Stack Web Development',
    mode: 'Industrial Hybrid',
    startDate: start,
    endDate: end,
    duration: dur,
    amount: campaign?.amount ? String(campaign.amount) : ''
  };
};

function formatRupees(value?: number): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `₹${num.toLocaleString('en-IN')}`;
}

function formatShortDate(value?: string): string {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function getCollegeMonogram(name?: string): string {
  const clean = String(name || '').trim();
  if (!clean) return 'QR';
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

function inferDomainSkills(domain?: string): { tools: string[]; area: string[] } {
  const lower = String(domain || '').toLowerCase();
  if (lower.includes('ui') && lower.includes('ux')) {
    return { tools: ['Figma', 'Adobe XD', 'Framer', 'Prototyping'], area: ['UI Design', 'UX Research'] };
  }
  if (lower.includes('data science') || lower.includes('machine learning') || lower.includes('ai')) {
    return { tools: ['Python', 'Pandas', 'Scikit-Learn', 'Jupyter'], area: ['Data Science', 'Machine Learning'] };
  }
  if (lower.includes('data anal')) {
    return { tools: ['Python', 'SQL', 'Power BI', 'Excel'], area: ['Data Analytics', 'Business Intelligence'] };
  }
  if (lower.includes('python')) {
    return { tools: ['Python', 'Django', 'FastAPI', 'PostgreSQL'], area: ['Backend Systems', 'Python Development'] };
  }
  if (lower.includes('java') && !lower.includes('script')) {
    return { tools: ['Java', 'Spring Boot', 'MySQL', 'REST APIs'], area: ['Enterprise Java', 'Backend Engineering'] };
  }
  if (lower.includes('cyber') || lower.includes('security')) {
    return { tools: ['Kali Linux', 'Wireshark', 'OWASP ZAP', 'Nmap'], area: ['Cyber Security', 'Network Defense'] };
  }
  if (lower.includes('cloud') || lower.includes('devops')) {
    return { tools: ['AWS', 'Docker', 'Kubernetes', 'Terraform'], area: ['Cloud Architecture', 'DevOps'] };
  }
  if (lower.includes('mobile') || lower.includes('flutter') || lower.includes('android')) {
    return { tools: ['Flutter', 'React Native', 'Firebase', 'REST APIs'], area: ['Mobile Apps', 'Cross-Platform'] };
  }
  return { tools: ['React', 'Node.js', 'Express', 'MongoDB'], area: ['Full Stack', 'Web Development'] };
}

function extractFourDigitYear(batchLabel?: string): string {
  const match = String(batchLabel || '').match(/\b(20\d{2})\b/);
  return match ? match[1] : '';
}

function toStudentRecord(
  sub: QrSubmission,
  amount?: number,
  options?: {
    batchLabel?: string;
    startDate?: string;
    endDate?: string;
    duration?: string;
    fallbackCollegeName?: string;
  }
): Partial<StudentCohortRecord> {
  const id = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
  const batchLabel = options?.batchLabel || sub.academicBatch || '';
  const gradYear = extractFourDigitYear(batchLabel);
  const fee = Number(amount ?? sub.amount);
  const hasFee = Number.isFinite(fee) && fee > 0;
  const start = options?.startDate || sub.startDate || '';
  const end = options?.endDate || sub.endDate || '';
  const dur = options?.duration || sub.duration || '';
  const parsedAtt = Number(sub.attendancePct);
  const attendance =
    sub.attendancePct !== undefined && !isNaN(parsedAtt) ? parsedAtt : 100;
  const { tools, area } = inferDomainSkills(sub.domain);
  const submittedCollege = String(
    sub.collegeName || (sub as any).college || options?.fallbackCollegeName || ''
  ).trim();

  return {
    id,
    studentId: id,
    registerNumber: sub.registerNo || id,
    name: sub.fullName,
    email: sub.email,
    phone: sub.phone,
    college: submittedCollege,
    degree: sub.degree,
    department: sub.department,
    gradYear,
    academicBatch: batchLabel,
    gender: sub.gender,
    mode: sub.mode || '',
    course: sub.domain,
    domain: sub.domain,
    startDate: start,
    endDate: end,
    duration: dur,
    issueDate: end || start || '',
    createdAt: sub.submittedAt || new Date().toISOString(),
    mentor: 'Atideto Internship Team',
    attendance,
    score: 95,
    feePaid: '₹0',
    feeTotal: hasFee ? formatRupees(fee) : 'To Be Decided by Admin',
    paymentStatus: hasFee ? 'Payment Due' : 'Pending Admin Decision',
    status: 'active',
    ...(sub.offerNo ? { offerNo: sub.offerNo } : {}),
    ...(sub.offerLetterSent
      ? {
          offerLetterStatus: 'sent' as const,
          offerLetterDate: sub.offerLetterSentAt ? sub.offerLetterSentAt.slice(0, 10) : new Date().toISOString().slice(0, 10)
        }
      : {}),
    tools,
    area
  };
}

function applyQrSubmissionToRegistry(
  sub: QrSubmission,
  studentId: string,
  amount?: number,
  options?: {
    batchLabel?: string;
    startDate?: string;
    endDate?: string;
    duration?: string;
    fallbackCollegeName?: string;
  }
): { list: StudentCohortRecord[]; record: Partial<StudentCohortRecord> } {
  const existing = getStoredStudents().find(
    (s) =>
      String(s.id || '').toLowerCase() === studentId.toLowerCase() ||
      String(s.studentId || '').toLowerCase() === studentId.toLowerCase() ||
      (sub.email && String(s.email || '').toLowerCase() === sub.email.trim().toLowerCase())
  );

  const baseRecord = {
    ...toStudentRecord(sub, amount, options),
    id: studentId,
    studentId
  };
  if (!existing) {
    addStudentToRegistry(baseRecord);
  }

  const batchLabel = options?.batchLabel || sub.academicBatch || '';
  const gradYear = extractFourDigitYear(batchLabel);
  const start = options?.startDate || sub.startDate || '';
  const end = options?.endDate || sub.endDate || '';
  const dur = options?.duration || sub.duration || '';
  const fee = Number(amount ?? sub.amount);
  const hasFee = Number.isFinite(fee) && fee > 0;
  const parsedAtt = Number(sub.attendancePct);
  const submittedCollege = String(
    sub.collegeName || (sub as any).college || options?.fallbackCollegeName || ''
  ).trim();

  // Critical Stabilization Rule: preserve existing financial overrides, partial/full paid balances,
  // and waived status when re-syncing a QR submission into the Student Directory!
  const alreadyPaid = existing ? getStudentPaidAmount(existing) : 0;
  const existingFeeStatusLower = String(existing?.paymentStatus || '').toLowerCase();
  const isWaived =
    existingFeeStatusLower.includes('waived') || Boolean((existing as any)?.feeWaived);
  const hasAssignedFee = Boolean(
    existing?.feeTotal && existing.feeTotal !== 'To Be Decided by Admin'
  );

  const exactPatch: Partial<StudentCohortRecord> = {
    name: sub.fullName,
    email: sub.email,
    phone: sub.phone,
    ...(submittedCollege ? { college: submittedCollege } : {}),
    degree: sub.degree,
    department: sub.department,
    academicBatch: batchLabel,
    gender: sub.gender,
    mode: sub.mode,
    domain: sub.domain,
    course: sub.domain,
    registerNumber: sub.registerNo || existing?.registerNumber || studentId,
    createdAt: existing?.createdAt || sub.submittedAt || new Date().toISOString()
  };
  if (gradYear) exactPatch.gradYear = gradYear;
  if (start) exactPatch.startDate = start;
  if (end) exactPatch.endDate = end;
  if (dur) exactPatch.duration = dur;
  if (end || start) exactPatch.issueDate = end || start;
  if (sub.attendancePct !== undefined && !isNaN(parsedAtt)) {
    exactPatch.attendance = parsedAtt;
  }
  if (hasFee && !isWaived && !hasAssignedFee && alreadyPaid === 0) {
    exactPatch.feeTotal = formatRupees(fee);
    exactPatch.paymentStatus = 'Payment Due';
  }
  if (sub.offerNo) exactPatch.offerNo = sub.offerNo;

  const list = updateStudentInRegistry(studentId, exactPatch);
  return { list, record: { ...(existing || baseRecord), ...exactPatch } };
}

async function persistRegistry(list: StudentCohortRecord[]) {
  try {
    saveStoredStudents(list);
  } catch {
    /* local mirror */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('atideto-students-updated', { detail: list }));
  }
  try {
    await saveCloudStudents(list);
  } catch {
    /* cloud will retry on next sync */
  }
}

export default function QrCodesPanel({ embedded = false }: { embedded?: boolean }) {
  const [campaigns, setCampaigns] = useState<QrCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [campaignSearch, setCampaignSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreateForm);
  const [creating, setCreating] = useState(false);

  const [selected, setSelected] = useState<QrCampaign | null>(null);
  const [submissions, setSubmissions] = useState<QrSubmission[]>([]);
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [search, setSearch] = useState('');

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [posterBusyId, setPosterBusyId] = useState('');

  const [detail, setDetail] = useState<QrSubmission | null>(null);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<QrSubmission | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [importingId, setImportingId] = useState('');
  const [importingAllId, setImportingAllId] = useState('');
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerModalIds, setOfferModalIds] = useState<string[] | undefined>(undefined);

  const [importModalCampaign, setImportModalCampaign] = useState<QrCampaign | null>(null);
  const [importModalForm, setImportModalForm] = useState<{
    batchLabel: string;
    startDate: string;
    endDate: string;
    duration: string;
    amount: string;
  }>({
    batchLabel: '',
    startDate: '',
    endDate: '',
    duration: '',
    amount: ''
  });
  const [importingBatch, setImportingBatch] = useState(false);

  const openImportModal = (campaign: QrCampaign) => {
    setImportModalCampaign(campaign);
    // Leave batch/dates blank by default so each student keeps the exact details
    // they submitted through the QR form. Campaign defaults must never overwrite
    // a student's own academic batch, dates or domain.
    setImportModalForm({
      batchLabel: '',
      startDate: '',
      endDate: '',
      duration: '',
      amount: campaign.amount ? String(campaign.amount) : ''
    });
  };

  const handleCreateDateChange = (field: 'startDate' | 'endDate', val: string) => {
    setCreateForm(prev => ({ ...prev, [field]: val }));
  };

  const handleImportModalDateChange = (field: 'startDate' | 'endDate', val: string) => {
    setImportModalForm(prev => ({ ...prev, [field]: val }));
  };

  const [manualAddOpen, setManualAddOpen] = useState(false);
  const [manualForm, setManualForm] = useState<ManualStudentForm>(() =>
    emptyManualStudentForm(null)
  );
  const [savingManual, setSavingManual] = useState(false);

  const openManualAddModal = () => {
    setManualForm(emptyManualStudentForm(selected));
    setManualAddOpen(true);
  };

  const handleManualDateChange = (field: 'startDate' | 'endDate', val: string) => {
    setManualForm(prev => ({ ...prev, [field]: val }));
  };

  const handleSaveManualStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;

    const name = formatStudentName(manualForm.fullName);
    if (name.split(' ').join('').length < 2) {
      toast.error('Please enter the student full name');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(manualForm.email.trim())) {
      toast.error('Please enter a valid email address');
      return;
    }
    if (manualForm.phone.replace(/\D/g, '').length < 7) {
      toast.error('Please enter a valid mobile number');
      return;
    }
    if (!manualForm.registerNo.trim()) {
      toast.error('Please enter the register / roll number');
      return;
    }

    setSavingManual(true);
    try {
      const amt = Number(manualForm.amount);
      const fullPhone = `${manualForm.countryCode} ${manualForm.phone.replace(/\s+/g, '')}`.trim();
      const sub = await submitQrForm({
        qrId: selected.id,
        fullName: name,
        gender: manualForm.gender,
        email: manualForm.email.trim().toLowerCase(),
        countryCode: manualForm.countryCode,
        phone: fullPhone,
        collegeName: manualForm.collegeName.trim() || selected.collegeName,
        degree: manualForm.degree.trim(),
        department: manualForm.department.trim(),
        registerNo: manualForm.registerNo.trim(),
        academicBatch: manualForm.academicBatch.trim(),
        domain: manualForm.domain.trim(),
        mode: manualForm.mode,
        startDate: manualForm.startDate || undefined,
        endDate: manualForm.endDate || undefined,
        duration: manualForm.duration.trim() || undefined,
        amount: Number.isFinite(amt) && amt > 0 ? amt : selected.amount,
        attendancePct: 100
      });

      setSubmissions(prev => [sub, ...prev]);
      setSelected(prev =>
        prev
          ? { ...prev, submissionCount: (Number(prev.submissionCount) || 0) + 1 }
          : prev
      );
      setCampaigns(prev =>
        prev.map(c =>
          c.id === selected.id
            ? { ...c, submissionCount: (Number(c.submissionCount) || 0) + 1 }
            : c
        )
      );
      setManualAddOpen(false);
      toast.success(`Student "${name}" added to ${selected.collegeName}!`);
    } catch (err) {
      console.error('Failed to add student manually:', err);
      toast.error('Could not save the new student. Please try again.');
    } finally {
      setSavingManual(false);
    }
  };

  const loadCampaigns = async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const list = await fetchQrCampaigns();
      setCampaigns(list);
    } catch {
      toast.error('Could not load QR campaigns');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadCampaigns();
    const timer = setInterval(() => loadCampaigns(), 20000);
    return () => clearInterval(timer);
  }, []);

  const selectedId = selected?.id || '';

  useEffect(() => {
    if (!selectedId) {
      setQrDataUrl('');
      setQrLoading(false);
      return;
    }
    let cancelled = false;
    setQrLoading(true);
    setQrDataUrl('');
    createQrDataUrl(getQrFormUrl(selectedId))
      .then(url => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) toast.error('Could not render QR code');
      })
      .finally(() => {
        if (!cancelled) setQrLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    const timer = setInterval(async () => {
      const fresh = await fetchQrSubmissions(selectedId);
      setSubmissions(prev => (JSON.stringify(fresh) !== JSON.stringify(prev) ? fresh : prev));
    }, 15000);
    return () => clearInterval(timer);
  }, [selectedId]);

  const stats = useMemo(() => {
    const totalSubmissions = campaigns.reduce((sum, c) => sum + (Number(c.submissionCount) || 0), 0);
    return {
      campaigns: campaigns.length,
      submissions: totalSubmissions,
      active: campaigns.filter(c => c.active !== false).length
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    const q = campaignSearch.trim().toLowerCase();
    if (!q) return campaigns;
    return campaigns.filter(c =>
      [c.collegeName, c.label, c.duration, c.id]
        .filter(Boolean)
        .some(val => String(val).toLowerCase().includes(q))
    );
  }, [campaigns, campaignSearch]);

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return submissions;
    return submissions.filter(s =>
      [s.fullName, s.email, s.registerNo, s.domain, s.collegeName, s.academicBatch]
        .filter(Boolean)
        .some(value => String(value).toLowerCase().includes(q))
    );
  }, [submissions, search]);

  const openCampaign = async (campaign: QrCampaign) => {
    setSelected(campaign);
    setDetail(null);
    setEditing(false);
    setEditForm(null);
    setSearch('');
    setLoadingSubs(true);
    try {
      const list = await fetchQrSubmissions(campaign.id);
      setSubmissions(list);
    } catch {
      toast.error('Could not load submissions');
    } finally {
      setLoadingSubs(false);
    }
  };

  const closeCampaign = () => {
    setSelected(null);
    setDetail(null);
    setEditing(false);
    setEditForm(null);
    setSubmissions([]);
    setSearch('');
    setOfferModalOpen(false);
    setOfferModalIds(undefined);
  };

  const openOfferLetterModal = (targetIds?: string[]) => {
    if (!selected || submissions.length === 0) {
      toast.info('No student submissions in this QR code yet.');
      return;
    }
    setOfferModalIds(targetIds);
    setOfferModalOpen(true);
  };

  const handleOfferSubmissionUpdated = (updated: QrSubmission) => {
    setSubmissions(prev => prev.map(s => (s.id === updated.id ? updated : s)));
    setDetail(prev => (prev && prev.id === updated.id ? updated : prev));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.collegeName.trim()) {
      toast.error('Please enter the college name');
      return;
    }
    setCreating(true);
    try {
      const amount = Number(createForm.amount);
      const campaign = await createQrCampaign({
        collegeName: createForm.collegeName,
        label: createForm.label,
        amount: Number.isFinite(amount) && amount > 0 ? amount : undefined,
        startDate: createForm.startDate || undefined,
        endDate: createForm.endDate || undefined,
        duration: createForm.duration.trim() || undefined
      });
      setCampaigns(prev => [campaign, ...prev]);
      setCreateOpen(false);
      setCreateForm(emptyCreateForm);
      toast.success('QR code created. Share the link or download the poster.');
      await openCampaign(campaign);
      await loadCampaigns();
    } catch {
      toast.error('Could not create QR code');
    } finally {
      setCreating(false);
    }
  };

  const handleCopyLink = async (qrId: string) => {
    const url = getQrFormUrl(qrId);
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Registration link copied');
    } catch {
      window.prompt('Copy this registration link:', url);
    }
  };

  const handleDownloadPoster = async (campaign: QrCampaign) => {
    setPosterBusyId(campaign.id);
    try {
      const url = getQrFormUrl(campaign.id);
      const qr = await createQrDataUrl(url);
      const poster = await buildQrPosterDataUrl({
        collegeName: campaign.collegeName,
        label: campaign.label,
        amount: campaign.amount,
        url,
        qrDataUrl: qr
      });
      downloadDataUrl(
        poster,
        `${sanitizeFileSegment(campaign.collegeName)}-internship-qr.png`
      );
      toast.success('QR poster downloaded');
    } catch {
      toast.error('Could not generate QR poster');
    } finally {
      setPosterBusyId('');
    }
  };

  const handleDeleteCampaign = async (campaign: QrCampaign) => {
    const ok = window.confirm(
      `Delete the QR campaign for "${campaign.collegeName}"?\n\nThis removes the poster link and all ${campaign.submissionCount} submissions collected through it.`
    );
    if (!ok) return;
    await deleteQrCampaign(campaign.id);
    setCampaigns(prev => prev.filter(c => c.id !== campaign.id));
    if (selected?.id === campaign.id) closeCampaign();
    toast.success('QR campaign deleted');
  };

  const importSubmissionsWithOptions = async (
    campaign: QrCampaign,
    options: {
      batchLabel?: string;
      startDate?: string;
      endDate?: string;
      duration?: string;
      amount?: number;
      forceResync?: boolean;
    }
  ) => {
    const list = await fetchQrSubmissions(campaign.id);
    const existingRegistry = getStoredStudents();
    const existingKeys = new Set(
      existingRegistry.flatMap(s => [
        (s.id || '').trim().toLowerCase(),
        (s.studentId || '').trim().toLowerCase(),
        (s.email || '').trim().toLowerCase()
      ]).filter(Boolean)
    );

    const targets = options.forceResync
      ? list
      : list.filter(sub => {
          if (!sub.imported) return true;
          const sid = (sub.studentId || '').trim().toLowerCase();
          const email = (sub.email || '').trim().toLowerCase();
          return !((sid && existingKeys.has(sid)) || (email && existingKeys.has(email)));
        });

    if (targets.length === 0) {
      // Even when already imported, re-sync exact submitted QR values so ERP & Certificate Studio stay identical
      let syncedRegistry: StudentCohortRecord[] = existingRegistry;
      const effectiveAmount =
        options.amount !== undefined && !isNaN(options.amount) ? options.amount : campaign.amount;
      const resyncedRecords: Partial<StudentCohortRecord>[] = [];
      for (const sub of list) {
        const studentId = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
        const res = applyQrSubmissionToRegistry(sub, studentId, effectiveAmount, {
          ...options,
          fallbackCollegeName: campaign.collegeName
        });
        syncedRegistry = res.list;
        resyncedRecords.push({ ...res.record, id: studentId, studentId });
      }
      if (list.length > 0) {
        await persistRegistry(syncedRegistry);
        await importQrCampaignSubmissionsApi(campaign.id);
        void Promise.allSettled(resyncedRecords.map(rec => syncStudentToSqlApi(rec)));
      }
      toast.success(`Synced all ${list.length} QR student details to ERP Student Directory!`);
      return;
    }

    let registry: StudentCohortRecord[] = existingRegistry;
    const imported: QrSubmission[] = [];
    const syncedSqlRecords: Partial<StudentCohortRecord>[] = [];
    const effectiveAmount =
      options.amount !== undefined && !isNaN(options.amount) ? options.amount : campaign.amount;

    for (const sub of targets) {
      const studentId = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
      const res = applyQrSubmissionToRegistry(sub, studentId, effectiveAmount, {
        ...options,
        fallbackCollegeName: campaign.collegeName
      });
      registry = res.list;
      await markQrSubmissionImported(sub, studentId);
      imported.push({ ...sub, studentId, imported: true });
      syncedSqlRecords.push({ ...res.record, id: studentId, studentId });
    }

    await persistRegistry(registry);
    await importQrCampaignSubmissionsApi(campaign.id, targets.map(t => t.id));
    // Sync imported students to backend MySQL without overwriting fees
    void Promise.allSettled(syncedSqlRecords.map(rec => syncStudentToSqlApi(rec)));

    const importedById = new Map(imported.map(sub => [sub.id, sub]));
    setSubmissions(prev =>
      prev.map(sub => {
        const next = importedById.get(sub.id);
        return next ? { ...sub, studentId: next.studentId, imported: true } : sub;
      })
    );
    toast.success(
      `Imported ${imported.length} student${imported.length === 1 ? '' : 's'} from ${campaign.collegeName} into Student Directory!`
    );
    await loadCampaigns();
  };

  const handleConfirmBatchImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importModalCampaign) return;

    setImportingBatch(true);
    try {
      const amt = Number(importModalForm.amount);
      await importSubmissionsWithOptions(importModalCampaign, {
        batchLabel: importModalForm.batchLabel.trim() || undefined,
        startDate: importModalForm.startDate || undefined,
        endDate: importModalForm.endDate || undefined,
        duration: importModalForm.duration.trim() || undefined,
        amount: Number.isFinite(amt) && amt > 0 ? amt : undefined
      });
      setImportModalCampaign(null);
    } catch (err) {
      toast.error('Could not import students');
      console.error(err);
    } finally {
      setImportingBatch(false);
    }
  };

  const importSubmissions = async (
    list: QrSubmission[],
    amount: number | undefined,
    sourceLabel: string
  ) => {
    if (selected) {
      openImportModal(selected);
      return;
    }
    const existingRegistry = getStoredStudents();
    const existingKeys = new Set(
      existingRegistry.flatMap(s => [
        (s.id || '').trim().toLowerCase(),
        (s.studentId || '').trim().toLowerCase(),
        (s.email || '').trim().toLowerCase()
      ]).filter(Boolean)
    );
    const pending = list.filter(sub => {
      if (!sub.imported) return true;
      const sid = (sub.studentId || '').trim().toLowerCase();
      const email = (sub.email || '').trim().toLowerCase();
      return !((sid && existingKeys.has(sid)) || (email && existingKeys.has(email)));
    });
    if (pending.length === 0) {
      let syncedRegistry = existingRegistry;
      const resyncedRecords: Partial<StudentCohortRecord>[] = [];
      for (const sub of list) {
        const studentId = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
        const res = applyQrSubmissionToRegistry(sub, studentId, sub.amount ?? amount, {
          fallbackCollegeName: sourceLabel
        });
        syncedRegistry = res.list;
        resyncedRecords.push({ ...res.record, id: studentId, studentId });
      }
      if (list.length > 0) {
        await persistRegistry(syncedRegistry);
        void Promise.allSettled(resyncedRecords.map(rec => syncStudentToSqlApi(rec)));
      }
      toast.success(`Synced all students from ${sourceLabel} to the Student Directory`);
      return;
    }

    let registry: StudentCohortRecord[] = existingRegistry;
    const imported: QrSubmission[] = [];
    const syncedSqlRecords: Partial<StudentCohortRecord>[] = [];

    for (const sub of pending) {
      const studentId = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
      const res = applyQrSubmissionToRegistry(sub, studentId, sub.amount ?? amount, {
        fallbackCollegeName: sourceLabel
      });
      registry = res.list;
      await markQrSubmissionImported(sub, studentId);
      imported.push({ ...sub, studentId, imported: true });
      syncedSqlRecords.push({ ...res.record, id: studentId, studentId });
    }

    await persistRegistry(registry);
    void Promise.allSettled(syncedSqlRecords.map(rec => syncStudentToSqlApi(rec)));
    const importedById = new Map(imported.map(sub => [sub.id, sub]));
    setSubmissions(prev =>
      prev.map(sub => {
        const next = importedById.get(sub.id);
        return next ? { ...sub, studentId: next.studentId, imported: true } : sub;
      })
    );
    toast.success(
      `${imported.length} student${imported.length === 1 ? '' : 's'} imported from ${sourceLabel}`
    );
  };

  const handleImportAllForCampaign = async (campaign: QrCampaign) => {
    openImportModal(campaign);
  };

  const handleImport = async (sub: QrSubmission) => {
    setImportingId(sub.id);
    try {
      const studentId = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
      const { list, record } = applyQrSubmissionToRegistry(sub, studentId, sub.amount ?? selected?.amount, {
        fallbackCollegeName: selected?.collegeName
      });
      await persistRegistry(list);
      await markQrSubmissionImported(sub, studentId);
      void syncStudentToSqlApi({ ...record, id: studentId, studentId });

      const nextSub = { ...sub, studentId, imported: true };
      setSubmissions(prev => prev.map(s => (s.id === sub.id ? nextSub : s)));
      setDetail(prev => (prev && prev.id === sub.id ? nextSub : prev));
      toast.success(
        sub.imported
          ? `${sub.fullName} details synced to ERP Student Directory`
          : `${sub.fullName} added to the student registry`
      );
    } catch {
      toast.error('Could not import this student');
    } finally {
      setImportingId('');
    }
  };

  const startEdit = (sub: QrSubmission) => {
    setEditing(true);
    setEditForm({ ...sub });
  };

  const handleSaveEdit = async () => {
    if (!editForm) return;
    const name = formatStudentName(editForm.fullName);
    if (!name) {
      toast.error('Student name cannot be empty');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email.trim())) {
      toast.error('Please enter a valid email address');
      return;
    }
    setSavingEdit(true);
    // Preserve the exact end date the student chose. Only derive one when it is
    // missing or inconsistent with the start date (this used to silently
    // overwrite a valid submitted end date on every save).
    let nextEndDate = editForm.endDate;
    if (!nextEndDate || (editForm.startDate && nextEndDate < editForm.startDate)) {
      nextEndDate =
        calculateAutomaticEndDate(editForm.startDate, editForm.duration) || nextEndDate;
    }
    const next: QrSubmission = {
      ...editForm,
      fullName: name,
      endDate: nextEndDate
    };
    try {
      await updateQrSubmission(next);
      const targetStudentId =
        next.studentId ||
        getStoredStudents().find(
          s => (s.email || '').trim().toLowerCase() === next.email.trim().toLowerCase()
        )?.id ||
        '';
      if (targetStudentId) {
        const parsedAtt = Number(next.attendancePct);
        const updatePayload: Partial<StudentCohortRecord> = {
          name: next.fullName,
          email: next.email,
          phone: next.phone,
          college: next.collegeName,
          degree: next.degree,
          department: next.department,
          gradYear: extractFourDigitYear(next.academicBatch),
          academicBatch: next.academicBatch,
          gender: next.gender,
          mode: next.mode,
          course: next.domain,
          domain: next.domain,
          registerNumber: next.registerNo || targetStudentId,
          startDate: next.startDate,
          endDate: next.endDate,
          duration: next.duration,
          issueDate: next.endDate || next.startDate || '',
          ...(next.attendancePct !== undefined && !isNaN(parsedAtt) ? { attendance: parsedAtt } : {})
        };
        const list = updateStudentInRegistry(targetStudentId, updatePayload);
        await persistRegistry(list);
        void updateStudentInDb(targetStudentId, updatePayload).catch(() => false);
      }
      setSubmissions(prev => prev.map(s => (s.id === next.id ? next : s)));
      setDetail(next);
      setEditing(false);
      setEditForm(null);
      toast.success('Student details updated');
    } catch {
      toast.error('Could not save changes');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteSubmission = async (sub: QrSubmission) => {
    const ok = window.confirm(`Delete the submission from "${sub.fullName}"?`);
    if (!ok) return;
    await deleteQrSubmission(sub);
    setSubmissions(prev => prev.filter(s => s.id !== sub.id));
    if (detail?.id === sub.id) {
      setDetail(null);
      setEditing(false);
      setEditForm(null);
    }
    setCampaigns(prev =>
      prev.map(c =>
        c.id === sub.qrId
          ? { ...c, submissionCount: Math.max(0, (Number(c.submissionCount) || 0) - 1) }
          : c
      )
    );
    if (selected?.id === sub.qrId) {
      setSelected(prev =>
        prev ? { ...prev, submissionCount: Math.max(0, (Number(prev.submissionCount) || 0) - 1) } : prev
      );
    }
    toast.success('Submission deleted');
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      {/* Standalone Header (hidden when embedded under Admissions & QR Intake) */}
      {!embedded && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2.5 text-xl font-black tracking-tight text-[#0F172A] sm:text-3xl">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-black text-white shadow-xs">
                <QrCode size={19} />
              </span>
              QR Registration Codes
            </h1>
            <p className="mt-1 text-xs font-medium text-[#64748B]">
              Create college-specific QR intake drives, collect submissions &amp; dispatch offer letters
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadCampaigns(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-xs font-bold text-[#475569] shadow-2xs transition hover:border-slate-300 hover:text-slate-900 cursor-pointer"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black px-4 text-xs font-bold text-white shadow-xs transition hover:bg-slate-800 cursor-pointer"
            >
              <Plus size={14} />
              <span>New QR Code</span>
            </button>
          </div>
        </div>
      )}

      {/* Sleek Compact Stats Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard
          label="Campaigns"
          caption="Unique QR drives"
          value={stats.campaigns}
          tone="slate"
        />
        <StatCard
          label="Applicants"
          caption="Collected via QR links"
          value={stats.submissions}
          tone="blue"
        />
        <StatCard
          label="Active"
          caption="Live intake links"
          value={stats.active}
          tone="emerald"
        />
      </div>

      {/* Unified Filter & Action Toolbar */}
      <div className="flex flex-col gap-2 rounded-xl border border-neutral-200/80 bg-white p-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
          />
          <input
            type="text"
            value={campaignSearch}
            onChange={e => setCampaignSearch(e.target.value)}
            placeholder="Search college name or batch..."
            className="h-9 w-full rounded-lg border border-transparent bg-neutral-50/80 pl-9 pr-8 text-xs font-medium text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-300 focus:bg-white focus:outline-none transition"
          />
          {campaignSearch && (
            <button
              type="button"
              onClick={() => setCampaignSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-neutral-400 hover:text-neutral-900 cursor-pointer"
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {embedded && (
            <>
              <button
                type="button"
                onClick={() => loadCampaigns(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 cursor-pointer"
              >
                <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-neutral-950 px-3.5 text-xs font-medium text-white transition hover:bg-neutral-800 cursor-pointer"
              >
                <Plus size={14} />
                <span>New QR</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Campaign list */}
      {loading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white py-20">
          <Loader2 className="h-7 w-7 animate-spin text-slate-900" />
          <p className="mt-3 text-sm font-semibold text-slate-500">Loading QR campaigns…</p>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-900">
            <QrCode size={28} />
          </div>
          <h3 className="mt-4 text-base font-black text-slate-900">No QR codes yet</h3>
          <p className="mx-auto mt-1 max-w-md text-sm font-medium text-slate-500">
            Create a QR campaign for a college. Students scan it on their phone and appear here instantly.
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-black px-5 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800 cursor-pointer"
          >
            <Plus size={15} /> Create your first QR
          </button>
        </div>
      ) : filteredCampaigns.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-12 text-center space-y-2">
          <p className="text-sm font-bold text-slate-800">No QR campaigns match &ldquo;{campaignSearch}&rdquo;</p>
          <button
            type="button"
            onClick={() => setCampaignSearch('')}
            className="px-3.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredCampaigns.map(campaign => {
            const subCount = Number(campaign.submissionCount) || 0;
            const isLive = campaign.active !== false;
            const dateRangeText =
              campaign.startDate || campaign.endDate
                ? `${campaign.startDate ? formatShortDate(campaign.startDate) : 'Open'}${
                    campaign.endDate ? ` – ${formatShortDate(campaign.endDate)}` : ''
                  }`
                : '';

            return (
              <div
                key={campaign.id}
                className="group flex h-full flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-2xs transition-all duration-150 hover:border-slate-900/35 hover:shadow-md"
              >
                <div
                  onClick={() => openCampaign(campaign)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openCampaign(campaign);
                    }
                  }}
                  className="flex flex-1 cursor-pointer flex-col focus:outline-none"
                  title="Click to inspect student submissions and dispatch offer letters"
                >
                  {/* Card Header: Avatar + College + Status Dot */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-black tracking-tight text-white shadow-2xs">
                        {getCollegeMonogram(campaign.collegeName)}
                      </div>
                      <div className="min-w-0">
                        <h3
                          className="truncate text-[15px] font-extrabold leading-snug text-[#0F172A] group-hover:text-black"
                          title={campaign.collegeName}
                        >
                          {campaign.collegeName}
                        </h3>
                        <p className="truncate text-xs font-medium text-[#64748B]">
                          {campaign.label || 'Internship Registration'}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold border ${
                        isLive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isLive ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {isLive ? 'Live' : 'Paused'}
                    </span>
                  </div>

                  {/* Normalized Metadata Pill Row — keeps cards vertically aligned across rows */}
                  <div className="mt-3.5 flex min-h-[26px] flex-wrap items-center gap-1.5">
                    {campaign.amount ? (
                      <span className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        {formatRupees(campaign.amount)} fee
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Fee TBD
                      </span>
                    )}

                    {dateRangeText ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        <CalendarDays size={11} className="text-slate-400" />
                        {dateRangeText}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        <CalendarDays size={11} className="text-slate-400" />
                        Rolling intake
                      </span>
                    )}

                    {campaign.duration && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                        <Clock3 size={10} />
                        {campaign.duration}
                      </span>
                    )}
                  </div>

                  {/* Submissions Telemetry Box pinned to card body bottom */}
                  <div className="mt-auto pt-4">
                    <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5 transition group-hover:border-slate-200 group-hover:bg-slate-50">
                      <div>
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          Submissions
                        </p>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black leading-tight tabular-nums text-[#0F172A]">
                            {subCount}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            {subCount === 1 ? 'applicant' : 'applicants'}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Created
                        </p>
                        <p className="text-[11.5px] font-semibold text-slate-600">
                          {campaign.createdAt ? formatShortDate(campaign.createdAt) : '—'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Pinned Uniform Footer Actions */}
                <div className="mt-3.5 space-y-2 border-t border-slate-100 pt-3.5">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openCampaign(campaign)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-3 text-xs font-bold text-white transition hover:bg-black cursor-pointer"
                    >
                      <Users size={13} />
                      <span>View Students &amp; Offers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyLink(campaign.id)}
                      title="Copy registration link"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-900 hover:bg-slate-50 hover:text-black cursor-pointer"
                    >
                      <Link2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPoster(campaign)}
                      title="Download QR poster"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-900 hover:bg-slate-50 hover:text-black cursor-pointer"
                    >
                      {posterBusyId === campaign.id ? (
                        <Loader2 size={15} className="animate-spin" />
                      ) : (
                        <Download size={15} />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCampaign(campaign)}
                      title="Delete campaign"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openImportModal(campaign)}
                    disabled={subCount === 0}
                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                    title="Import these students into the Student Directory and batch card"
                  >
                    <UserPlus size={13} />
                    <span>Import to Student Directory ({subCount})</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create modal */}
      {createOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-[#0F172A]">New QR Registration</h2>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  One QR per college keeps submissions organised.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  College name *
                </label>
                <input
                  value={createForm.collegeName}
                  onChange={e => setCreateForm(prev => ({ ...prev, collegeName: e.target.value }))}
                  placeholder="e.g. Mahendra College of Engineering"
                  autoFocus
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Poster heading / label
                </label>
                <input
                  value={createForm.label}
                  onChange={e => setCreateForm(prev => ({ ...prev, label: e.target.value }))}
                  placeholder="e.g. Internship Drive 2026"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Internship amount (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={createForm.amount}
                  onChange={e => setCreateForm(prev => ({ ...prev, amount: e.target.value }))}
                  placeholder="e.g. 15000"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
                <p className="mt-1 text-[10.5px] font-medium text-slate-400">
                  Applied as the total internship fee when students from this QR are imported.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    From date (optional)
                  </label>
                  <input
                    type="date"
                    value={createForm.startDate}
                    onChange={e => handleCreateDateChange('startDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    To date (optional)
                  </label>
                  <input
                    type="date"
                    value={createForm.endDate}
                    min={createForm.startDate || undefined}
                    onChange={e => handleCreateDateChange('endDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Duration (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 1 Month, 15 Days, 30 Days"
                  value={createForm.duration}
                  onChange={e => setCreateForm(prev => ({ ...prev, duration: e.target.value }))}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-xl px-4 py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2.5 text-xs font-black text-white transition hover:bg-blue-700 disabled:opacity-60"
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : <QrCode size={14} />}
                {creating ? 'Creating…' : 'Generate QR'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Import to Student List Modal */}
      {importModalCampaign && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700">
                  <UserPlus size={12} />
                  Import to Student List
                </div>
                <h3 className="mt-1 text-lg font-black text-slate-900 truncate">
                  {importModalCampaign.collegeName}
                </h3>
                <p className="text-xs font-semibold text-slate-500">
                  Import {importModalCampaign.submissionCount} student{Number(importModalCampaign.submissionCount) === 1 ? '' : 's'} into ERP cohort & batch card
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportModalCampaign(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmBatchImport} className="mt-5 space-y-4">
              <div>
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  Batch Name / Label (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Batch 1, Dec-Jan Cohort"
                  value={importModalForm.batchLabel}
                  onChange={e =>
                    setImportModalForm(prev => ({ ...prev, batchLabel: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    From Date (optional)
                  </label>
                  <input
                    type="date"
                    value={importModalForm.startDate}
                    onChange={e => handleImportModalDateChange('startDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    To Date (optional)
                  </label>
                  <input
                    type="date"
                    value={importModalForm.endDate}
                    min={importModalForm.startDate || undefined}
                    onChange={e => handleImportModalDateChange('endDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Duration (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1 Month, 15 Days"
                    value={importModalForm.duration}
                    onChange={e =>
                      setImportModalForm(prev => ({ ...prev, duration: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Internship Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 15000"
                    value={importModalForm.amount}
                    onChange={e =>
                      setImportModalForm(prev => ({ ...prev, amount: e.target.value }))
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600">
                Leave batch, dates and duration blank to keep each student's exact submitted details.
                Only the fields you fill in here will be applied on top of their QR submission.
                These students will appear at the top of the Student Directory for <strong>{importModalCampaign.collegeName}</strong>.
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setImportModalCampaign(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importingBatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                  {importingBatch ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
                  {importingBatch ? 'Importing…' : 'Import to Student List'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Student Add Modal */}
      {manualAddOpen && selected && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in">
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 sm:px-6">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-blue-700">
                  <UserPlus size={12} />
                  Manual Student Entry
                </div>
                <h3 className="mt-1 text-lg font-black text-slate-900 truncate">
                  Add Student to {selected.collegeName}
                </h3>
                <p className="text-xs font-semibold text-slate-500">
                  Enter student details to add them directly to this QR / link submission list.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualAddOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X size={18} />
              </button>
            </div>

            {/* Datalists for autocomplete */}
            <datalist id="manual-degree-list">
              {DEGREE_OPTIONS.map(d => (
                <option key={d} value={d} />
              ))}
            </datalist>
            <datalist id="manual-dept-list">
              {SPECIALIZATION_OPTIONS.map(s => (
                <option key={s} value={s} />
              ))}
            </datalist>
            <datalist id="manual-domain-list">
              {STANDARD_DOMAINS.map(dom => (
                <option key={dom} value={dom} />
              ))}
            </datalist>

            {/* Modal Form */}
            <form onSubmit={handleSaveManualStudent} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {/* Row 1: Full Name & Gender */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Rahul Sharma"
                    value={manualForm.fullName}
                    onChange={e => setManualForm(prev => ({ ...prev, fullName: e.target.value }))}
                    autoFocus
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Gender
                  </label>
                  <select
                    value={manualForm.gender}
                    onChange={e => setManualForm(prev => ({ ...prev, gender: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              {/* Row 2: Email & Phone */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="student@example.com"
                    value={manualForm.email}
                    onChange={e => setManualForm(prev => ({ ...prev, email: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Phone / Mobile *
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <select
                      value={manualForm.countryCode}
                      onChange={e => setManualForm(prev => ({ ...prev, countryCode: e.target.value }))}
                      className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-bold text-slate-700 outline-none focus:border-blue-600"
                    >
                      {COUNTRY_CODES.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      required
                      placeholder="9876543210"
                      value={manualForm.phone}
                      onChange={e => setManualForm(prev => ({ ...prev, phone: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>
              </div>

              {/* Row 3: College & Register No */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Register / Roll Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 711521104001"
                    value={manualForm.registerNo}
                    onChange={e => setManualForm(prev => ({ ...prev, registerNo: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    College Name
                  </label>
                  <input
                    type="text"
                    value={manualForm.collegeName}
                    onChange={e => setManualForm(prev => ({ ...prev, collegeName: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              {/* Row 4: Degree & Department */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Degree
                  </label>
                  <input
                    list="manual-degree-list"
                    placeholder="e.g. B.E, B.Tech, BCA"
                    value={manualForm.degree}
                    onChange={e => setManualForm(prev => ({ ...prev, degree: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Department / Specialization
                  </label>
                  <input
                    list="manual-dept-list"
                    placeholder="e.g. Computer Science and Engineering"
                    value={manualForm.department}
                    onChange={e => setManualForm(prev => ({ ...prev, department: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              {/* Row 5: Batch, Domain, Mode */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Academic Batch
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2022 - 2026, Batch 1"
                    value={manualForm.academicBatch}
                    onChange={e => setManualForm(prev => ({ ...prev, academicBatch: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Domain / Track
                  </label>
                  <input
                    list="manual-domain-list"
                    placeholder="e.g. Full Stack Web Development"
                    value={manualForm.domain}
                    onChange={e => setManualForm(prev => ({ ...prev, domain: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Mode
                  </label>
                  <select
                    value={manualForm.mode}
                    onChange={e => setManualForm(prev => ({ ...prev, mode: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  >
                    {MODES.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 6: Dates, Duration, Amount */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={manualForm.startDate}
                    onChange={e => handleManualDateChange('startDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={manualForm.endDate}
                    min={manualForm.startDate || undefined}
                    onChange={e => handleManualDateChange('endDate', e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Duration
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 1 Month, 30 Days"
                    value={manualForm.duration}
                    onChange={e => setManualForm(prev => ({ ...prev, duration: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Internship Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 15000"
                    value={manualForm.amount}
                    onChange={e => setManualForm(prev => ({ ...prev, amount: e.target.value }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setManualAddOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManual}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingManual ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                  {savingManual ? 'Saving…' : 'Add Student to List'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Campaign drawer */}
      {selected && (
        <div className="fixed inset-0 z-[110] flex justify-end bg-black/40 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-3xl flex-col overflow-hidden bg-[#F8FAFC] shadow-2xl">
            {/* Drawer header */}
            <div className="border-b border-[#E2E8F0] bg-white px-4 py-3.5 sm:px-6 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  {detail && (
                    <button
                      type="button"
                      onClick={() => {
                        setDetail(null);
                        setEditing(false);
                        setEditForm(null);
                      }}
                      className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                      title="Back to submissions"
                    >
                      <ArrowLeft size={15} />
                    </button>
                  )}
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-black text-[#0F172A]">
                      {detail ? detail.fullName : selected.collegeName}
                    </h2>
                    <p className="truncate text-[11.5px] font-semibold text-slate-500">
                      {detail
                        ? ([detail.domain, detail.academicBatch].filter(Boolean).join(' · ') || detail.collegeName)
                        : `${selected.label || 'Internship Registration'} · ${Math.max(Number(selected.submissionCount) || 0, submissions.length)} submissions${selected.amount ? ` · ${formatRupees(selected.amount)} fee` : ''}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeCampaign}
                  className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
                  aria-label="Close drawer"
                >
                  <X size={18} />
                </button>
              </div>

              {!detail && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={openManualAddModal}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-black px-3 text-[11.5px] font-bold text-white transition hover:bg-slate-800 cursor-pointer"
                    title="Add a student manually to this list"
                  >
                    <Plus size={13} />
                    <span>Add Student</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openOfferLetterModal(undefined)}
                    disabled={submissions.length === 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-[11.5px] font-bold text-white transition hover:bg-indigo-700 disabled:opacity-45 cursor-pointer"
                    title="Send offer letters via Zoho Mail to all members in this QR code"
                  >
                    <Send size={12} />
                    <span>Send Offer Letters</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      setImportingAllId(selected.id);
                      try {
                        await importSubmissions(submissions, selected.amount, selected.collegeName);
                        await loadCampaigns();
                      } catch {
                        toast.error('Could not import the students from this QR campaign');
                      } finally {
                        setImportingAllId('');
                      }
                    }}
                    disabled={importingAllId === selected.id || submissions.length === 0}
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[11.5px] font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-45 cursor-pointer"
                  >
                    {importingAllId === selected.id ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <UserPlus size={12} />
                    )}
                    <span>
                      {submissions.length > 0 && submissions.every(sub => sub.imported)
                        ? 'Sync All to ERP'
                        : 'Import All'}
                    </span>
                  </button>
                  <div className="flex-1" />
                  <button
                    type="button"
                    onClick={() => handleCopyLink(selected.id)}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-600 transition hover:border-slate-900 hover:text-black cursor-pointer"
                  >
                    <Copy size={12} />
                    <span>Copy Link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPoster(selected)}
                    className="inline-flex h-8 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition hover:border-slate-900 hover:text-black cursor-pointer"
                  >
                    {posterBusyId === selected.id ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <Download size={12} />
                    )}
                    <span>Poster</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto">
              {detail ? (
                <SubmissionDetail
                  submission={detail}
                  campaignAmount={selected?.amount}
                  editing={editing}
                  editForm={editForm}
                  saving={savingEdit}
                  importing={importingId === detail.id}
                  onChange={patch =>
                    setEditForm(prev => (prev ? { ...prev, ...patch } : prev))
                  }
                  onStartEdit={() => startEdit(detail)}
                  onCancelEdit={() => {
                    setEditing(false);
                    setEditForm(null);
                  }}
                  onSave={handleSaveEdit}
                  onImport={() => handleImport(detail)}
                  onSendOfferLetter={() => openOfferLetterModal([detail.id])}
                  onDelete={() => handleDeleteSubmission(detail)}
                />
              ) : (
                <div className="space-y-4 p-4 sm:p-6">
                  {/* QR preview */}
                  <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-start">
                    <div className="flex h-40 w-40 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white p-2">
                      {qrLoading ? (
                        <Loader2 size={26} className="animate-spin text-blue-500" />
                      ) : qrDataUrl ? (
                        <img src={qrDataUrl} alt="QR code" className="h-full w-full object-contain" />
                      ) : (
                        <QrCode size={40} className="text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 text-center sm:text-left">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        Public registration link
                      </p>
                      <p className="mt-1 break-all text-xs font-semibold text-blue-700">
                        {getQrFormUrl(selected.id)}
                      </p>
                      <p className="mt-2 text-[11.5px] font-medium leading-relaxed text-slate-500">
                        Print the poster or share this link on WhatsApp. Every submission is captured
                        live and counted on this page.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(selected.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-1.5 text-[11.5px] font-bold text-blue-700 ring-1 ring-blue-100 transition hover:bg-blue-100"
                        >
                          <Copy size={13} /> Copy link
                        </button>
                        <a
                          href={getQrFormUrl(selected.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-[11.5px] font-bold text-slate-600 transition hover:bg-slate-50"
                        >
                          <ExternalLink size={13} /> Open form
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Search and Add Student Button */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-[200px] flex-1">
                      <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                      <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Search name, email, register number…"
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-xs font-semibold text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      />
                    </div>
                    <span className="rounded-lg bg-white px-2.5 py-2 text-[11px] font-black text-slate-500 ring-1 ring-slate-200">
                      {filteredSubmissions.length}
                    </span>
                    <button
                      type="button"
                      onClick={openManualAddModal}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0066FF] px-3.5 py-2.5 text-xs font-black text-white shadow-sm shadow-blue-600/20 transition hover:bg-blue-700"
                    >
                      <Plus size={14} /> Add Student Manually
                    </button>
                  </div>

                  {/* Submissions */}
                  {loadingSubs ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
                      <Loader2 size={24} className="animate-spin text-blue-500" />
                      <p className="mt-2 text-xs font-semibold text-slate-500">Loading submissions…</p>
                    </div>
                  ) : filteredSubmissions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
                      <Users size={30} className="mx-auto text-slate-300" />
                      <h3 className="mt-3 text-sm font-black text-slate-800">
                        {submissions.length === 0 ? 'No submissions yet' : 'No matching students'}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {submissions.length === 0
                          ? 'Share the QR or link with students, or add student details manually.'
                          : 'Try a different name, email, or register number.'}
                      </p>
                      <button
                        type="button"
                        onClick={openManualAddModal}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0066FF] px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-blue-700"
                      >
                        <Plus size={14} /> Add Student Manually
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {(() => {
                          const pendingCount = submissions.filter(s => !s.imported).length;
                          if (pendingCount > 0) {
                            return (
                              <button
                                type="button"
                                onClick={async () => {
                                  setImportingAllId(selected.id);
                                  try {
                                    await importSubmissions(submissions, selected.amount, selected.collegeName);
                                    await loadCampaigns();
                                  } catch {
                                    toast.error('Could not import the students from this QR campaign');
                                  } finally {
                                    setImportingAllId('');
                                  }
                                }}
                                disabled={importingAllId === selected.id}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-black text-white transition hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {importingAllId === selected.id ? (
                                  <Loader2 size={15} className="animate-spin" />
                                ) : (
                                  <UserPlus size={15} />
                                )}
                                Import all {pendingCount} pending into registry
                              </button>
                            );
                          }
                          return null;
                        })()}
                        {(() => {
                          const sentCount = submissions.filter(s => s.offerLetterSent).length;
                          const unsentCount = submissions.length - sentCount;
                          return (
                            <button
                              type="button"
                              onClick={() => openOfferLetterModal(undefined)}
                              className={`inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-black text-white shadow-sm transition hover:bg-indigo-700 ${
                                submissions.every(s => s.imported) ? 'sm:col-span-2' : ''
                              }`}
                            >
                              <Send size={15} />
                              {sentCount > 0 && unsentCount > 0
                                ? `Send Offer Letter to All (${unsentCount} pending · ${sentCount} sent)`
                                : sentCount === submissions.length
                                  ? `Resend Offer Letter to All (${submissions.length})`
                                  : `Send Offer Letter to All (${submissions.length})`}
                            </button>
                          );
                        })()}
                      </div>
                      {filteredSubmissions.map(sub => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => setDetail(sub)}
                          className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xs transition hover:border-blue-200 hover:bg-blue-50/30"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-sm font-black text-white">
                            {sub.fullName.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-[13px] font-black text-slate-900">{sub.fullName}</p>
                              {sub.imported && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-100">
                                  <Check size={9} /> Imported
                                </span>
                              )}
                              {sub.offerLetterSent && (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wide text-indigo-700 ring-1 ring-indigo-100">
                                  <Mail size={9} /> Offer Sent
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11.5px] font-semibold text-slate-500">
                              {[sub.domain, sub.academicBatch, sub.registerNo].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                          <div className="hidden shrink-0 text-right sm:block">
                            <p className="text-[11px] font-bold text-slate-400">
                              {sub.submittedAt ? new Date(sub.submittedAt).toLocaleDateString() : ''}
                            </p>
                            <p className="text-[10.5px] font-semibold text-slate-400">{sub.mode}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Send Offer Letters Modal */}
      {selected && (
        <SendQrOfferLettersModal
          isOpen={offerModalOpen}
          onClose={() => {
            setOfferModalOpen(false);
            setOfferModalIds(undefined);
          }}
          campaign={selected}
          submissions={submissions}
          initialSelectedIds={offerModalIds}
          onSubmissionUpdated={handleOfferSubmissionUpdated}
          onSyncComplete={() => {
            void loadCampaigns();
          }}
        />
      )}
    </div>
  );
}

function StatCard({
  label,
  caption,
  value,
  tone
}: {
  label: string;
  caption?: string;
  value: number;
  tone: 'slate' | 'blue' | 'emerald' | 'amber';
}) {
  const dotClass = {
    slate: 'bg-neutral-400',
    blue: 'bg-neutral-900',
    emerald: 'bg-emerald-500',
    amber: 'bg-amber-500'
  }[tone];

  return (
    <div className="rounded-xl border border-neutral-200/80 bg-white px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          {label}
        </span>
        <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      </div>
      <div className="mt-2 font-heading text-2xl font-semibold tabular-nums tracking-tight text-neutral-950">
        {value}
      </div>
      {caption && (
        <p className="mt-1 truncate text-[11.5px] font-normal text-neutral-500">{caption}</p>
      )}
    </div>
  );
}

function SubmissionDetail({
  submission,
  campaignAmount,
  editing,
  editForm,
  saving,
  importing,
  onChange,
  onStartEdit,
  onCancelEdit,
  onSave,
  onImport,
  onSendOfferLetter,
  onDelete
}: {
  submission: QrSubmission;
  campaignAmount?: number;
  editing: boolean;
  editForm: QrSubmission | null;
  saving: boolean;
  importing: boolean;
  onChange: (patch: Partial<QrSubmission>) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onImport: () => void;
  onSendOfferLetter: () => void;
  onDelete: () => void;
}) {
  const fieldClass =
    'w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100';

  if (editing && editForm) {
    return (
      <div className="space-y-4 p-4 sm:p-6">
        <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
          <p className="flex items-center gap-2 text-xs font-bold text-blue-900">
            <Edit2 size={14} /> Editing student details — changes update the ERP record too.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <EditField label="Full name">
            <input
              value={editForm.fullName}
              onChange={e => onChange({ fullName: e.target.value })}
              onBlur={e => onChange({ fullName: formatStudentName(e.target.value) })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Gender">
            <select
              value={editForm.gender}
              onChange={e => onChange({ gender: e.target.value })}
              className={fieldClass}
            >
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
              <option>Prefer not to say</option>
            </select>
          </EditField>
          <EditField label="Email">
            <input
              type="email"
              value={editForm.email}
              onChange={e => onChange({ email: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Phone">
            <input
              value={editForm.phone}
              onChange={e => onChange({ phone: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="College">
            <input
              value={editForm.collegeName}
              onChange={e => onChange({ collegeName: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Register / Roll number">
            <input
              value={editForm.registerNo}
              onChange={e => onChange({ registerNo: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Degree">
            <input
              value={editForm.degree}
              onChange={e => onChange({ degree: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Department">
            <input
              value={editForm.department}
              onChange={e => onChange({ department: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Academic batch">
            <input
              value={editForm.academicBatch}
              onChange={e => onChange({ academicBatch: e.target.value })}
              placeholder="2022 - 2026"
              className={fieldClass}
            />
          </EditField>
          <EditField label="Internship domain">
            <input
              value={editForm.domain}
              onChange={e => onChange({ domain: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Start date">
            <input
              type="date"
              value={editForm.startDate}
              onChange={e => onChange({ startDate: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="End date">
            <input
              type="date"
              min={editForm.startDate || undefined}
              value={editForm.endDate}
              onChange={e => onChange({ endDate: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Duration">
            <input
              value={editForm.duration}
              onChange={e => onChange({ duration: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Mode">
            <input
              value={editForm.mode}
              onChange={e => onChange({ mode: e.target.value })}
              className={fieldClass}
            />
          </EditField>
          <EditField label="Attendance %">
            <input
              type="number"
              min={0}
              max={100}
              value={editForm.attendancePct}
              onChange={e => onChange({ attendancePct: Number(e.target.value) })}
              className={fieldClass}
            />
          </EditField>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onCancelEdit}
            className="rounded-lg px-3.5 py-2 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-black text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      {/* Import state */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-lg font-black text-white">
              {submission.fullName.slice(0, 1).toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-black text-slate-900">{submission.fullName}</p>
              <p className="text-[11.5px] font-semibold text-slate-500">
                Applied {submission.submittedAt ? new Date(submission.submittedAt).toLocaleString() : '—'}
              </p>
            </div>
          </div>
          <span
            className={`inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
              submission.imported
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100'
                : 'bg-amber-50 text-amber-700 ring-1 ring-amber-100'
            }`}
          >
            {submission.imported ? <Check size={11} /> : <AlertTriangle size={11} />}
            {submission.imported ? 'In student registry' : 'Not imported yet'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onImport}
            disabled={importing}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-black text-white transition disabled:opacity-60 ${
              submission.imported
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-[#0066FF] hover:bg-blue-700'
            }`}
          >
            {importing ? <Loader2 size={13} className="animate-spin" /> : <UserPlus size={13} />}
            {importing
              ? 'Syncing…'
              : submission.imported
                ? 'Re-sync to ERP'
                : 'Import to students'}
          </button>
          <button
            type="button"
            onClick={onSendOfferLetter}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-black text-white transition hover:bg-indigo-700"
          >
            <Send size={13} />
            {submission.offerLetterSent ? 'Resend Offer Letter' : 'Send Offer Letter'}
          </button>
          <button
            type="button"
            onClick={onStartEdit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
          >
            <Edit2 size={13} /> Edit details
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 size={13} /> Delete
          </button>
        </div>
      </div>

      {/* Details */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Student information
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <DetailRow icon={<Mail size={13} />} label="Email" value={submission.email} />
          <DetailRow icon={<Phone size={13} />} label="Phone" value={submission.phone} />
          <DetailRow icon={<GraduationCap size={13} />} label="College" value={submission.collegeName} />
          <DetailRow icon={<GraduationCap size={13} />} label="Degree" value={submission.degree} />
          <DetailRow label="Department" value={submission.department} />
          <DetailRow label="Academic batch" value={submission.academicBatch} />
          <DetailRow label="Register no." value={submission.registerNo} />
          <DetailRow label="Gender" value={submission.gender} />
        </div>

        <h3 className="mt-5 border-t border-slate-100 pt-4 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Internship details
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          <DetailRow label="Domain" value={submission.domain} />
          <DetailRow label="Mode" value={submission.mode} />
          <DetailRow label="Start date" value={submission.startDate} />
          <DetailRow label="End date" value={submission.endDate} />
          <DetailRow label="Duration" value={submission.duration} />
          <DetailRow label="Attendance" value={`${submission.attendancePct}%`} />
          <DetailRow label="Internship fee" value={formatRupees(submission.amount ?? campaignAmount) || 'Not set'} />
          <DetailRow label="Student ID" value={submission.studentId || 'Assigned on import'} />
          <DetailRow
            label="Offer letter"
            value={
              submission.offerLetterSent
                ? `Sent${submission.offerNo ? ` (${submission.offerNo})` : ''}`
                : 'Not sent'
            }
          />
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  icon,
  label,
  value
}: {
  icon?: React.ReactNode;
  label: string;
  value?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-slate-400">
        {icon}
        {label}
      </span>
      <span className="max-w-[62%] break-words text-right text-[12.5px] font-bold text-slate-800">
        {value || '—'}
      </span>
    </div>
  );
}

function EditField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
        {label}
      </label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
