import React, { Suspense, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  CreditCard,
  Download,
  Edit2,
  ExternalLink,
  FileArchive,
  FileText,
  GraduationCap,
  HelpCircle,
  Loader2,
  Mail,
  Phone,
  Plus,
  QrCode,
  Save,
  SkipForward,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  createClientInDb,
  createStaffInDb,
  getStaffFromDb,
  getStudentsFromDb,
  updateClientInDb,
  updateStaffInDb,
  updateStudentInDb,
} from '@/lib/api';
import {
  recordServiceRevenueApi,
  recordStudentPaymentApi,
  updateStudentAssignedFeeApi,
} from '@/lib/financeApi';
import {
  parseCurrencyNumber,
  saveStoredClients,
  saveStoredStudents,
  toggleStudentCertificateHold,
  updateStudentInRegistry,
} from '@/lib/certificateStore';
import {
  STANDARD_DOMAINS,
  getStandardDomainValue,
  needsCustomDomain,
} from '@/constants/internshipDomains';
import { useAllThreeCertificatesDownload } from '@/components/certificates/useAllThreeCertificatesDownload';
import { getStudentDueAmount } from '@/lib/studentSorting';
import { calculateWorkingDays } from '@/lib/attendanceWorkingDays';
import { formatStudentName } from '@/lib/nameFormatter';
import {
  STUDENT_PASTE_FIELDS,
  STUDENT_PASTE_TEMPLATE,
  STUDENT_PASTE_SAMPLE,
  type StudentPasteFieldDef,
  formatParsedFieldValue,
  parseStudentPasteText,
} from '@/lib/studentPasteParser';
import { STATUS_FIELD_META, useAdminErp } from './AdminErpContext';
import { escapeHtml, openPrintableHtmlWindow, printStudentFeeReceipt } from './csvExport';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

const CertificateGeneratorDrawer = lazyWithRetry(() =>
  import('@/components/dashboard/CertificateGeneratorDrawer').then((m) => ({
    default: m.CertificateGeneratorDrawer,
  }))
);

