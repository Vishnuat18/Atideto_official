import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  X,
  XCircle
} from 'lucide-react';
import { toast } from 'sonner';

import {
  AuthenticOfferLetterCanvas,
  type AuthenticOfferLetterData
} from '@/components/certificates/AuthenticOfferLetterCanvas';
import { hasAuthToken } from '@/lib/authToken';
import { sanitizeFileSegment } from '@/lib/batchDocumentExport';
import { preloadCertificateAssets } from '@/lib/certificateAssets';
import {
  addStudentToRegistry,
  saveStoredStudents,
  updateStudentInRegistry,
  type StudentCohortRecord
} from '@/lib/certificateStore';
import { saveCloudStudents } from '@/lib/cloudSync';
import { renderElementToPdfBlob } from '@/lib/exportPdfDocument';
import { mailApi, MailApiError } from '@/lib/mailApi';
import {
  markQrSubmissionImported,
  markQrSubmissionOfferSent,
  type QrCampaign,
  type QrSubmission
} from '@/lib/qrStore';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type RecipientDeliveryState =
  | { status: 'idle' }
  | { status: 'rendering' }
  | { status: 'sending' }
  | { status: 'sent'; messageId?: string }
  | { status: 'failed'; error: string };

interface SendQrOfferLettersModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: QrCampaign;
  submissions: QrSubmission[];
  initialSelectedIds?: string[];
  onSubmissionUpdated: (updated: QrSubmission) => void;
  onSyncComplete?: () => void;
}

const DEFAULT_SUBJECT = 'Internship Offer Letter (${offer_no}) – ${name} | Atideto Technologies';
const DEFAULT_MESSAGE = [
  'We are pleased to offer you an internship position in ${domain} with Atideto Technologies (issued in association with Zyrflow Technologies Pvt. Ltd.).',
  '',
  'Your official Internship Offer Letter is attached to this email as a PDF document. Please review the internship schedule and details below and retain the attached letter for your academic and college records.'
].join('\n');

function isValidEmail(value?: string): boolean {
  const clean = String(value || '').trim().toLowerCase();
  return clean.length <= 320 && EMAIL_RE.test(clean);
}

function buildOfferLetterNumbers(submissions: QrSubmission[]): Map<string, string> {
  const year = new Date().getFullYear();
  const used = new Set<string>();
  const map = new Map<string, string>();

  for (const sub of submissions) {
    const existing = String(sub.offerNo || '').trim();
    if (existing) {
      used.add(existing.toUpperCase());
      map.set(sub.id, existing);
    }
  }

  let seq = 1;
  for (const sub of submissions) {
    if (map.has(sub.id)) continue;
    const rawSource = String(sub.registerNo || sub.studentId || sub.id || '');
    const digits = rawSource.replace(/\D/g, '');
    let candidate = '';
    if (digits.length >= 4) {
      candidate = `ATD-OFL-${year}-${digits.slice(-4)}`;
    }
    if (!candidate || used.has(candidate.toUpperCase())) {
      while (used.has(`ATD-OFL-${year}-${String(seq).padStart(4, '0')}`)) {
        seq += 1;
      }
      candidate = `ATD-OFL-${year}-${String(seq).padStart(4, '0')}`;
      seq += 1;
    }
    used.add(candidate.toUpperCase());
    map.set(sub.id, candidate);
  }

  return map;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to read PDF blob'));
    reader.readAsDataURL(blob);
  });
}

function formatRupees(value?: number): string {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `₹${num.toLocaleString('en-IN')}`;
}

export default function SendQrOfferLettersModal({
  isOpen,
  onClose,
  campaign,
  submissions,
  initialSelectedIds,
  onSubmissionUpdated,
  onSyncComplete
}: SendQrOfferLettersModalProps) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const offerNumbers = useMemo(() => buildOfferLetterNumbers(submissions), [submissions]);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [issueDate, setIssueDate] = useState(todayIso);
  const [modeOverride, setModeOverride] = useState<string>('student');
  const [startDateFallback, setStartDateFallback] = useState(campaign.startDate || '');
  const [endDateFallback, setEndDateFallback] = useState(campaign.endDate || '');
  const [durationFallback, setDurationFallback] = useState(campaign.duration || '');
  const [overrideAllDates, setOverrideAllDates] = useState(false);
  const [syncToRegistry, setSyncToRegistry] = useState(false);
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);

  const [providerStatus, setProviderStatus] = useState<{
    loading: boolean;
    configured: boolean | null;
    mode?: string;
    host?: string;
    port?: number | null;
    from?: string;
    verified?: boolean;
    verifyError?: string;
    authError?: string;
  }>({ loading: true, configured: null });

  const [deliveryMap, setDeliveryMap] = useState<Record<string, RecipientDeliveryState>>({});
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; currentName: string }>({
    done: 0,
    total: 0,
    currentName: ''
  });

  const cancelRequestedRef = useRef(false);
  const offscreenOfferRef = useRef<HTMLDivElement | null>(null);
  const initSnapshotRef = useRef({ campaign, submissions, initialSelectedIds });
  initSnapshotRef.current = { campaign, submissions, initialSelectedIds };
  const [renderTask, setRenderTask] = useState<{
    data: AuthenticOfferLetterData;
    resolve: (base64: string) => void;
    reject: (err: Error) => void;
  } | null>(null);

  const checkProvider = async (verify = false) => {
    setProviderStatus(prev => ({ ...prev, loading: true, authError: '' }));
    if (!hasAuthToken()) {
      setProviderStatus({
        loading: false,
        configured: null,
        authError: 'Admin session token is missing. Please sign in again via /login to send emails.'
      });
      return;
    }
    try {
      const res = await mailApi.getProviderStatus({ verify });
      setProviderStatus({
        loading: false,
        configured: res.provider.configured,
        mode: res.provider.mode,
        host: res.provider.host,
        port: res.provider.port,
        from: res.provider.from,
        verified: res.provider.verified,
        verifyError: res.provider.verifyError
      });
      if (verify) {
        if (res.provider.verified) {
          toast.success(`Zoho Mail verified (${res.provider.host}:${res.provider.port})`);
        } else if (res.provider.verifyError) {
          toast.error(res.provider.verifyError);
        }
      }
    } catch (err) {
      const msg =
        err instanceof MailApiError && (err.status === 401 || err.status === 403)
          ? err.message
          : '';
      setProviderStatus({
        loading: false,
        configured: null,
        authError: msg || (err instanceof Error ? err.message : 'Unable to reach Zoho Mail backend.')
      });
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const {
      campaign: snapCampaign,
      submissions: snapSubmissions,
      initialSelectedIds: snapInitialIds
    } = initSnapshotRef.current;

    cancelRequestedRef.current = false;
    setIssueDate(new Date().toISOString().slice(0, 10));
    setStartDateFallback(snapCampaign.startDate || '');
    setEndDateFallback(snapCampaign.endDate || '');
    setDurationFallback(snapCampaign.duration || '');
    setOverrideAllDates(false);
    setDeliveryMap({});
    setProgress({ done: 0, total: 0, currentName: '' });

    const validSubs = snapSubmissions.filter(s => isValidEmail(s.email));
    if (snapInitialIds && snapInitialIds.length > 0) {
      const allowed = new Set(validSubs.map(s => s.id));
      setSelectedIds(snapInitialIds.filter(id => allowed.has(id)));
    } else {
      const unsent = validSubs.filter(s => !s.offerLetterSent);
      setSelectedIds((unsent.length > 0 ? unsent : validSubs).map(s => s.id));
    }

    void checkProvider(false);
  }, [isOpen, campaign.id]);

  // Render off-screen AuthenticOfferLetterCanvas to A4 PDF base64 when requested
  useEffect(() => {
    if (!renderTask) return;
    let cancelled = false;

    const run = async () => {
      try {
        await new Promise<void>(resolve =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        if (cancelled) return;
        const el = offscreenOfferRef.current;
        if (!el) throw new Error('Offer letter renderer is not ready.');

        const pdfBlob = await renderElementToPdfBlob(el, {
          canonicalWidth: 850,
          canonicalHeight: 1202,
          orientation: 'portrait',
          scale: 2,
          quality: 0.9
        });
        if (cancelled) return;
        const base64 = await blobToBase64(pdfBlob);
        if (!cancelled) renderTask.resolve(base64);
      } catch (err) {
        if (!cancelled) {
          renderTask.reject(err instanceof Error ? err : new Error('Failed to render offer letter PDF'));
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [renderTask]);

  if (!isOpen) return null;

  const validSubmissions = submissions.filter(s => isValidEmail(s.email));
  const invalidCount = submissions.length - validSubmissions.length;
  const alreadySentCount = validSubmissions.filter(s => s.offerLetterSent).length;
  const failedIds = Object.entries(deliveryMap)
    .filter(([, state]) => state.status === 'failed')
    .map(([id]) => id);
  const sentNowCount = Object.values(deliveryMap).filter(s => s.status === 'sent').length;

  const renderPdfBase64 = (data: AuthenticOfferLetterData): Promise<string> =>
    new Promise((resolve, reject) => {
      setRenderTask({ data, resolve, reject });
    });

  const resolveOfferData = (sub: QrSubmission): AuthenticOfferLetterData => {
    const start = overrideAllDates
      ? startDateFallback || sub.startDate || todayIso
      : sub.startDate || startDateFallback || campaign.startDate || todayIso;
    const rawDuration = overrideAllDates
      ? durationFallback || sub.duration || campaign.duration || '30 Days'
      : sub.duration || durationFallback || campaign.duration || '30 Days';
    const end = overrideAllDates
      ? endDateFallback || sub.endDate || start
      : sub.endDate ||
        endDateFallback ||
        campaign.endDate ||
        start;
    const duration = rawDuration || '30 Days';
    const mode =
      modeOverride === 'student'
        ? sub.mode || 'Industrial Hybrid'
        : modeOverride;
    const offerLetterNo = offerNumbers.get(sub.id) || `ATD-OFL-${new Date().getFullYear()}-0001`;
    const salutation = String(sub.gender || '').toLowerCase().startsWith('f') ? 'Ms.' : 'Mr.';

    return {
      studentName: sub.fullName,
      collegeName: sub.collegeName || campaign.collegeName,
      studentEmail: sub.email.trim().toLowerCase(),
      studentPhone: sub.phone || '',
      domain: sub.domain || 'Full Stack Web Development',
      duration,
      startDate: start,
      endDate: end,
      offerLetterNo,
      issueDate: issueDate || todayIso,
      mode,
      salutation
    };
  };

  const syncStudentRegistryAfterSend = async (
    sub: QrSubmission,
    offerData: AuthenticOfferLetterData
  ): Promise<StudentCohortRecord[] | null> => {
    if (!sub.imported && !syncToRegistry) return null;

    const studentId = sub.studentId || `AT-QR-${sub.id.toUpperCase()}`;
    const fee = Number(sub.amount ?? campaign.amount);
    const hasFee = Number.isFinite(fee) && fee > 0;
    const batchLabel = sub.academicBatch || campaign.label || '';
    const gradYear = (batchLabel.match(/\b(20\d{2})\b/) || [])[1] || '';

    let registry: StudentCohortRecord[];
    if (!sub.imported) {
      registry = addStudentToRegistry({
        id: studentId,
        studentId,
        registerNumber: sub.registerNo || studentId,
        name: sub.fullName,
        email: offerData.studentEmail,
        phone: sub.phone,
        college: offerData.collegeName,
        degree: sub.degree,
        department: sub.department,
        gradYear,
        academicBatch: batchLabel,
        gender: sub.gender,
        course: offerData.domain,
        domain: offerData.domain,
        mode: offerData.mode,
        startDate: offerData.startDate,
        endDate: offerData.endDate,
        duration: offerData.duration,
        issueDate: offerData.endDate || offerData.startDate || '',
        createdAt: sub.submittedAt || new Date().toISOString(),
        mentor: 'Atideto Internship Team',
        attendance: sub.attendancePct !== undefined ? Number(sub.attendancePct) : 100,
        score: 95,
        feePaid: '₹0',
        feeTotal: hasFee ? formatRupees(fee) : 'To Be Decided by Admin',
        paymentStatus: hasFee ? 'Payment Due' : 'Pending Admin Decision',
        status: 'active',
        offerNo: offerData.offerLetterNo,
        offerLetterStatus: 'sent',
        offerLetterDate: offerData.issueDate,
        tools: ['React', 'Node.js', 'Express', 'MongoDB'],
        area: ['Full Stack', 'Web Development']
      });
      await markQrSubmissionImported(sub, studentId);
    } else {
      registry = updateStudentInRegistry(studentId, {
        name: sub.fullName,
        email: offerData.studentEmail,
        phone: sub.phone,
        college: offerData.collegeName,
        degree: sub.degree,
        department: sub.department,
        ...(gradYear ? { gradYear } : {}),
        academicBatch: batchLabel,
        gender: sub.gender,
        registerNumber: sub.registerNo || studentId,
        domain: offerData.domain,
        course: offerData.domain,
        offerNo: offerData.offerLetterNo,
        offerLetterStatus: 'sent',
        offerLetterDate: offerData.issueDate,
        startDate: offerData.startDate,
        endDate: offerData.endDate,
        duration: offerData.duration,
        issueDate: offerData.endDate || offerData.startDate || '',
        mode: offerData.mode
      });
    }

    try {
      saveStoredStudents(registry);
    } catch {
      /* ignore local mirror error */
    }
    return registry;
  };

  const runDispatch = async (targetIds: string[]) => {
    if (sending) return;
    const targets = submissions.filter(s => targetIds.includes(s.id) && isValidEmail(s.email));
    if (targets.length === 0) {
      toast.error('Select at least one member with a valid email address.');
      return;
    }

    cancelRequestedRef.current = false;
    setSending(true);
    setProgress({ done: 0, total: targets.length, currentName: targets[0].fullName });

    const initialStatuses: Record<string, RecipientDeliveryState> = {};
    targets.forEach(s => {
      initialStatuses[s.id] = { status: 'idle' };
    });
    setDeliveryMap(prev => ({ ...prev, ...initialStatuses }));

    let latestRegistry: StudentCohortRecord[] | null = null;
    let successCount = 0;
    let errorCount = 0;

    try {
      await preloadCertificateAssets();

      for (let i = 0; i < targets.length; i += 1) {
        if (cancelRequestedRef.current) break;
        const sub = targets[i];
        const offerData = resolveOfferData(sub);
        setProgress({ done: i, total: targets.length, currentName: sub.fullName });

        try {
          const cleanName = sanitizeFileSegment(sub.fullName) || 'Candidate';
          const pdfFilename = `ATIDETO_Official_OfferLetter_${cleanName}_${sanitizeFileSegment(
            offerData.offerLetterNo
          )}.pdf`;

          setDeliveryMap(prev => ({ ...prev, [sub.id]: { status: 'rendering' } }));
          const pdfBase64 = await renderPdfBase64(offerData);
          setRenderTask(null);

          if (cancelRequestedRef.current) break;

          setDeliveryMap(prev => ({ ...prev, [sub.id]: { status: 'sending' } }));

          const res = await mailApi.sendOfferLetter({
            studentName: offerData.studentName,
            email: offerData.studentEmail,
            collegeName: offerData.collegeName,
            domain: offerData.domain,
            duration: offerData.duration,
            startDate: offerData.startDate,
            endDate: offerData.endDate,
            mode: offerData.mode,
            offerLetterNo: offerData.offerLetterNo,
            issueDate: offerData.issueDate,
            salutation: offerData.salutation,
            subject,
            message,
            pdfBase64,
            pdfFilename
          });

          const regResult = await syncStudentRegistryAfterSend(sub, offerData);
          if (regResult) latestRegistry = regResult;

          const updatedSub = await markQrSubmissionOfferSent(
            {
              ...sub,
              ...(syncToRegistry && !sub.imported
                ? { studentId: sub.studentId || `AT-QR-${sub.id.toUpperCase()}`, imported: true }
                : {})
            },
            offerData.offerLetterNo
          );
          onSubmissionUpdated(updatedSub);

          setDeliveryMap(prev => ({
            ...prev,
            [sub.id]: { status: 'sent', messageId: res.messageId }
          }));
          successCount += 1;
        } catch (err) {
          setRenderTask(null);
          const errMsg = err instanceof Error ? err.message : 'Delivery failed';
          setDeliveryMap(prev => ({
            ...prev,
            [sub.id]: { status: 'failed', error: errMsg }
          }));
          errorCount += 1;

          // Stop immediately if SMTP is unconfigured or session is unauthorized
          if (err instanceof MailApiError && (err.status === 401 || err.status === 403 || err.status === 503)) {
            toast.error(errMsg);
            break;
          }
        }

        if (i < targets.length - 1 && !cancelRequestedRef.current) {
          await new Promise(resolve => setTimeout(resolve, 250));
        }
      }

      if (latestRegistry) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('atideto-students-updated', { detail: latestRegistry }));
        }
        try {
          await saveCloudStudents(latestRegistry);
        } catch {
          /* cloud retry next sync */
        }
        onSyncComplete?.();
      }

      setProgress({ done: targets.length, total: targets.length, currentName: '' });

      if (cancelRequestedRef.current) {
        toast.info(`Stopped after sending ${successCount} offer letter${successCount === 1 ? '' : 's'}.`);
      } else if (errorCount === 0 && successCount > 0) {
        toast.success(
          `Offer letter${successCount === 1 ? '' : 's'} sent via Zoho Mail to ${successCount} member${successCount === 1 ? '' : 's'}!`
        );
      } else if (successCount > 0) {
        toast.warning(`Sent ${successCount} offer letter(s); ${errorCount} failed.`);
      } else if (errorCount > 0) {
        toast.error(`Failed to send offer letters (${errorCount} error${errorCount === 1 ? '' : 's'}).`);
      }
    } finally {
      setRenderTask(null);
      setSending(false);
    }
  };

  const toggleSelect = (id: string) => {
    if (sending) return;
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleFallbackDateChange = (field: 'start' | 'end', val: string) => {
    if (field === 'start') {
      setStartDateFallback(val);
    } else {
      setEndDateFallback(val);
    }
  };

  const canSend =
    !sending &&
    selectedIds.length > 0 &&
    !providerStatus.authError &&
    providerStatus.configured === true;

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 p-3 sm:p-4 backdrop-blur-xs">
      {/* Offscreen Offer Letter renderer for PDF generation */}
      {renderTask && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            opacity: 0,
            pointerEvents: 'none',
            zIndex: -1
          }}
        >
          <AuthenticOfferLetterCanvas
            key={renderTask.data.offerLetterNo}
            id={`qr-offer-pdf-${renderTask.data.offerLetterNo}`}
            containerRef={offscreenOfferRef}
            data={renderTask.data}
            scale={1}
          />
        </div>
      )}

      <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-700">
              <Send size={11} />
              Zoho Mail Offer Letter Dispatch
            </div>
            <h3 className="mt-1 truncate text-lg font-black text-slate-900">
              Send Offer Letters — {campaign.collegeName}
            </h3>
            <p className="text-xs font-semibold text-slate-500">
              {validSubmissions.length} valid email{validSubmissions.length === 1 ? '' : 's'}
              {alreadySentCount > 0 ? ` · ${alreadySentCount} already sent` : ''}
              {invalidCount > 0 ? ` · ${invalidCount} invalid/missing email skipped` : ''}
            </p>
          </div>
          <button
            type="button"
            disabled={sending}
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Zoho Mail Connection Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
              providerStatus.authError
                ? 'border-red-200 bg-red-50 text-red-800'
                : providerStatus.configured === true
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : providerStatus.configured === false
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              {providerStatus.loading ? (
                <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin" />
              ) : providerStatus.authError ? (
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-red-600" />
              ) : providerStatus.configured ? (
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0">
                <p className="font-extrabold">
                  {providerStatus.loading
                    ? 'Checking Zoho Mail SMTP connection...'
                    : providerStatus.authError
                      ? 'Admin Mail Session Unavailable'
                      : providerStatus.configured
                        ? `Zoho Mail Ready (${providerStatus.host}:${providerStatus.port})`
                        : 'Zoho Mail SMTP Not Configured'}
                </p>
                <p className="mt-0.5 text-[11px] opacity-90 break-words">
                  {providerStatus.authError
                    ? providerStatus.authError
                    : providerStatus.configured
                      ? `Sender: ${providerStatus.from}${
                          providerStatus.verified === true
                            ? ' · SMTP Login Verified'
                            : providerStatus.verifyError
                              ? ` · Verify failed: ${providerStatus.verifyError}`
                              : ''
                        }`
                      : 'Configure your Zoho Mail SMTP_USER, SMTP_PASS, and SMTP_HOST in the server .env before sending.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={providerStatus.loading || sending}
              onClick={() => checkProvider(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 bg-white/80 px-2.5 py-1.5 text-[11px] font-bold hover:bg-white disabled:opacity-50"
            >
              <RefreshCw size={12} className={providerStatus.loading ? 'animate-spin' : ''} />
              Test Zoho Connection
            </button>
          </div>

          {/* Live Progress Bar */}
          {(sending || progress.total > 0) && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-950">
                <span className="flex items-center gap-2 truncate">
                  {sending ? <Loader2 size={14} className="animate-spin text-indigo-600" /> : <CheckCircle2 size={14} className="text-emerald-600" />}
                  {sending
                    ? `Sending ${progress.done + 1} of ${progress.total}: ${progress.currentName}`
                    : `Finished: ${sentNowCount} sent${failedIds.length > 0 ? `, ${failedIds.length} failed` : ''}`}
                </span>
                <span className="font-mono text-[11px]">
                  {progress.done}/{progress.total}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/80">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                  style={{
                    width: `${progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0}%`
                  }}
                />
              </div>
            </div>
          )}

          {/* Settings + Recipient Grid */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left: Email & Offer Letter Configuration */}
            <div className="lg:col-span-6 space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                Offer Letter & Email Settings
              </h4>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Issue Date
                  </label>
                  <input
                    type="date"
                    disabled={sending}
                    value={issueDate}
                    onChange={e => setIssueDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Internship Mode
                  </label>
                  <select
                    disabled={sending}
                    value={modeOverride}
                    onChange={e => setModeOverride(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-600"
                  >
                    <option value="student">Keep Student Submitted Mode</option>
                    <option value="Industrial Hybrid">Industrial Hybrid</option>
                    <option value="Online">Online</option>
                    <option value="Offline / On-campus">Offline / On-campus</option>
                    <option value="Offline">Offline</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Start Date
                  </label>
                  <input
                    type="date"
                    disabled={sending}
                    value={startDateFallback}
                    onChange={e => handleFallbackDateChange('start', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900 outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    End Date
                  </label>
                  <input
                    type="date"
                    disabled={sending}
                    value={endDateFallback}
                    min={startDateFallback || undefined}
                    onChange={e => handleFallbackDateChange('end', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-900 outline-none focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Duration
                  </label>
                  <input
                    type="text"
                    disabled={sending}
                    placeholder="30 Days"
                    value={durationFallback}
                    onChange={e => setDurationFallback(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-900 outline-none focus:border-indigo-600"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={sending}
                  checked={overrideAllDates}
                  onChange={e => setOverrideAllDates(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                />
                Override submitted dates/duration for all selected students
              </label>

              <div>
                <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Email Subject
                </label>
                <input
                  type="text"
                  disabled={sending}
                  value={subject}
                  onChange={e => setSubject(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-600"
                />
                <p className="mt-1 text-[10px] text-slate-400">
                  Variables: <code className="font-mono">{'${name}'}</code>,{' '}
                  <code className="font-mono">{'${domain}'}</code>,{' '}
                  <code className="font-mono">{'${offer_no}'}</code>,{' '}
                  <code className="font-mono">{'${college}'}</code>
                </p>
              </div>

              <div>
                <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                  Email Message
                </label>
                <textarea
                  rows={4}
                  disabled={sending}
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-indigo-600"
                />
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-bold text-indigo-900">
                  <FileText size={14} className="shrink-0 text-indigo-600" />
                  <span>Official signed Offer Letter PDF attached to every email</span>
                </div>
                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={sending}
                    checked={syncToRegistry}
                    onChange={e => setSyncToRegistry(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  Also import pending students into Student Directory
                </label>
              </div>
            </div>

            {/* Right: Recipients Checklist */}
            <div className="lg:col-span-6 flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3.5 py-2.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
                  Recipients ({selectedIds.length} / {validSubmissions.length} selected)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setSelectedIds(validSubmissions.map(s => s.id))}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      setSelectedIds(validSubmissions.filter(s => !s.offerLetterSent).map(s => s.id))
                    }
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Unsent Only
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => setSelectedIds([])}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-slate-500 hover:bg-slate-100 disabled:opacity-40"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="max-h-[380px] flex-1 divide-y divide-slate-100 overflow-y-auto">
                {submissions.map(sub => {
                  const valid = isValidEmail(sub.email);
                  const checked = selectedIds.includes(sub.id);
                  const state = deliveryMap[sub.id];
                  const offerNo = offerNumbers.get(sub.id) || '';

                  return (
                    <label
                      key={sub.id}
                      className={`flex items-start gap-2.5 px-3.5 py-2.5 text-xs transition ${
                        valid ? 'cursor-pointer hover:bg-slate-50' : 'opacity-55 cursor-not-allowed bg-slate-50/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={!valid || sending}
                        checked={valid && checked}
                        onChange={() => toggleSelect(sub.id)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-bold text-slate-900">{sub.fullName}</span>
                          {state?.status === 'rendering' && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                              <Loader2 size={10} className="animate-spin" /> Rendering PDF
                            </span>
                          )}
                          {state?.status === 'sending' && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              <Loader2 size={10} className="animate-spin" /> Sending
                            </span>
                          )}
                          {state?.status === 'sent' && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 size={10} /> Sent
                            </span>
                          )}
                          {state?.status === 'failed' && (
                            <span
                              title={state.error}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700"
                            >
                              <XCircle size={10} /> Failed
                            </span>
                          )}
                          {(!state || state.status === 'idle') && !valid && (
                            <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              Invalid Email
                            </span>
                          )}
                          {(!state || state.status === 'idle') && valid && sub.offerLetterSent && (
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                              Sent Earlier
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] font-medium text-slate-500">
                          {sub.email || 'No email'} · {offerNo}
                        </p>
                        {state?.status === 'failed' && (
                          <p className="mt-0.5 text-[10.5px] font-semibold text-red-600 break-words">
                            {state.error}
                          </p>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <div className="text-[11px] font-semibold text-slate-500">
            {providerStatus.from
              ? `Each student receives a personalized Offer Letter PDF via Zoho Mail (${providerStatus.from}).`
              : 'Each student receives a personalized Offer Letter PDF via Zoho Mail.'}
          </div>
          <div className="flex items-center gap-2">
            {sending ? (
              <button
                type="button"
                onClick={() => {
                  cancelRequestedRef.current = true;
                  toast.info('Stopping after current email...');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-black text-red-700 hover:bg-red-100"
              >
                <XCircle size={14} />
                Stop Sending
              </button>
            ) : (
              <>
                {failedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => runDispatch(failedIds)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-black text-amber-800 hover:bg-amber-100"
                  >
                    <RotateCcw size={14} />
                    Retry Failed ({failedIds.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={!canSend}
                  onClick={() => runDispatch(selectedIds)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Mail size={14} />
                  Send Offer Letter{selectedIds.length === 1 ? '' : 's'} ({selectedIds.length})
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