export default function AdminRightDrawer() {
  const {
    rightPanel,
    setRightPanel,
    students,
    setStudents,
    crmClients,
    setCrmClients,
    staffMembers,
    setStaffMembers,
    paymentsList,
    setPaymentsList,
    editStudentForm,
    setEditStudentForm,
    staffForm,
    setStaffForm,
    getPopulatedStaffForm,
    clientForm,
    setClientForm,
    paymentForm,
    setPaymentForm,
    newStudentForm,
    setNewStudentForm,
    stepperStep,
    setStepperStep,
    handleEnrollStudent,
    handleUpdateCompletionStatus,
    handleUpdateInternshipTrack,
    copyToClipboard,
  } = useAdminErp();

  const [dossierTab, setDossierTab] = useState<'overview' | 'credentials' | 'finance'>('overview');
  const [pastePanelOpen, setPastePanelOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const [showFormatKeys, setShowFormatKeys] = useState(false);
  const [missingQueue, setMissingQueue] = useState<StudentPasteFieldDef[]>([]);
  const [missingIndex, setMissingIndex] = useState(0);
  const [missingDraft, setMissingDraft] = useState('');
  const [pasteSummary, setPasteSummary] = useState<{ filled: number; skipped: number } | null>(null);
  const { exportingStudentId, downloadAllThreeForStudent, AllThreeExportHost } =
    useAllThreeCertificatesDownload();

  const resetPasteWizard = () => {
    setPastePanelOpen(false);
    setPasteRawText('');
    setShowFormatKeys(false);
    setMissingQueue([]);
    setMissingIndex(0);
    setMissingDraft('');
    setPasteSummary(null);
  };

  useEffect(() => {
    if (!rightPanel.isOpen || rightPanel.type !== 'add-student') {
      resetPasteWizard();
    }
  }, [rightPanel.isOpen, rightPanel.type]);

  if (!rightPanel.isOpen) return null;

  const applyPastedStudentText = (raw: string): boolean => {
    const parsed = parseStudentPasteText(raw);
    if (parsed.matchedLineCount === 0) {
      return false;
    }

    setNewStudentForm(parsed.values);
    setStepperStep(1);
    setPastePanelOpen(false);
    setPasteRawText(raw);

    if (parsed.missingFields.length > 0) {
      setMissingQueue(parsed.missingFields);
      setMissingIndex(0);
      setMissingDraft('');
      setPasteSummary({ filled: parsed.matchedFields.length, skipped: 0 });
      toast.info(
        `Loaded ${parsed.matchedFields.length} fields. ${parsed.missingFields.length} field${parsed.missingFields.length > 1 ? 's' : ''} missing — fill or Skip Now.`
      );
    } else {
      setMissingQueue([]);
      setMissingIndex(0);
      setMissingDraft('');
      setPasteSummary({ filled: parsed.matchedFields.length, skipped: 0 });
      toast.success(`All ${parsed.matchedFields.length} student details pasted cleanly!`);
    }
    return true;
  };

  const handlePasteButtonClick = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const clipText = await navigator.clipboard.readText();
        if (clipText && applyPastedStudentText(clipText)) {
          return;
        }
        if (clipText && clipText.trim()) {
          setPasteRawText(clipText);
        }
      }
    } catch {
      /* clipboard read blocked or denied — open inline paste box */
    }
    setPastePanelOpen((prev) => !prev);
  };

  const advanceMissingQueue = (savedValue: string | null) => {
    const currentField = missingQueue[missingIndex];
    if (!currentField) return;

    const nextFilled =
      savedValue !== null
        ? (pasteSummary?.filled || 0) + 1
        : pasteSummary?.filled || 0;
    const nextSkipped =
      savedValue === null
        ? (pasteSummary?.skipped || 0) + 1
        : pasteSummary?.skipped || 0;

    setNewStudentForm((prev: any) => ({
      ...prev,
      [currentField.key]: savedValue !== null ? savedValue : '',
    }));

    const nextIdx = missingIndex + 1;
    if (nextIdx >= missingQueue.length) {
      setMissingQueue([]);
      setMissingIndex(0);
      setMissingDraft('');
      setPasteSummary({ filled: nextFilled, skipped: nextSkipped });
      setStepperStep(1);
      toast.success(
        `Student details ready (${nextFilled} filled, ${nextSkipped} left empty to edit).`
      );
    } else {
      setMissingIndex(nextIdx);
      setMissingDraft('');
      setPasteSummary({ filled: nextFilled, skipped: nextSkipped });
    }
  };

  const handleSaveMissingField = () => {
    const currentField = missingQueue[missingIndex];
    if (!currentField) return;
    const formatted = formatParsedFieldValue(currentField.key, missingDraft);
    if (!formatted) {
      toast.error(`Enter ${currentField.label} or click Skip Now to leave it empty.`);
      return;
    }
    advanceMissingQueue(formatted);
  };

  const handleSkipMissingField = () => {
    advanceMissingQueue(null);
  };

  const handleSkipAllMissingFields = () => {
    const remaining = missingQueue.slice(missingIndex);
    setNewStudentForm((prev: any) => {
      const updated = { ...prev };
      for (const field of remaining) {
        updated[field.key] = '';
      }
      return updated;
    });
    const skippedCount = (pasteSummary?.skipped || 0) + remaining.length;
    const filledCount = pasteSummary?.filled || 0;
    setMissingQueue([]);
    setMissingIndex(0);
    setMissingDraft('');
    setPasteSummary({ filled: filledCount, skipped: skippedCount });
    setStepperStep(1);
    toast.info(`Left ${remaining.length} missed fields empty — you can edit them anytime.`);
  };

  const closeDrawer = () => {
    resetPasteWizard();
    setRightPanel({ isOpen: false, type: null, title: '' });
  };

  const isStudio =
    rightPanel.type === 'certificate-generator' ||
    rightPanel.type === 'offer-letter-generator' ||
    rightPanel.type === 'attendance-generator';

  const isWide =
    rightPanel.type === 'view-staff' ||
    rightPanel.type === 'edit-staff' ||
    rightPanel.type === 'add-staff';

  const handleQrUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('QR scanner image must be less than 5MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setStaffForm((prev: any) => ({
        ...prev,
        scanner_image: String(ev.target?.result || ''),
      }));
      toast.success('Scanner QR code loaded!');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      onClick={closeDrawer}
      className="fixed inset-0 z-50 flex justify-end bg-neutral-950/35 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
    >
      {AllThreeExportHost}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          isStudio
            ? 'sm:w-[720px] md:w-[65%] lg:w-[58%] xl:w-[50%]'
            : isWide
            ? 'sm:w-[520px] md:w-[46%] lg:w-[40%]'
            : 'sm:w-[440px] md:w-[38%] lg:w-[32%]'
        } h-full bg-white border-l border-neutral-200 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200 select-text`}
      >
        {isStudio ? (
          <Suspense
            fallback={
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-8 text-xs text-neutral-500">
                <Loader2 size={20} className="animate-spin text-neutral-900" />
                <span>Loading document studio...</span>
              </div>
            }
          >
            <CertificateGeneratorDrawer
              initialStudent={rightPanel.data}
              mode={
                rightPanel.mode ||
                (rightPanel.type === 'offer-letter-generator'
                  ? 'offer-letter'
                  : rightPanel.type === 'attendance-generator'
                  ? 'attendance'
                  : 'certificate')
              }
              certVariant={rightPanel.certVariant}
              onClose={closeDrawer}
              onStudentUpdated={(st) => {
                setStudents((prev) =>
                  prev.map((s) => (s.id === st.id ? { ...s, ...st } : s))
                );
              }}
            />
          </Suspense>
        ) : (
          <>
            {/* Drawer Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-neutral-200/80 bg-white px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5 pr-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-neutral-200/80 bg-neutral-50 text-neutral-800">
                  {rightPanel.type === 'course-edit' ? (
                    <BookOpen size={14} />
                  ) : rightPanel.type === 'internship-edit' ? (
                    <Briefcase size={14} />
                  ) : rightPanel.type === 'crm-item' ||
                    rightPanel.type === 'add-client' ||
                    rightPanel.type === 'edit-client' ? (
                    <Building2 size={14} />
                  ) : rightPanel.type === 'add-payment' ? (
                    <CreditCard size={14} />
                  ) : rightPanel.type === 'view-staff' ||
                    rightPanel.type === 'edit-staff' ||
                    rightPanel.type === 'add-staff' ? (
                    <Users size={14} />
                  ) : (
                    <GraduationCap size={14} />
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-heading text-sm font-semibold text-neutral-950">
                    {rightPanel.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-950 cursor-pointer"
                aria-label="Close drawer"
              >
                <X size={15} />
              </button>
            </div>

            {/* Drawer Scroll Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* STUDENT DOSSIER */}
              {rightPanel.type === 'student-report' && rightPanel.data && (() => {
                const st = rightPanel.data;
                const due = getStudentDueAmount(st);
                return (
                  <div className="space-y-4">
                    <div className="space-y-1.5 rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-heading text-base font-semibold text-neutral-950">{st.name || st.studentName || 'Candidate'}</h3>
                          <p className="font-mono text-[11px] text-neutral-500">
                            {st.registerNumber || st.registerNo || st.id}
                          </p>
                        </div>
                        <span className="rounded-full bg-neutral-950 px-2.5 py-0.5 text-[11px] font-medium text-white">
                          {st.status || 'Active'}
                        </span>
                      </div>
                      <div className="font-medium text-neutral-800">{st.college}</div>
                      <div className="text-neutral-500">{st.domain || st.course}</div>
                    </div>

                    <div className="inline-flex w-full gap-1 rounded-lg border border-neutral-200/80 bg-neutral-100 p-0.5">
                      {(
                        [
                          { id: 'overview', label: 'Profile' },
                          { id: 'credentials', label: 'Credentials' },
                          { id: 'finance', label: 'Fee Ledger' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setDossierTab(t.id)}
                          className={`flex-1 rounded-md py-1.5 text-xs transition cursor-pointer ${
                            dossierTab === t.id
                              ? 'bg-white font-medium text-neutral-950 shadow-2xs'
                              : 'text-neutral-500 hover:text-neutral-950'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {dossierTab === 'overview' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-xl border border-neutral-200/80 bg-white p-3">
                            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                              Attendance
                            </div>
                            <div className="mt-1 font-heading text-xl font-semibold tabular-nums text-emerald-700">
                              {st.attendance ?? 95}%
                            </div>
                          </div>
                          <div className="rounded-xl border border-neutral-200/80 bg-white p-3">
                            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                              Score
                            </div>
                            <div className="mt-1 font-heading text-xl font-semibold tabular-nums text-neutral-950">
                              {st.score ?? 95} / 100
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2 rounded-xl border border-neutral-200/80 bg-white p-3.5 text-neutral-700">
                          <div className="flex items-center gap-2">
                            <Mail size={13} className="text-neutral-400" />
                            <span>{st.email || '—'}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Phone size={13} className="text-neutral-400" />
                            <span>{st.phone || '—'}</span>
                          </div>
                          <div className="tabular-nums">
                            <span className="font-medium text-neutral-900">Schedule:</span> {st.startDate || '2026-09-14'} →{' '}
                            {st.endDate || '2026-10-14'} ({st.duration || '30 Days'})
                          </div>
                          <div>
                            <span className="font-medium text-neutral-900">Degree:</span> {st.degree || '—'} ({st.gradYear || '2027'})
                          </div>
                          <div>
                            <span className="font-medium text-neutral-900">Department:</span> {st.department || '—'}
                          </div>
                          <div>
                            <span className="font-medium text-neutral-900">Batch:</span> {st.academicBatch || st.batch || '—'}
                          </div>
                          <div>
                            <span className="font-medium text-neutral-900">Gender:</span> {st.gender || '—'}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setEditStudentForm({ ...st });
                            setRightPanel({
                              isOpen: true,
                              type: 'edit-student',
                              title: `Edit Student: ${st.name}`,
                              data: st,
                            });
                          }}
                          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white font-medium text-neutral-900 transition hover:bg-neutral-50 cursor-pointer"
                        >
                          <Edit2 size={13} />
                          <span>Edit Profile &amp; Schedule</span>
                        </button>
                      </div>
                    )}

                    {dossierTab === 'credentials' && (
                      <div className="space-y-3">
                        <div className="space-y-2 rounded-xl border border-neutral-200/80 bg-white p-3.5">
                          <div className="flex items-center justify-between">
                            <span className="text-neutral-500">Offer No</span>
                            <span className="font-mono font-medium text-neutral-950">
                              {st.offerNo || '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-neutral-500">Certificate ID</span>
                            <span className="font-mono font-medium text-neutral-950">
                              {st.certId || '—'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-neutral-500">Attendance Cert</span>
                            <span className="font-mono font-medium text-neutral-950">
                              {st.attendanceCertId || '—'}
                            </span>
                          </div>
                        </div>

                        {(
                          [
                            'offer-letters',
                            'cert-course',
                            'cert-internship',
                            'cert-attendance',
                            'cert-project',
                          ] as const
                        ).map((key) => {
                          const meta = STATUS_FIELD_META[key];
                          return (
                            <div
                              key={key}
                              className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200/80 px-3 py-2"
                            >
                              <span className="font-medium text-neutral-800">{meta.label}</span>
                              <select
                                value={st[meta.field] || 'not_started'}
                                onChange={(e) =>
                                  handleUpdateCompletionStatus(st.id, meta.field, e.target.value)
                                }
                                className="h-7 rounded-md border border-neutral-200 bg-white px-2 text-[11px] font-medium text-neutral-800"
                              >
                                {meta.options.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        })}

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            disabled={exportingStudentId === st.id}
                            onClick={() => downloadAllThreeForStudent(st)}
                            className="flex h-9 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white font-medium text-neutral-900 hover:bg-neutral-50 cursor-pointer"
                          >
                            <FileArchive size={13} />
                            <span>{exportingStudentId === st.id ? 'Zipping...' : 'All 4 ZIP'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRightPanel({
                                isOpen: true,
                                type: 'certificate-generator',
                                mode: 'certificate',
                                certVariant: 'internship',
                                title: `Certificate Studio: ${st.name}`,
                                data: st,
                              })
                            }
                            className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-neutral-950 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                          >
                            <Award size={13} />
                            <span>Open Studio</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {dossierTab === 'finance' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-2">
                          <div className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-3">
                            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                              Total
                            </div>
                            <div className="mt-1 font-heading font-semibold tabular-nums text-neutral-950">{st.feeTotal || 'TBD'}</div>
                          </div>
                          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-emerald-700">
                              Paid
                            </div>
                            <div className="mt-1 font-heading font-semibold tabular-nums text-emerald-800">{st.feePaid || '₹0'}</div>
                          </div>
                          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                            <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-amber-700">
                              Due
                            </div>
                            <div className="mt-1 font-heading font-semibold tabular-nums text-amber-800">
                              ₹{due.toLocaleString('en-IN')}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            printStudentFeeReceipt({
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
                            })
                          }
                          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-neutral-950 font-medium text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          <FileText size={13} />
                          <span>Print Fee Receipt</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* COURSE INSPECTOR */}
              {rightPanel.type === 'course-edit' && rightPanel.data && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <span className="px-2 py-0.5 rounded bg-black text-white text-[10.5px] font-bold uppercase">
                      {rightPanel.data.category}
                    </span>
                    <h3 className="text-base font-black text-slate-900">{rightPanel.data.title}</h3>
                    <p className="text-slate-600">
                      Instructor: <strong>{rightPanel.data.instructor}</strong> •{' '}
                      {rightPanel.data.duration} ({rightPanel.data.modules} modules)
                    </p>
                  </div>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        openPrintableHtmlWindow(
                          `${rightPanel.data.title} — Syllabus Charter`,
                          `<div class="doc-header"><div><div class="brand">ATIDETO ACADEMY</div><div class="sub">Official Technical Course Charter</div></div><div class="meta">${escapeHtml(
                            rightPanel.data.duration
                          )}</div></div><h2>${escapeHtml(
                            rightPanel.data.title
                          )}</h2><p><strong>Instructor:</strong> ${escapeHtml(
                            rightPanel.data.instructor
                          )}</p><p><strong>Stack:</strong> ${escapeHtml(
                            (rightPanel.data.tools || []).join(', ')
                          )}</p>`
                        );
                      }}
                      className="w-full py-2.5 rounded-xl bg-black hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download size={13} />
                      <span>Export Syllabus Charter (PDF / Print)</span>
                    </button>
                    <a
                      href="/courses"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 font-bold flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink size={13} />
                      <span>Open Public Courses Page</span>
                    </a>
                  </div>
                </div>
              )}

              {/* INTERNSHIP TRACK EDITOR */}
              {rightPanel.type === 'internship-edit' && rightPanel.data && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleUpdateInternshipTrack(rightPanel.data.id, rightPanel.data);
                    closeDrawer();
                  }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Track Title
                    </label>
                    <input
                      type="text"
                      value={rightPanel.data.title || ''}
                      onChange={(e) =>
                        setRightPanel((prev) => ({
                          ...prev,
                          data: { ...prev.data, title: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold uppercase text-slate-500">
                        Duration
                      </label>
                      <input
                        type="text"
                        value={rightPanel.data.duration || ''}
                        onChange={(e) =>
                          setRightPanel((prev) => ({
                            ...prev,
                            data: { ...prev.data, duration: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold uppercase text-slate-500">
                        Status
                      </label>
                      <select
                        value={rightPanel.data.status || 'Active'}
                        onChange={(e) =>
                          setRightPanel((prev) => ({
                            ...prev,
                            data: { ...prev.data, status: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                      >
                        {['Active', 'Enrolling', 'Upcoming', 'Completed', 'On Hold', 'Archived'].map(
                          (s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Lead Mentor
                    </label>
                    <input
                      type="text"
                      value={rightPanel.data.mentor || ''}
                      onChange={(e) =>
                        setRightPanel((prev) => ({
                          ...prev,
                          data: { ...prev.data, mentor: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Curriculum Summary
                    </label>
                    <textarea
                      rows={3}
                      value={rightPanel.data.description || ''}
                      onChange={(e) =>
                        setRightPanel((prev) => ({
                          ...prev,
                          data: { ...prev.data, description: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-black hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>Save Track Specification</span>
                  </button>
                </form>
              )}

              {/* CRM ITEM DOSSIER */}
              {rightPanel.type === 'crm-item' && rightPanel.data && (
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div className="text-[11px] font-mono text-slate-500">{rightPanel.data.id}</div>
                    <h3 className="text-base font-black text-slate-900">{rightPanel.data.name}</h3>
                    <p className="text-slate-600">{rightPanel.data.project}</p>
                    <div className="pt-2 border-t border-slate-200 flex justify-between">
                      <span>Contract: <strong>{rightPanel.data.contractValue}</strong></span>
                      <span className="text-emerald-700 font-bold">
                        Received: {rightPanel.data.amountPaid}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      openPrintableHtmlWindow(
                        `${rightPanel.data.name} — Client Contract Charter`,
                        `<div class="doc-header"><div><div class="brand">ATIDETO TECHNOLOGIES</div><div class="sub">Corporate Engagement Dossier</div></div><div class="meta">${escapeHtml(
                          rightPanel.data.id
                        )}</div></div><h2>${escapeHtml(
                          rightPanel.data.name
                        )}</h2><table><tbody><tr><th>Project</th><td>${escapeHtml(
                          rightPanel.data.project
                        )}</td></tr><tr><th>MOU Status</th><td>${escapeHtml(
                          rightPanel.data.mouStatus
                        )}</td></tr><tr><th>Contract Value</th><td>${escapeHtml(
                          rightPanel.data.contractValue
                        )}</td></tr><tr><th>Received Amount</th><td>${escapeHtml(
                          rightPanel.data.amountPaid
                        )}</td></tr></tbody></table>`
                      );
                    }}
                    className="w-full py-2.5 rounded-xl bg-black hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download size={13} />
                    <span>Export Corporate Charter (PDF / Print)</span>
                  </button>
                </div>
              )}

              {/* ADD STUDENT */}
              {rightPanel.type === 'add-student' && (
                <div className="space-y-3.5">
                  {/* Direct Key: Value Paste Bar */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-900">
                          Quick Paste Details
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Paste <span className="font-mono font-semibold text-slate-700">KEY: value</span> format — name auto-capitalizes
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handlePasteButtonClick}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black hover:bg-slate-800 text-white text-xs font-bold cursor-pointer transition"
                        >
                          <ClipboardPaste size={13} />
                          <span>Paste Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(STUDENT_PASTE_TEMPLATE, 'Paste Format Keys')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer transition"
                          title="Copy blank Key: Value format"
                        >
                          <Copy size={12} />
                          <span>Copy Format</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowFormatKeys((v) => !v)}
                          className="inline-flex items-center justify-center p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer transition"
                          title="View required & supported keys"
                        >
                          <HelpCircle size={13} />
                        </button>
                      </div>
                    </div>

                    {showFormatKeys && (
                      <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                            Supported Keys (KEY: value)
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(STUDENT_PASTE_SAMPLE, 'Sample Format')}
                            className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                          >
                            Copy Sample
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {STUDENT_PASTE_FIELDS.map((field) => (
                            <span
                              key={field.key}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                                field.required
                                  ? 'bg-slate-900 text-white font-bold'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {field.pasteKey}
                              {field.required ? ' *' : ''}
                            </span>
                          ))}
                        </div>
                        <pre className="text-[10px] leading-relaxed font-mono text-slate-600 bg-slate-50 rounded p-2 overflow-x-auto whitespace-pre-wrap">
                          {STUDENT_PASTE_SAMPLE}
                        </pre>
                      </div>
                    )}

                    {pastePanelOpen && (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={5}
                          value={pasteRawText}
                          onChange={(e) => setPasteRawText(e.target.value)}
                          onPaste={(e) => {
                            const pasted = e.clipboardData?.getData('text') || '';
                            if (pasted && applyPastedStudentText(pasted)) {
                              e.preventDefault();
                            }
                          }}
                          placeholder={`Paste details here, e.g.\nNAME: MIDHUN BHARATHI\nREGISTER NUMBER: 621525205064\nEMAIL: midhunbharathi62@gmail.com\nPHONE: 9361848954\nDEPARTMENT: IT`}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-black/15"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setPastePanelOpen(false)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!applyPastedStudentText(pasteRawText)) {
                                toast.error('No matching KEY: value lines detected. Check format keys.');
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-black hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Apply Pasted Info
                          </button>
                        </div>
                      </div>
                    )}

                    {pasteSummary && missingQueue.length === 0 && (
                      <div className="flex items-center justify-between text-[11px] bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-600">
                        <span>
                          Pasted <strong>{pasteSummary.filled}</strong> filled ·{' '}
                          <strong>{pasteSummary.skipped}</strong> empty (editable below)
                        </span>
                        <button
                          type="button"
                          onClick={resetPasteWizard}
                          className="text-slate-400 hover:text-slate-700 font-semibold cursor-pointer"
                        >
                          Clear notice
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Interactive Missing Field Prompt */}
                  {missingQueue.length > 0 && missingQueue[missingIndex] && (() => {
                    const currentMissing = missingQueue[missingIndex];
                    return (
                      <div className="rounded-xl border-2 border-slate-900 bg-white p-3.5 shadow-sm space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase tracking-wide">
                              Missed {missingIndex + 1} of {missingQueue.length}
                            </span>
                            <h4 className="text-sm font-extrabold text-slate-900 mt-1">
                              Enter {currentMissing.label}
                              {currentMissing.required && <span className="text-red-600"> *</span>}
                            </h4>
                            <p className="text-[11px] text-slate-500">
                              Key <span className="font-mono font-semibold text-slate-700">{currentMissing.pasteKey}</span> was missing from pasted text. Fill it or click Skip Now to leave empty.
                            </p>
                          </div>
                        </div>

                        {currentMissing.inputType === 'gender' ? (
                          <select
                            value={missingDraft}
                            onChange={(e) => setMissingDraft(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                          >
                            <option value="">-- Select Gender --</option>
                            <option value="Male">Male</option>
                            <option value="Female">Female</option>
                            <option value="Other">Other</option>
                          </select>
                        ) : currentMissing.inputType === 'domain' ? (
                          <div className="space-y-1.5">
                            <select
                              value={STANDARD_DOMAINS.includes(missingDraft) ? missingDraft : ''}
                              onChange={(e) => setMissingDraft(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold bg-white"
                            >
                              <option value="">-- Select Standard Domain --</option>
                              {STANDARD_DOMAINS.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={missingDraft}
                              onChange={(e) => setMissingDraft(e.target.value)}
                              placeholder="Or type custom domain"
                              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                            />
                          </div>
                        ) : (
                          <input
                            type={currentMissing.inputType === 'email' ? 'email' : currentMissing.inputType === 'date' ? 'date' : 'text'}
                            autoFocus
                            value={currentMissing.key === 'name' ? missingDraft.toUpperCase() : missingDraft}
                            onChange={(e) =>
                              setMissingDraft(
                                currentMissing.key === 'name'
                                  ? e.target.value.toUpperCase()
                                  : e.target.value
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveMissingField();
                              }
                            }}
                            placeholder={currentMissing.placeholder}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
                          />
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleSaveMissingField}
                            className="flex-1 py-2 px-3 rounded-xl bg-black hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Save &amp; Next
                          </button>
                          <button
                            type="button"
                            onClick={handleSkipMissingField}
                            className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                          >
                            <SkipForward size={13} />
                            <span>Skip Now</span>
                          </button>
                          {missingQueue.length - missingIndex > 1 && (
                            <button
                              type="button"
                              onClick={handleSkipAllMissingFields}
                              className="py-2 px-2.5 rounded-xl text-slate-500 hover:text-slate-900 text-[11px] font-semibold cursor-pointer"
                            >
                              Skip All ({missingQueue.length - missingIndex})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                <form onSubmit={handleEnrollStudent} className="space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                    {[1, 2, 3].map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setStepperStep(step)}
                        className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                          stepperStep === step
                            ? 'bg-black text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Step {step}
                      </button>
                    ))}
                  </div>

                  {stepperStep === 1 && (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label className="text-[11px] font-extrabold uppercase text-slate-500">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={newStudentForm.name}
                          onChange={(e) =>
                            setNewStudentForm({
                              ...newStudentForm,
                              name: e.target.value.toUpperCase(),
                            })
                          }
                          onBlur={(e) =>
                            setNewStudentForm((prev: any) => ({
                              ...prev,
                              name: formatStudentName(e.target.value),
                            }))
                          }
                          placeholder="FULL NAME IN CAPITAL"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold uppercase"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-extrabold uppercase text-slate-500">
                          Register Number
                        </label>
                        <input
                          type="text"
                          value={newStudentForm.registerNumber}
                          onChange={(e) =>
                            setNewStudentForm({
                              ...newStudentForm,
                              registerNumber: e.target.value,
                            })
                          }
                          placeholder="Auto-generated if empty"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="email"
                          placeholder="Email"
                          value={newStudentForm.email}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, email: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                        <input
                          type="text"
                          placeholder="Phone"
                          value={newStudentForm.phone}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, phone: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setStepperStep(2)}
                        className="w-full py-2.5 rounded-xl bg-black text-white font-bold cursor-pointer"
                      >
                        Continue to Academic Details →
                      </button>
                    </div>
                  )}

                  {stepperStep === 2 && (
                    <div className="space-y-3">
                      <input
                        type="text"
                        placeholder="College / Institution"
                        value={newStudentForm.college}
                        onChange={(e) =>
                          setNewStudentForm({ ...newStudentForm, college: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Degree"
                          value={newStudentForm.degree}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, degree: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                        <input
                          type="text"
                          placeholder="Grad Year"
                          value={newStudentForm.gradYear}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, gradYear: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                      <select
                        value={newStudentForm.domain}
                        onChange={(e) =>
                          setNewStudentForm({ ...newStudentForm, domain: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                      >
                        <option value="">-- Select Internship Domain --</option>
                        {STANDARD_DOMAINS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                        {newStudentForm.domain &&
                          !STANDARD_DOMAINS.includes(newStudentForm.domain) && (
                            <option value={newStudentForm.domain}>
                              {newStudentForm.domain}
                            </option>
                          )}
                      </select>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Department (e.g. CSE)"
                          value={(newStudentForm as any).department || ''}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, department: e.target.value } as any)
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                        <input
                          type="text"
                          placeholder="Batch (e.g. 2023 - 2027)"
                          value={(newStudentForm as any).academicBatch || ''}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, academicBatch: e.target.value } as any)
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <select
                          value={(newStudentForm as any).gender ?? ''}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, gender: e.target.value } as any)
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        >
                          <option value="">-- Select Gender --</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                        <input
                          type="text"
                          placeholder="Mode (e.g. Offline / Hybrid)"
                          value={(newStudentForm as any).mode ?? ''}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, mode: e.target.value } as any)
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setStepperStep(3)}
                        className="w-full py-2.5 rounded-xl bg-black text-white font-bold cursor-pointer"
                      >
                        Continue to Schedule &amp; Tuition →
                      </button>
                    </div>
                  )}

                  {stepperStep === 3 && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">
                            Start Date
                          </label>
                          <input
                            type="date"
                            value={newStudentForm.startDate}
                            onChange={(e) =>
                              setNewStudentForm({
                                ...newStudentForm,
                                startDate: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">
                            End Date
                          </label>
                          <input
                            type="date"
                            value={newStudentForm.endDate}
                            onChange={(e) =>
                              setNewStudentForm({
                                ...newStudentForm,
                                endDate: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[10px] font-extrabold uppercase text-slate-500">
                            Duration
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. 30 Days"
                            value={newStudentForm.duration}
                            onChange={(e) =>
                              setNewStudentForm({
                                ...newStudentForm,
                                duration: e.target.value,
                              })
                            }
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Fee Total (e.g. ₹700)"
                          value={newStudentForm.feeTotal}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, feeTotal: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                        <input
                          type="text"
                          placeholder="Fee Paid"
                          value={newStudentForm.feePaid}
                          onChange={(e) =>
                            setNewStudentForm({ ...newStudentForm, feePaid: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 size={14} />
                        <span>Enroll Candidate in ERP</span>
                      </button>
                    </div>
                  )}
                </form>
                </div>
              )}

              {/* EDIT STUDENT */}
              {rightPanel.type === 'edit-student' && editStudentForm && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const original = students.find((s) => s.id === editStudentForm.id);
                    const { feePaid, feeTotal, paymentStatus, assignedFeePaise, paidAmountPaise, feeWaived, feeVersion, ...profileFields } = editStudentForm;
                    const wasCustomWorkingDays =
                      Boolean(original?.customWorkingDays) ||
                      String(original?.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM';
                    const scheduleEditedInDrawer =
                      String(profileFields.startDate || '') !== String(original?.startDate || '') ||
                      String(profileFields.endDate || '') !== String(original?.endDate || '') ||
                      String(profileFields.duration || '') !== String(original?.duration || '') ||
                      String(profileFields.college || '') !== String(original?.college || '');
                    const recomputedSchedule =
                      !wasCustomWorkingDays && scheduleEditedInDrawer
                        ? calculateWorkingDays({
                            startDate: profileFields.startDate,
                            endDate: profileFields.endDate,
                            duration: profileFields.duration,
                            collegeName: profileFields.college,
                            attendancePct: profileFields.attendance ?? 100,
                          })
                        : null;
                    const profilePayload = {
                      ...profileFields,
                      ...(recomputedSchedule && recomputedSchedule.hasValidRange
                        ? {
                            totalWorkingDays: recomputedSchedule.totalWorkingDays,
                            presentDays: recomputedSchedule.presentDays,
                            holidayCalendar: recomputedSchedule.calendarType,
                            customWorkingDays: false,
                          }
                        : {}),
                      course: editStudentForm.domain || editStudentForm.course,
                      issueDate: editStudentForm.issueDate || editStudentForm.endDate || editStudentForm.startDate || '',
                    };

                    try {
                      await updateStudentInDb(editStudentForm.id, profilePayload);

                      let latestVersion = original?.feeVersion;
                      const oldTotalStr = String(original?.feeTotal || '');
                      const newTotalStr = String(feeTotal || '');
                      const oldWaived = String(original?.paymentStatus || '').toLowerCase().includes('waived') || Boolean(original?.feeWaived);
                      const newWaived = String(paymentStatus || '').toLowerCase().includes('waived');

                      if (newTotalStr !== oldTotalStr || newWaived !== oldWaived) {
                        const feeRes = await updateStudentAssignedFeeApi(editStudentForm.id, {
                          assignedFeeInr: newWaived ? undefined : newTotalStr,
                          feeWaived: newWaived,
                          reason: 'Updated in Student Edit Drawer',
                          resolutionNote: newWaived ? 'Fee waived in Student Drawer' : undefined,
                          expectedVersion: latestVersion,
                        });
                        latestVersion = feeRes.student.feeVersion;
                      }

                      const oldPaid = original ? parseCurrencyNumber(original.feePaid) : 0;
                      const newPaid = parseCurrencyNumber(feePaid);
                      if (newPaid > oldPaid) {
                        await recordStudentPaymentApi({
                          studentId: editStudentForm.id,
                          amountInr: newPaid - oldPaid,
                          method: 'Admin Drawer Adjustment',
                          notes: 'Incremental payment logged via Student Drawer',
                          expectedVersion: latestVersion,
                        });
                      } else if (newPaid < oldPaid) {
                        toast.warning('Decreasing collected fees directly is blocked; use Reversal / Refund in Finance Revenue instead.');
                      }

                      const refreshed = await getStudentsFromDb();
                      if (Array.isArray(refreshed) && refreshed.length > 0) {
                        setStudents(refreshed);
                        saveStoredStudents(refreshed, true);
                      } else {
                        const updated = students.map((s) =>
                          s.id === editStudentForm.id ? { ...s, ...profilePayload } : s
                        );
                        setStudents(updated);
                        saveStoredStudents(updated);
                        updateStudentInRegistry(editStudentForm.id, profilePayload);
                      }

                      toggleStudentCertificateHold(editStudentForm.id, !!editStudentForm.certHold);
                      window.dispatchEvent(new Event('atideto_payment_update'));
                      toast.success(`Updated student ${editStudentForm.name}!`);
                      closeDrawer();
                    } catch (err: any) {
                      toast.error(err?.message || 'Failed to update student or fee ledger.');
                    }
                  }}
                  className="space-y-3.5"
                >
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold uppercase text-slate-500">
                        Student Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={editStudentForm.name || ''}
                        onChange={(e) =>
                          setEditStudentForm({ ...editStudentForm, name: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold uppercase text-slate-500">
                        Register / Roll No
                      </label>
                      <input
                        type="text"
                        value={editStudentForm.registerNumber || ''}
                        onChange={(e) =>
                          setEditStudentForm({ ...editStudentForm, registerNumber: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="email"
                      value={editStudentForm.email || ''}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, email: e.target.value })
                      }
                      placeholder="Email"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                    <input
                      type="text"
                      value={editStudentForm.phone || ''}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, phone: e.target.value })
                      }
                      placeholder="Phone"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <input
                    type="text"
                    value={editStudentForm.college || ''}
                    onChange={(e) =>
                      setEditStudentForm({ ...editStudentForm, college: e.target.value })
                    }
                    placeholder="College"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={editStudentForm.degree || ''}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, degree: e.target.value })
                      }
                      placeholder="Degree (e.g. B.E. / B.Tech)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                    <input
                      type="text"
                      value={editStudentForm.department || ''}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, department: e.target.value })
                      }
                      placeholder="Department (e.g. CSE)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={editStudentForm.academicBatch || ''}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, academicBatch: e.target.value })
                      }
                      placeholder="Batch (2023-2027)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                    <select
                      value={editStudentForm.gender || 'Male'}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, gender: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                    <input
                      type="text"
                      value={editStudentForm.mode || ''}
                      onChange={(e) =>
                        setEditStudentForm({ ...editStudentForm, mode: e.target.value })
                      }
                      placeholder="Mode (Offline)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Domain
                    </label>
                    <select
                      value={
                        needsCustomDomain(editStudentForm.domain)
                          ? 'Other'
                          : getStandardDomainValue(editStudentForm.domain)
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditStudentForm({
                          ...editStudentForm,
                          domain: val === 'Other' ? '' : val,
                          course: val === 'Other' ? '' : val,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                    >
                      {STANDARD_DOMAINS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                      <option value="Other">Other Custom Domain</option>
                    </select>
                    {needsCustomDomain(editStudentForm.domain) && (
                      <input
                        type="text"
                        placeholder="Enter exact internship domain..."
                        value={editStudentForm.domain || ''}
                        onChange={(e) =>
                          setEditStudentForm({
                            ...editStudentForm,
                            domain: e.target.value,
                            course: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-blue-400 font-semibold text-slate-900"
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-slate-500">
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={editStudentForm.startDate || ''}
                        onChange={(e) =>
                          setEditStudentForm({
                            ...editStudentForm,
                            startDate: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-slate-500">
                        End Date
                      </label>
                      <input
                        type="date"
                        value={editStudentForm.endDate || ''}
                        onChange={(e) => {
                          const end = e.target.value;
                          setEditStudentForm({
                            ...editStudentForm,
                            endDate: end,
                            issueDate: editStudentForm.issueDate || end,
                          });
                        }}
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-extrabold uppercase text-slate-500">
                        Duration
                      </label>
                      <input
                        type="text"
                        value={editStudentForm.duration || ''}
                        onChange={(e) =>
                          setEditStudentForm({ ...editStudentForm, duration: e.target.value })
                        }
                        placeholder="30 Days"
                        className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold uppercase text-slate-500">
                        Total Fee
                      </label>
                      <input
                        type="text"
                        value={editStudentForm.feeTotal || ''}
                        onChange={(e) =>
                          setEditStudentForm({ ...editStudentForm, feeTotal: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold uppercase text-slate-500">
                        Fee Paid
                      </label>
                      <input
                        type="text"
                        value={editStudentForm.feePaid || ''}
                        onChange={(e) =>
                          setEditStudentForm({ ...editStudentForm, feePaid: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-emerald-700"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Payment Status
                    </label>
                    <select
                      value={editStudentForm.paymentStatus || 'Pending Admin Decision'}
                      onChange={(e) =>
                        setEditStudentForm({
                          ...editStudentForm,
                          paymentStatus: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                    >
                      <option value="Paid in Full">Paid in Full</option>
                      <option value="Partial Paid">Partial Paid</option>
                      <option value="Payment Due">Payment Due</option>
                      <option value="Pending Admin Decision">Pending Admin Decision</option>
                      <option value="Waived">Waived</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-black hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save size={14} />
                    <span>Save Student Record</span>
                  </button>
                </form>
              )}

              {/* ADD / EDIT STAFF */}
              {(rightPanel.type === 'add-staff' || rightPanel.type === 'edit-staff') && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!staffForm.name.trim()) {
                      toast.error('Please enter team member name');
                      return;
                    }
                    if (rightPanel.type === 'add-staff') {
                      const newMember = {
                        ...staffForm,
                        emp_id: staffForm.emp_id || `EMP-0${staffMembers.length + 1}`,
                        email:
                          staffForm.email ||
                          `${String(staffForm.name).toLowerCase().replace(/\s+/g, '.')}@atideto.in`,
                      };
                      await createStaffInDb(newMember);
                      const refreshed = await getStaffFromDb();
                      setStaffMembers(
                        refreshed?.length ? refreshed : [newMember, ...staffMembers]
                      );
                      toast.success(`Added ${newMember.name}`);
                    } else {
                      await updateStaffInDb(staffForm.id || staffForm.emp_id, staffForm);
                      const refreshed = await getStaffFromDb();
                      setStaffMembers(
                        refreshed?.length
                          ? refreshed
                          : staffMembers.map((m) =>
                              m.id === staffForm.id || m.emp_id === staffForm.emp_id
                                ? { ...m, ...staffForm }
                                : m
                            )
                      );
                      toast.success(`Updated ${staffForm.name}`);
                    }
                    closeDrawer();
                  }}
                  className="space-y-4"
                >
                  <div className="space-y-2.5">
                    <h4 className="font-black uppercase text-slate-900 text-[11px] border-b border-slate-100 pb-1">
                      Core Profile
                    </h4>
                    <input
                      type="text"
                      required
                      placeholder="Full Name *"
                      value={staffForm.name}
                      onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        placeholder="Role *"
                        value={staffForm.role}
                        onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                      />
                      <input
                        type="text"
                        placeholder="EMP ID"
                        value={staffForm.emp_id}
                        onChange={(e) => setStaffForm({ ...staffForm, emp_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="email"
                        placeholder="Email"
                        value={staffForm.email}
                        onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                      <input
                        type="text"
                        placeholder="Phone"
                        value={staffForm.phone}
                        onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300"
                      />
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="font-black uppercase text-slate-900 text-[11px] border-b border-slate-100 pb-1">
                      Bank &amp; UPI Settlement
                    </h4>
                    <input
                      type="text"
                      placeholder="Account Holder"
                      value={staffForm.account_holder}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, account_holder: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Account Number"
                        value={staffForm.account_no}
                        onChange={(e) =>
                          setStaffForm({ ...staffForm, account_no: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                      />
                      <input
                        type="text"
                        placeholder="IFSC Code"
                        value={staffForm.ifsc_code}
                        onChange={(e) =>
                          setStaffForm({ ...staffForm, ifsc_code: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="UPI ID (e.g. name@okaxis)"
                      value={staffForm.upi_link}
                      onChange={(e) => setStaffForm({ ...staffForm, upi_link: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                    />
                    <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-300 cursor-pointer hover:border-black">
                      <Upload size={14} />
                      <span>
                        {staffForm.scanner_image
                          ? 'Replace UPI QR Scanner Image'
                          : 'Upload UPI QR Scanner Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleQrUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-black hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    {rightPanel.type === 'add-staff'
                      ? 'Add Employee & Save Details'
                      : 'Save All Changes'}
                  </button>
                </form>
              )}

              {/* VIEW STAFF */}
              {rightPanel.type === 'view-staff' && rightPanel.data && (() => {
                const m = rightPanel.data;
                return (
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                      <div className="text-[11px] font-mono text-slate-500">{m.emp_id}</div>
                      <h3 className="text-base font-black text-slate-900">{m.name}</h3>
                      <p className="font-bold text-blue-600">{m.role}</p>
                      <p className="text-slate-600">{m.email} • {m.phone}</p>
                    </div>
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                      <h4 className="font-black text-slate-900 uppercase text-[11px]">
                        Settlement Info
                      </h4>
                      <div>Holder: <strong>{m.account_holder || '—'}</strong></div>
                      <div className="flex items-center justify-between">
                        <span>Account: <strong>{m.account_no || '—'}</strong></span>
                        {m.account_no && (
                          <button
                            type="button"
                            onClick={() => copyToClipboard(m.account_no, 'Account Number')}
                            className="p-1 text-slate-500 hover:text-black cursor-pointer"
                          >
                            <Copy size={12} />
                          </button>
                        )}
                      </div>
                      <div>IFSC: <strong>{m.ifsc_code || '—'}</strong></div>
                      <div>UPI: <strong>{m.upi_link || '—'}</strong></div>
                      {m.scanner_image && (
                        <img
                          src={m.scanner_image}
                          alt="UPI QR"
                          className="w-40 h-40 object-contain rounded-xl border border-slate-200 mt-2"
                        />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setStaffForm(getPopulatedStaffForm(m));
                        setRightPanel({
                          isOpen: true,
                          type: 'edit-staff',
                          title: `Edit ${m.name}`,
                          data: m,
                        });
                      }}
                      className="w-full py-2.5 rounded-xl bg-black text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 size={13} />
                      <span>Edit Member &amp; Settlement Details</span>
                    </button>
                  </div>
                );
              })()}

              {/* ADD / EDIT CLIENT */}
              {(rightPanel.type === 'add-client' || rightPanel.type === 'edit-client') && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!clientForm.name.trim()) {
                      toast.error('Please enter client enterprise name');
                      return;
                    }
                    if (rightPanel.type === 'add-client') {
                      await createClientInDb(clientForm);
                      const newClient = {
                        activeProjects: 1,
                        pipelineStatus: 'Active Account',
                        tools: ['Enterprise Cloud'],
                        area: ['Corporate Technology'],
                        ...clientForm,
                        id: clientForm.id || `CLT-${Date.now().toString().slice(-4)}`,
                      };
                      const updated = [newClient, ...crmClients];
                      setCrmClients(updated);
                      saveStoredClients(updated);
                      toast.success(`Registered corporate client: ${clientForm.name}`);
                    } else {
                      await updateClientInDb(clientForm.id, clientForm);
                      const updated = crmClients.map((c) =>
                        c.id === clientForm.id ? { ...c, ...clientForm } : c
                      );
                      setCrmClients(updated);
                      saveStoredClients(updated);
                      toast.success(`Updated client: ${clientForm.name}`);
                    }
                    closeDrawer();
                  }}
                  className="space-y-3.5"
                >
                  <input
                    type="text"
                    required
                    placeholder="Enterprise / Client Name *"
                    value={clientForm.name}
                    onChange={(e) => setClientForm({ ...clientForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                  <input
                    type="text"
                    placeholder="Project Name"
                    value={clientForm.project}
                    onChange={(e) => setClientForm({ ...clientForm, project: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="email"
                      placeholder="Email"
                      value={clientForm.email}
                      onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={clientForm.phone}
                      onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      placeholder="Quotation ₹"
                      value={clientForm.quotationAmount || 0}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setClientForm({
                          ...clientForm,
                          quotationAmount: val,
                          contractValue: `₹${val.toLocaleString('en-IN')}`,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                    />
                    <input
                      type="number"
                      placeholder="Received ₹"
                      value={clientForm.receivedAmount || 0}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setClientForm({
                          ...clientForm,
                          receivedAmount: val,
                          amountPaid: `₹${val.toLocaleString('en-IN')}`,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-emerald-700"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-black hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    {rightPanel.type === 'add-client' ? 'Add Client' : 'Save Changes'}
                  </button>
                </form>
              )}

              {/* ADD PAYMENT (Transactional SQL Ledger) */}
              {rightPanel.type === 'add-payment' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const numericAmt = parseCurrencyNumber(paymentForm.amount);
                    if (!numericAmt || numericAmt <= 0) {
                      toast.error('Please enter a valid positive amount.');
                      return;
                    }
                    try {
                      const matchedStudent = students.find(
                        (s) =>
                          String(s.id).toLowerCase() === String(paymentForm.payer || '').trim().toLowerCase() ||
                          String(s.name || '').toLowerCase() === String(paymentForm.payer || '').trim().toLowerCase()
                      );

                      if (matchedStudent) {
                        const res = await recordStudentPaymentApi({
                          studentId: matchedStudent.id,
                          amountInr: numericAmt,
                          method: paymentForm.method || 'UPI',
                          referenceNo: paymentForm.id || undefined,
                          notes: paymentForm.type || 'Recorded via ERP Quick Payment',
                        });
                        setPaymentsList((prev) => [
                          {
                            id: res.transaction.txnId,
                            txnId: res.transaction.txnId,
                            studentId: matchedStudent.id,
                            payer: res.transaction.payerName,
                            amount: res.transaction.amountFormatted,
                            method: res.transaction.method,
                            status: 'Success',
                            date: res.transaction.paymentDate,
                          },
                          ...prev,
                        ]);
                        const refreshed = await getStudentsFromDb();
                        if (refreshed.length > 0) setStudents(refreshed);
                        toast.success(`Recorded student payment of ${res.transaction.amountFormatted}`);
                      } else {
                        const res = await recordServiceRevenueApi({
                          sourceType: 'other',
                          payerName: paymentForm.payer,
                          amountInr: numericAmt,
                          method: paymentForm.method || 'Bank Transfer',
                          referenceNo: paymentForm.id || undefined,
                          notes: paymentForm.type || 'Direct ERP Receipt',
                        });
                        setPaymentsList((prev) => [
                          {
                            id: res.transaction.txnId,
                            txnId: res.transaction.txnId,
                            payer: res.transaction.payerName,
                            amount: res.transaction.amountFormatted,
                            method: res.transaction.method,
                            status: 'Success',
                            date: res.transaction.paymentDate,
                          },
                          ...prev,
                        ]);
                        toast.success(`Recorded payment of ${res.transaction.amountFormatted}`);
                      }
                      closeDrawer();
                    } catch (err: any) {
                      toast.error(err?.message || 'Could not record payment.');
                    }
                  }}
                  className="space-y-3.5"
                >
                  <input
                    type="text"
                    required
                    placeholder="Invoice Ref *"
                    value={paymentForm.id}
                    onChange={(e) => setPaymentForm({ ...paymentForm, id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono font-bold"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Payer *"
                    value={paymentForm.payer}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payer: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Amount *"
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-emerald-700"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-black text-white font-bold cursor-pointer"
                  >
                    Record Payment
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
