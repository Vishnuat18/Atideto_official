import React, { useState, useEffect, useRef } from 'react';
import { 
  Download, 
  Printer, 
  Sparkles, 
  CheckCircle2, 
  Palette, 
  Type, 
  FileText, 
  RotateCcw,
  ExternalLink,
  ChevronDown,
  Layers,
  Award,
  FolderGit2,
  Briefcase,
  Calendar,
  CalendarCheck,
  Clock,
  Share2,
  X,
  Maximize2,
  PauseCircle,
  PlayCircle,
  ZoomIn,
  ZoomOut,
  Plus,
  Minus,
  SlidersHorizontal,
  FileArchive,
  Loader2,
  Check,
  Save,
  Users,
  QrCode,
  Mail,
  Send
} from 'lucide-react';
import { toast } from 'sonner';
import { mailApi, MailApiError } from '@/lib/mailApi';
import {
  exportElementToA4Pdf,
  exportElementToImage,
  renderElementToPdfBlob,
  renderElementToPngBlob,
  DEFAULT_EXPORT_SCALE
} from '@/lib/exportPdfDocument';
import {
  BatchDocMode,
  BatchFormat,
  BatchFileEntry,
  BatchStudentDocFields,
  buildBatchArchiveName,
  buildBatchDocumentFilename,
  createZipArchive,
  deriveStudentDocFields,
  downloadBlob,
  formatStudentDepartment,
  getStudentAttendanceCanvasData,
  getStudentCertificateCanvasData,
  getStudentOfferLetterCanvasData,
  resolveStudentSalutation
} from '@/lib/batchDocumentExport';
import { sortStudentsList } from '@/lib/studentSorting';
import { updateStudentInDb, updateStudentsBulkInDb } from '@/lib/api';
import { saveCloudStudents } from '@/lib/cloudSync';
import { useAllThreeCertificatesDownload } from '@/components/certificates/useAllThreeCertificatesDownload';
import { 
  AuthenticCertificateCanvas,
  CertificateVariant
} from '@/components/certificates/AuthenticCertificateCanvas';
import { 
  AuthenticOfferLetterCanvas 
} from '@/components/certificates/AuthenticOfferLetterCanvas';
import { 
  AuthenticAttendanceCertificateCanvas 
} from '@/components/certificates/AuthenticAttendanceCertificateCanvas';
import { calculateWorkingDays, formatPctLabel, resolveStudentWorkingDays } from '@/lib/attendanceWorkingDays';
import { 
  FullScreenCertificateModal 
} from '@/components/certificates/FullScreenCertificateModal';
import { printOfficialDocument } from '@/lib/printDocument';
import { 
  StudentCohortRecord, 
  getStoredStudents, 
  updateStudentInRegistry, 
  bulkUpdateStudentsInRegistry,
  toggleStudentCertificateHold,
  getVerificationUrl,
  normalizeCollege
} from '@/lib/certificateStore';

import qrPlaceholderImg from '@/assets/certificates/qr-placeholder.png';
import QRCode from 'qrcode';

interface CertificateGeneratorDrawerProps {
  initialStudent?: StudentCohortRecord | null;
  mode?: 'certificate' | 'offer-letter' | 'attendance';
  certVariant?: CertificateVariant;
  onClose: () => void;
  onStudentUpdated?: (updated: StudentCohortRecord) => void;
}

interface BatchZipItem {
  student: StudentCohortRecord;
  mode: BatchDocMode;
  qrCodeUrl?: string;
  filename: string;
  fields: BatchStudentDocFields;
}

interface BatchZipSession {
  items: BatchZipItem[];
  index: number;
  files: BatchFileEntry[];
  format: BatchFormat;
  archiveName: string;
}

const BATCH_ZIP_TOAST_ID = 'batch-zip-download';

function showBatchProgressToast(done: number, total: number, label: string) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  toast.custom(
    () => (
      <div className="w-[340px] max-w-[88vw] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
        <div className="mb-2 flex items-center gap-2">
          <Loader2 className="animate-spin text-blue-600 shrink-0" size={16} />
          <span className="text-sm font-bold text-slate-900">Preparing ZIP download</span>
          <span className="ml-auto text-[11px] font-mono font-bold text-slate-500">
            {done}/{total}
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 truncate text-[11px] text-slate-500">{label}</p>
      </div>
    ),
    { id: BATCH_ZIP_TOAST_ID, duration: Infinity, position: 'bottom-right' }
  );
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

function formatDateDisplay(iso: string) {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (y && m && d && m >= 1 && m <= 12) {
      return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
    }
  }
  return iso;
}

export function computeEndDateFromDuration(startDateStr: string, durationStr: string): string {
  if (!startDateStr) return '';
  const parts = startDateStr.split('-').map(Number);
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) return startDateStr;
  const [year, month, day] = parts;

  const dLower = (durationStr || '').toLowerCase().trim();

  // University 30-working-day cohort curriculum: 2026-09-14 (or 2026-09-04) -> 2026-10-14
  if ((dLower.includes('30') && dLower.includes('day')) && (startDateStr === '2026-09-14' || startDateStr === '2026-09-04' || startDateStr === '14-09-2026' || startDateStr === '04-09-2026')) {
    return '2026-10-14';
  }

  // Match months: e.g. "1 Month", "2 Months", "3 Months", "6 Months"
  const monthMatch = dLower.match(/^(\d+)\s*(month|months|m)$/);
  if (monthMatch) {
    const count = parseInt(monthMatch[1], 10);
    const date = new Date(year, month - 1 + count, day);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Match weeks: e.g. "2 Weeks", "4 Weeks"
  const weekMatch = dLower.match(/^(\d+)\s*(week|weeks|w)$/);
  if (weekMatch) {
    const count = parseInt(weekMatch[1], 10);
    const date = new Date(year, month - 1, day + count * 7);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Match days: e.g. "15 Days", "30 Days", "45 Days", "60 Days", "90 Days"
  const dayMatch = dLower.match(/^(\d+)\s*(day|days|d)$/);
  if (dayMatch) {
    const count = parseInt(dayMatch[1], 10);
    if (count === 30 && (startDateStr === '2026-09-14' || startDateStr === '2026-09-04')) {
      return '2026-10-14';
    }
    const date = new Date(year, month - 1, day + count);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return startDateStr;
}

export function computeDurationFromDates(startStr: string, endStr: string): string {
  if (!startStr || !endStr) return '';
  const sParts = startStr.split('-').map(Number);
  const eParts = endStr.split('-').map(Number);
  if (sParts.length !== 3 || eParts.length !== 3) return '';

  const sDate = new Date(sParts[0], sParts[1] - 1, sParts[2]);
  const eDate = new Date(eParts[0], eParts[1] - 1, eParts[2]);

  const diffTime = eDate.getTime() - sDate.getTime();
  if (diffTime <= 0) return '0 Days';

  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  // University 30-working-day cohort curriculum: 2026-09-14 to 2026-10-14
  if ((startStr.includes('09-14') || startStr.includes('09-04')) && endStr.includes('10-14')) {
    return '30 Days';
  }

  const yearDiff = eParts[0] - sParts[0];
  const monthDiff = yearDiff * 12 + (eParts[1] - sParts[1]);

  if (sParts[2] === eParts[2] && monthDiff > 0) {
    return monthDiff === 1 ? '1 Month' : `${monthDiff} Months`;
  }

  if (diffDays >= 28 && diffDays <= 32) return '1 Month';
  if (diffDays >= 58 && diffDays <= 63) return '2 Months';
  if (diffDays >= 88 && diffDays <= 93) return '3 Months';
  if (diffDays >= 118 && diffDays <= 124) return '4 Months';
  if (diffDays >= 148 && diffDays <= 155) return '5 Months';
  if (diffDays >= 178 && diffDays <= 186) return '6 Months';

  if (diffDays % 7 === 0 && diffDays < 28) {
    const weeks = diffDays / 7;
    return weeks === 1 ? '1 Week' : `${weeks} Weeks`;
  }

  return `${diffDays} Days`;
}

export function computeDaysBetweenDates(startStr: string, endStr: string): number {
  if (!startStr || !endStr) return 30;
  const sParts = startStr.split('-').map(Number);
  const eParts = endStr.split('-').map(Number);
  if (sParts.length !== 3 || eParts.length !== 3) return 30;
  const sDate = new Date(sParts[0], sParts[1] - 1, sParts[2]);
  const eDate = new Date(eParts[0], eParts[1] - 1, eParts[2]);
  const diffTime = eDate.getTime() - sDate.getTime();
  if (diffTime <= 0) return 1;
  return Math.max(1, Math.round(diffTime / (1000 * 60 * 60 * 24)));
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error('Failed to encode PDF attachment'));
    reader.readAsDataURL(blob);
  });
}

export const CertificateGeneratorDrawer: React.FC<CertificateGeneratorDrawerProps> = ({
  initialStudent,
  mode: initialMode = 'certificate',
  certVariant: initialCertVariant = 'internship',
  onClose,
  onStudentUpdated
}) => {
  const [activeDocMode, setActiveDocMode] = useState<'certificate' | 'offer-letter' | 'attendance'>(initialMode);
  const [selectedCertVariant, setSelectedCertVariant] = useState<CertificateVariant>(initialCertVariant);

  useEffect(() => {
    setActiveDocMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setSelectedCertVariant(initialCertVariant);
  }, [initialCertVariant]);

  const certificateDocLabel =
    selectedCertVariant === 'course'
      ? 'Course Completion Certificate'
      : selectedCertVariant === 'project'
      ? 'Project Completion Certificate'
      : 'Internship Completion Certificate';
  const certificateFileSlug =
    selectedCertVariant === 'course'
      ? 'CourseCompletionCertificate'
      : selectedCertVariant === 'project'
      ? 'ProjectCompletionCertificate'
      : 'Certificate';
  const baseCompletionTabLabel =
    initialCertVariant === 'course' ? 'Course Certificate' : 'Completion Certificate';
  const [, setRegistryVersion] = useState(0);
  useEffect(() => {
    const refresh = () => setRegistryVersion((v) => v + 1);
    window.addEventListener('atideto-students-updated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('atideto-students-updated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const studentsList = sortStudentsList(getStoredStudents(), 'recent');
  const firstStudent = initialStudent || studentsList[0];
  const initialFields = firstStudent ? deriveStudentDocFields(firstStudent) : null;

  // Selected Student
  const [selectedStudentId, setSelectedStudentId] = useState<string>(
    firstStudent?.id || '621523205106'
  );

  // Common Form Fields
  const [studentName, setStudentName] = useState(firstStudent?.name || 'SURESH KUMAR D');
  const [salutation, setSalutation] = useState(
    firstStudent ? resolveStudentSalutation(firstStudent) : 'Mr.'
  );
  const [collegeName, setCollegeName] = useState(firstStudent?.college || 'Mahendra College of Engineering');
  const [registerNo, setRegisterNo] = useState(firstStudent?.registerNumber || firstStudent?.id || '621523205106');
  const [domain, setDomain] = useState(firstStudent?.domain || firstStudent?.course || 'FULL STACK WEB DEVELOPMENT');
  const [projectTitle, setProjectTitle] = useState(
    firstStudent?.project || firstStudent?.domain || firstStudent?.course || 'FULL STACK WEB DEVELOPMENT'
  );
  const [startDate, setStartDate] = useState(firstStudent?.startDate || '2026-09-14');
  const [endDate, setEndDate] = useState(firstStudent?.endDate || '2026-10-14');
  const [duration, setDuration] = useState(firstStudent?.duration || '30 Days');
  const [issueDate, setIssueDate] = useState(
    firstStudent?.issueDate || firstStudent?.endDate || firstStudent?.startDate || '2026-10-14'
  );
  const [verifyId, setVerifyId] = useState(initialFields?.verifyId || firstStudent?.certId || 'ATD-INT-2026-0001');
  const [offerLetterNo, setOfferLetterNo] = useState(initialFields?.offerLetterNo || firstStudent?.offerNo || 'ATD-OFL-2026-0001');
  const [studentEmail, setStudentEmail] = useState(firstStudent?.email || 'sureshkumard706@gmail.com');
  const [studentPhone, setStudentPhone] = useState(firstStudent?.phone || '+91 90473 33741');
  const [modeOfWork, setModeOfWork] = useState(firstStudent?.mode || 'Offline');
  const [udyamId, setUdyamId] = useState('UDYAM-TN-20-0242534');
  const [signatoryTitle, setSignatoryTitle] = useState('Founder, ATIDETO Technologies');

  // Attendance Certificate Specific Fields
  const [department, setDepartment] = useState(
    firstStudent ? formatStudentDepartment(firstStudent) : 'Department of Computer Science and Engineering'
  );
  const initialAutoSchedule = resolveStudentWorkingDays({
    startDate: firstStudent?.startDate || '2026-09-14',
    endDate: firstStudent?.endDate || '2026-10-14',
    duration: firstStudent?.duration || '30 Days',
    collegeName: firstStudent?.college || 'Mahendra College of Engineering',
    attendancePct: firstStudent?.attendance ?? 100,
    totalWorkingDays: firstStudent?.totalWorkingDays,
    presentDays: firstStudent?.presentDays,
    holidayCalendar: firstStudent?.holidayCalendar,
    customWorkingDays: firstStudent?.customWorkingDays,
  });
  const [isCustomWorkingDays, setIsCustomWorkingDays] = useState<boolean>(
    initialAutoSchedule.isCustom
  );
  const [totalDays, setTotalDays] = useState<number>(initialAutoSchedule.totalWorkingDays);
  const [totalDaysDraft, setTotalDaysDraft] = useState<string>(
    initialAutoSchedule.totalWorkingDays > 0 ? String(initialAutoSchedule.totalWorkingDays) : ''
  );
  const [presentDays, setPresentDays] = useState<number>(initialAutoSchedule.presentDays);
  const [presentDaysDraft, setPresentDaysDraft] = useState<string>(
    initialAutoSchedule.totalWorkingDays > 0 ? String(initialAutoSchedule.presentDays) : ''
  );
  const [attendancePct, setAttendancePct] = useState<string>(
    initialAutoSchedule.attendancePctLabel || '100%'
  );
  const [attendanceCertId, setAttendanceCertId] = useState<string>(
    initialFields?.attendanceCertId || firstStudent?.attendanceCertId || 'ATD-ATT-2026-0001'
  );

  // Customization & Typography
  const [activeStudioTab, setActiveStudioTab] = useState<'details' | 'typography' | 'presets'>('details');
  const [nameFont, setNameFont] = useState<'Cormorant Garamond' | 'Playfair Display' | 'Great Vibes' | 'Inter' | 'Cinzel' | 'Bodoni Moda'>('Cormorant Garamond');
  const [nameColor, setNameColor] = useState('#12539c');
  const [nameSize, setNameSize] = useState(58);
  const [themePreset, setThemePreset] = useState<'navy-gold' | 'executive' | 'modern-blue' | 'classic-serif'>('navy-gold');

  // Internship Certificate Granular Sizing Options
  const [overallScale, setOverallScale] = useState<number>(1.0);
  const [logoHeight, setLogoHeight] = useState<number>(98);
  const [certTitleSize, setCertTitleSize] = useState<number>(44);
  const [domainFontSize, setDomainFontSize] = useState<number>(17);
  const [domainMarginTop, setDomainMarginTop] = useState<number>(38);
  const [domainMarginBottom, setDomainMarginBottom] = useState<number>(16);
  const [bodyFontSize, setBodyFontSize] = useState<number>(19);
  const [qrSize, setQrSize] = useState<number>(120);
  const [metaFontSize, setMetaFontSize] = useState<number>(15);
  const [footerFontSize, setFooterFontSize] = useState<number>(14);

  const handleIncreaseOverallScale = () => {
    setOverallScale((prev) => {
      const next = Math.min(1.30, Number((prev + 0.05).toFixed(2)));
      toast.success(`Overall certificate content scale increased to ${Math.round(next * 100)}%`);
      return next;
    });
  };

  const handleDecreaseOverallScale = () => {
    setOverallScale((prev) => {
      const next = Math.max(0.75, Number((prev - 0.05).toFixed(2)));
      toast.success(`Overall certificate content scale decreased to ${Math.round(next * 100)}%`);
      return next;
    });
  };

  const handleResetSizing = () => {
    setOverallScale(1.0);
    setLogoHeight(82);
    setCertTitleSize(40);
    setNameSize(52);
    setDomainFontSize(14);
    setDomainMarginTop(38);
    setDomainMarginBottom(16);
    setBodyFontSize(15.5);
    setQrSize(88);
    setMetaFontSize(13.5);
    setFooterFontSize(12.5);
    toast.info('Reset all certificate sizes and scaling to official defaults');
  };

  // QR Code Image Data URL
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [isExporting, setIsExporting] = useState(false);
  const [isSavingDetails, setIsSavingDetails] = useState(false);
  const [isApplyingBatch, setIsApplyingBatch] = useState(false);
  const [showFullViewModal, setShowFullViewModal] = useState<boolean>(false);
  const [showSendOfferModal, setShowSendOfferModal] = useState<boolean>(false);
  const [sendOfferTargetEmail, setSendOfferTargetEmail] = useState<string>('');
  const [sendOfferSubject, setSendOfferSubject] = useState<string>('');
  const [sendOfferMessage, setSendOfferMessage] = useState<string>('');
  const [sendOfferError, setSendOfferError] = useState<string>('');
  const [isSendingSingleOffer, setIsSendingSingleOffer] = useState<boolean>(false);
  const [sendOfferSuccessInfo, setSendOfferSuccessInfo] = useState<{
    email: string;
    offerNo: string;
    sentAt: string;
  } | null>(null);

  // Batch ZIP download state
  const [showBatchZipModal, setShowBatchZipModal] = useState<boolean>(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchFormat, setBatchFormat] = useState<BatchFormat>('pdf');
  const [batchDocScope, setBatchDocScope] = useState<'current' | 'all'>('current');
  const [isBatchProcessing, setIsBatchProcessing] = useState<boolean>(false);
  const [batchRenderItem, setBatchRenderItem] = useState<BatchZipItem | null>(null);
  const batchSessionRef = useRef<BatchZipSession | null>(null);
  const batchCanvasRef = useRef<HTMLDivElement | null>(null);

  const {
    exportingStudentId: exportingAllThreeId,
    downloadAllThreeForStudent,
    AllThreeExportHost
  } = useAllThreeCertificatesDownload();

  const certContainerRef = useRef<HTMLDivElement>(null);
  const offerContainerRef = useRef<HTMLDivElement>(null);
  const attendanceContainerRef = useRef<HTMLDivElement>(null);
  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const startDateRef = useRef<HTMLInputElement>(null);
  const endDateRef = useRef<HTMLInputElement>(null);
  const issueDateRef = useRef<HTMLInputElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(760);

  // Dynamically observe container width for auto-fit responsive preview
  useEffect(() => {
    if (!previewWrapperRef.current) return;
    const updateWidth = () => {
      if (previewWrapperRef.current) {
        setContainerWidth(previewWrapperRef.current.clientWidth);
      }
    };
    updateWidth();
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    ro.observe(previewWrapperRef.current);
    window.addEventListener('resize', updateWidth);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateWidth);
    };
  }, []);

  // Compute proportional fit scale
  const isLandscape = activeDocMode === 'certificate';
  const baseWidth = isLandscape ? 1414 : 850;
  const baseHeight = isLandscape ? 1000 : 1202;
  const availWidth = Math.max(260, containerWidth - 32);
  const fitScale = Math.min(1, Math.max(0.15, availWidth / baseWidth));
  const effectiveScale = fitScale;

  // Sync when initialStudent changes
  useEffect(() => {
    if (initialStudent) {
      populateStudentData(initialStudent);
    }
  }, [initialStudent]);

  const [syncDatesToAllStudents, setSyncDatesToAllStudents] = useState<boolean>(false);
  const isBatchAllMode = selectedStudentId === 'ALL_COHORT';

  const populateStudentData = (st: StudentCohortRecord) => {
    const fields = deriveStudentDocFields(st);
    const sDate = st.startDate || '2026-09-14';
    const eDate = st.endDate || '2026-10-14';
    const resolvedDuration =
      st.duration || (st.startDate && st.endDate ? computeDurationFromDates(st.startDate, st.endDate) : '') || '30 Days';

    setSelectedStudentId(st.id);
    setStudentName(st.name);
    setCollegeName(st.college);
    setRegisterNo(st.registerNumber || st.id);
    setDomain(st.domain || st.course || 'Full Stack Web Development');
    setProjectTitle(st.project || st.domain || st.course || 'Full Stack Web Development');
    setStartDate(sDate);
    setEndDate(eDate);
    setDuration(resolvedDuration);
    setIssueDate(st.issueDate || st.endDate || st.startDate || '2026-10-14');
    setVerifyId(fields.verifyId);
    setOfferLetterNo(fields.offerLetterNo);
    setAttendanceCertId(fields.attendanceCertId);
    setStudentEmail(st.email);
    setStudentPhone(st.phone);
    setModeOfWork(st.mode || 'Offline');
    setDepartment(formatStudentDepartment(st));
    setSalutation(fields.salutation);

    const effectiveEndDate = st.endDate || '';
    const attPctVal = st.attendance !== undefined ? Number(st.attendance) : 100;
    const workCalc = resolveStudentWorkingDays({
      startDate: sDate,
      endDate: effectiveEndDate || null,
      duration: resolvedDuration,
      collegeName: st.college,
      attendancePct: attPctVal,
      totalWorkingDays: st.totalWorkingDays,
      presentDays: st.presentDays,
      holidayCalendar: st.holidayCalendar,
      customWorkingDays: st.customWorkingDays,
    });
    setIsCustomWorkingDays(workCalc.isCustom);
    setTotalDays(workCalc.totalWorkingDays);
    setTotalDaysDraft(workCalc.totalWorkingDays > 0 ? String(workCalc.totalWorkingDays) : '');
    setPresentDays(workCalc.presentDays);
    setPresentDaysDraft(workCalc.totalWorkingDays > 0 ? String(workCalc.presentDays) : '');
    setAttendancePct(workCalc.attendancePctLabel);
  };

  // Generate Stable Deterministic QR Code URL (Never changes across regenerations for the same student)
  useEffect(() => {
    let isMounted = true;
    const verificationUrl = getVerificationUrl(verifyId);
    
    QRCode.toDataURL(verificationUrl, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    })
      .then((dataUrl) => {
        if (isMounted) setQrCodeUrl(dataUrl);
      })
      .catch((err) => {
        console.warn('Local QRCode generation error, falling back to network:', err);
        const fallbackUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=8&data=${encodeURIComponent(verificationUrl)}`;
        if (isMounted) setQrCodeUrl(fallbackUrl);
      });

    return () => {
      isMounted = false;
    };
  }, [verifyId]);

  // Handle Candidate Selection from Dropdown
  const handleStudentSelect = (id: string) => {
    if (id === 'ALL_COHORT') {
      setSelectedStudentId('ALL_COHORT');
      setStudentName('All Enrolled Cohort Candidates');
      setRegisterNo(`Cohort Batch (${studentsList.length} Candidates)`);
      setCollegeName('Mahendra College of Engineering');
      setDomain('FULL STACK WEB DEVELOPMENT');
      setStartDate('2026-09-14');
      setEndDate('2026-10-14');
      setDuration('30 Days');
      setIssueDate('2026-10-14');
      const cohortCalc = calculateWorkingDays({
        startDate: '2026-09-14',
        endDate: '2026-10-14',
        duration: '30 Days',
        collegeName: 'Mahendra College of Engineering',
        attendancePct: 100,
      });
      setIsCustomWorkingDays(false);
      setTotalDays(cohortCalc.totalWorkingDays);
      setTotalDaysDraft(String(cohortCalc.totalWorkingDays));
      setPresentDays(cohortCalc.presentDays);
      setPresentDaysDraft(String(cohortCalc.presentDays));
      setAttendancePct(cohortCalc.attendancePctLabel);
      toast.info(`Switched to Batch Cohort Mode (${studentsList.length} Students)`);
      return;
    }
    const found = studentsList.find(s => s.id === id);
    if (found) {
      setSendOfferSuccessInfo(null);
      populateStudentData(found);
      toast.success(`Loaded credentials for ${found.name}`);
    }
  };

  const getEffectiveWorkingDaysValues = () => {
    const parsedTot = parseInt(totalDaysDraft, 10);
    const effectiveTotal = Math.max(
      1,
      totalDaysDraft.trim() !== '' && Number.isFinite(parsedTot) && parsedTot > 0
        ? parsedTot
        : totalDays || attendanceSchedule.totalWorkingDays || 1
    );
    const parsedPres = parseInt(presentDaysDraft, 10);
    const rawPresent =
      presentDaysDraft.trim() !== '' && Number.isFinite(parsedPres)
        ? parsedPres
        : presentDays;
    const effectivePresent = Math.min(effectiveTotal, Math.max(0, rawPresent));
    const effectivePctNum =
      effectiveTotal > 0 ? Math.round((effectivePresent / effectiveTotal) * 1000) / 10 : 0;
    return {
      totalWorkingDays: effectiveTotal,
      presentDays: effectivePresent,
      attendancePctNum: effectivePctNum,
      attendancePctLabel: formatPctLabel(effectivePctNum),
    };
  };

  // Quick Action: Apply current dates, duration & issue date to ALL students in registry
  const handleApplyDatesToAllStudents = async () => {
    const allIds = studentsList.map(s => s.id);
    const working = getEffectiveWorkingDaysValues();
    const updates = {
      startDate,
      endDate,
      duration,
      issueDate,
      college: collegeName,
      domain,
      ...(isCustomWorkingDays
        ? {
            totalWorkingDays: working.totalWorkingDays,
            presentDays: working.presentDays,
            attendance: working.attendancePctNum,
            holidayCalendar: 'CUSTOM',
            customWorkingDays: true,
          }
        : {
            holidayCalendar: attendanceSchedule.calendarType,
            customWorkingDays: false,
          }),
    };
    await updateStudentsBulkInDb(allIds, updates).catch(() => false);
    toast.success(
      isCustomWorkingDays
        ? `⚡ Applied Start/End Dates, Duration & Custom Working Days (${working.presentDays}/${working.totalWorkingDays}) to all ${allIds.length} students!`
        : `⚡ Successfully applied Start Date (${startDate}), End Date (${endDate}), and Duration (${duration}) to all ${allIds.length} students!`
    );
  };

  // Apply Theme Presets
  const applyThemePreset = (preset: 'navy-gold' | 'executive' | 'modern-blue' | 'classic-serif') => {
    setThemePreset(preset);
    if (preset === 'navy-gold') {
      setNameFont('Cormorant Garamond');
      setNameColor('#12539c');
      setNameSize(42);
    } else if (preset === 'executive') {
      setNameFont('Playfair Display');
      setNameColor('#0b2545');
      setNameSize(40);
    } else if (preset === 'modern-blue') {
      setNameFont('Inter');
      setNameColor('#0066FF');
      setNameSize(38);
    } else if (preset === 'classic-serif') {
      setNameFont('Cinzel');
      setNameColor('#a8791f');
      setNameSize(39);
    }
    toast.success(`Applied ${preset.replace('-', ' ')} theme styling`);
  };

  // Check if current student's certificate is already generated
  const selectedStudent = studentsList.find(s => s.id === selectedStudentId);
  const isAlreadyGenerated = Boolean(selectedStudent?.certGenerated);

  // Resolve students belonging to the same batch (matching QR campaign form batch first, then batch/college)
  const sameBatchInfo = (() => {
    if (isBatchAllMode || !selectedStudent) {
      return {
        students: studentsList,
        isQrBatch: false,
        label: `All Students (${studentsList.length})`
      };
    }

    const qrId = String(selectedStudent.qrCampaignId || '').trim();
    if (qrId) {
      const matched = studentsList.filter(
        (s) => String(s.qrCampaignId || '').trim() === qrId
      );
      if (matched.length > 0) {
        return {
          students: matched,
          isQrBatch: true,
          label: selectedStudent.academicBatch || selectedStudent.batch || `QR Batch (${qrId.slice(0, 12)})`
        };
      }
    }

    const collegeKey = normalizeCollege(selectedStudent.college).toLowerCase();
    const batchKey = String(selectedStudent.academicBatch || selectedStudent.batch || '')
      .trim()
      .toLowerCase();

    if (batchKey) {
      const matched = studentsList.filter(
        (s) =>
          normalizeCollege(s.college).toLowerCase() === collegeKey &&
          String(s.academicBatch || s.batch || '').trim().toLowerCase() === batchKey
      );
      if (matched.length > 0) {
        return {
          students: matched,
          isQrBatch: false,
          label: selectedStudent.academicBatch || selectedStudent.batch || 'Same Batch'
        };
      }
    }

    const matchedByCollegeAndDates = studentsList.filter(
      (s) =>
        normalizeCollege(s.college).toLowerCase() === collegeKey &&
        String(s.startDate || '') === String(selectedStudent.startDate || '') &&
        String(s.endDate || '') === String(selectedStudent.endDate || '')
    );

    return {
      students: matchedByCollegeAndDates.length > 0 ? matchedByCollegeAndDates : [selectedStudent],
      isQrBatch: false,
      label: selectedStudent.college || 'Same Batch'
    };
  })();

  const attendanceSchedule = calculateWorkingDays({
    startDate,
    endDate,
    duration,
    collegeName,
    attendancePct,
  });

  const applyWorkingDaysFromSchedule = (
    nextStart: string,
    nextEnd: string,
    nextDuration: string,
    nextCollege: string,
    nextPctInput: string = attendancePct,
    options: { force?: boolean } = {}
  ) => {
    if (isCustomWorkingDays && !options.force) {
      return;
    }
    const basePct = options.force
      ? selectedStudent?.attendance !== undefined
        ? selectedStudent.attendance
        : nextPctInput
      : nextPctInput;
    const calc = calculateWorkingDays({
      startDate: nextStart,
      endDate: nextEnd,
      duration: nextDuration,
      collegeName: nextCollege,
      attendancePct: basePct,
    });
    if (calc.hasValidRange) {
      setIsCustomWorkingDays(false);
      setTotalDays(calc.totalWorkingDays);
      setTotalDaysDraft(String(calc.totalWorkingDays));
      setPresentDays(calc.presentDays);
      setPresentDaysDraft(String(calc.presentDays));
      setAttendancePct(calc.attendancePctLabel);
      if (options.force) {
        toast.info(
          `Recalculated from holidays: ${calc.presentDays} / ${calc.totalWorkingDays} working days (${calc.attendancePctLabel}).`
        );
      }
    } else if (options.force) {
      toast.error('Enter a valid Start Date and End Date to recalculate holiday working days.');
    }
  };

  const buildCurrentStudentUpdates = (): Partial<StudentCohortRecord> => {
    const working = getEffectiveWorkingDaysValues();
    return {
      name: studentName,
      college: collegeName,
      registerNumber: registerNo,
      department,
      mode: modeOfWork,
      domain,
      course: domain,
      ...(selectedCertVariant === 'project' ? { project: projectTitle } : {}),
      startDate,
      endDate,
      duration,
      issueDate,
      certId: verifyId,
      offerNo: offerLetterNo,
      attendanceCertId,
      email: studentEmail,
      phone: studentPhone,
      totalWorkingDays: working.totalWorkingDays,
      presentDays: working.presentDays,
      holidayCalendar: isCustomWorkingDays ? 'CUSTOM' : attendanceSchedule.calendarType,
      customWorkingDays: isCustomWorkingDays,
      attendance: working.attendancePctNum,
    };
  };

  const buildCommonBatchUpdates = () => {
    const working = getEffectiveWorkingDaysValues();
    return {
      college: collegeName,
      domain,
      course: domain,
      department,
      mode: modeOfWork,
      startDate,
      endDate,
      duration,
      issueDate,
      ...(isCustomWorkingDays
        ? {
            totalWorkingDays: working.totalWorkingDays,
            presentDays: working.presentDays,
            attendance: working.attendancePctNum,
            holidayCalendar: 'CUSTOM',
            customWorkingDays: true,
          }
        : {
            holidayCalendar: attendanceSchedule.calendarType,
            customWorkingDays: false,
          }),
    };
  };

  // Apply only working days & attendance settings (custom or holiday-auto) across the same batch
  const handleApplyWorkingDaysToSameBatch = async () => {
    const batchIds = sameBatchInfo.students.map((s) => s.id);
    if (batchIds.length === 0) {
      toast.error('No students found in the active batch.');
      return;
    }

    const working = getEffectiveWorkingDaysValues();
    try {
      setIsApplyingBatch(true);
      const batchPatch: Record<string, any> = isCustomWorkingDays
        ? {
            totalWorkingDays: working.totalWorkingDays,
            presentDays: working.presentDays,
            attendance: working.attendancePctNum,
            holidayCalendar: 'CUSTOM',
            customWorkingDays: true,
          }
        : {
            college: collegeName,
            startDate,
            endDate,
            duration,
            holidayCalendar: attendanceSchedule.calendarType,
            customWorkingDays: false,
          };

      const res = await updateStudentsBulkInDb(batchIds, batchPatch);
      const refreshedCurrent = !isBatchAllMode
        ? res.students.find((s) => s.id === selectedStudentId) || res.students[0]
        : res.students[0];
      if (refreshedCurrent && onStudentUpdated) {
        onStudentUpdated(refreshedCurrent);
      }

      toast.success(
        isCustomWorkingDays
          ? `Applied custom working days (${working.presentDays} out of ${working.totalWorkingDays}, ${working.attendancePctLabel}) to all ${batchIds.length} students in ${sameBatchInfo.label}.`
          : `Synced holiday-calculated working days (${attendanceSchedule.totalWorkingDays} days) across ${batchIds.length} students in ${sameBatchInfo.label}.`
      );
    } catch (err) {
      console.error('[Studio] Failed to apply working days to batch:', err);
      toast.error('Could not apply working days to the batch.');
    } finally {
      setIsApplyingBatch(false);
    }
  };

  // Save updated common & student details to local registry, Cloud RTDB, and MySQL
  const handleSaveCommonDetails = async () => {
    try {
      setIsSavingDetails(true);
      if (isBatchAllMode) {
        const allIds = studentsList.map((s) => s.id);
        const commonUpdates = buildCommonBatchUpdates();
        const res = await updateStudentsBulkInDb(allIds, commonUpdates);
        if (onStudentUpdated && res.students[0]) {
          onStudentUpdated(res.students[0]);
        }
        toast.success(`Saved common details across all ${allIds.length} students.`);
        return;
      }

      const updates = buildCurrentStudentUpdates();
      await updateStudentInDb(selectedStudentId, updates);
      const refreshed = getStoredStudents().find((s) => s.id === selectedStudentId);
      if (refreshed && onStudentUpdated) {
        onStudentUpdated(refreshed);
      }
      toast.success(`Saved updated information for ${studentName}.`);
    } catch (err) {
      console.error('[Studio] Failed to save student details:', err);
      toast.error('Failed to save details. Please try again.');
    } finally {
      setIsSavingDetails(false);
    }
  };

  // Apply updated common details (college, domain, dates, duration, dept, mode) across all students in the same QR/cohort batch
  const handleApplyCommonDetailsToSameBatch = async () => {
    const batchIds = sameBatchInfo.students.map((s) => s.id);
    if (batchIds.length === 0) {
      toast.error('No students found in the active batch.');
      return;
    }

    try {
      setIsApplyingBatch(true);
      if (!isBatchAllMode && selectedStudentId) {
        await updateStudentInDb(selectedStudentId, buildCurrentStudentUpdates());
      }

      const commonUpdates = buildCommonBatchUpdates();
      const res = await updateStudentsBulkInDb(batchIds, commonUpdates);
      const refreshedCurrent = !isBatchAllMode
        ? res.students.find((s) => s.id === selectedStudentId) || res.students[0]
        : res.students[0];
      if (refreshedCurrent && onStudentUpdated) {
        onStudentUpdated(refreshedCurrent);
      }
      const working = getEffectiveWorkingDaysValues();
      toast.success(
        isCustomWorkingDays
          ? `Applied common details + custom working days (${working.presentDays}/${working.totalWorkingDays}) to ${batchIds.length} student${
              batchIds.length === 1 ? '' : 's'
            } in ${sameBatchInfo.label}.`
          : `Applied common details (${domain}, ${startDate} → ${endDate}, ${duration}) to ${batchIds.length} student${
              batchIds.length === 1 ? '' : 's'
            } in ${sameBatchInfo.label}.`
      );
    } catch (err) {
      console.error('[Studio] Failed to apply common details to batch:', err);
      toast.error('Could not apply common details to the batch.');
    } finally {
      setIsApplyingBatch(false);
    }
  };

  // Save / Issue / Regenerate Document
  const handleSaveAndIssue = () => {
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);
    const completionPatch: Partial<StudentCohortRecord> =
      activeDocMode === 'offer-letter'
        ? { offerLetterStatus: 'sent', offerLetterDate: todayDate }
        : activeDocMode === 'attendance'
        ? { attendanceCertificateStatus: 'generated', attendanceCertificateDate: todayDate }
        : selectedCertVariant === 'course'
        ? { courseCompletionStatus: 'certified', courseCompletionDate: todayDate }
        : selectedCertVariant === 'project'
        ? { projectCompletionStatus: 'certified', projectCompletionDate: todayDate }
        : { internshipCompletionStatus: 'certified', internshipCompletionDate: todayDate };

    if (isBatchAllMode || syncDatesToAllStudents) {
      const allIds = studentsList.map(s => s.id);
      const working = getEffectiveWorkingDaysValues();
      const updates = {
        college: collegeName,
        domain,
        course: domain,
        department,
        mode: modeOfWork,
        startDate,
        endDate,
        duration,
        issueDate,
        ...(isCustomWorkingDays
          ? {
              totalWorkingDays: working.totalWorkingDays,
              presentDays: working.presentDays,
              attendance: working.attendancePctNum,
              holidayCalendar: 'CUSTOM',
              customWorkingDays: true,
            }
          : {
              holidayCalendar: attendanceSchedule.calendarType,
              customWorkingDays: false,
            }),
        status: 'active' as const,
        certGenerated: true,
        sentToAdministration: true,
        certGeneratedAt: nowIso,
        ...completionPatch
      };
      const updatedList = bulkUpdateStudentsInRegistry(allIds, updates);
      void updateStudentsBulkInDb(allIds, updates).catch(() => false);
      void saveCloudStudents(updatedList).catch(() => false);
      if (onStudentUpdated && updatedList[0]) {
        onStudentUpdated(updatedList[0]);
      }
      toast.success(`⚡ Successfully updated and generated documents for all ${allIds.length} candidates across Student Administration!`);
      return;
    }

    const isPreviouslyGenerated = Boolean(selectedStudent?.certGenerated);
    const working = getEffectiveWorkingDaysValues();
    const singleUpdates: Partial<StudentCohortRecord> = {
      name: studentName,
      college: collegeName,
      registerNumber: registerNo,
      department,
      mode: modeOfWork,
      domain,
      course: domain,
      ...(selectedCertVariant === 'project' ? { project: projectTitle } : {}),
      startDate,
      endDate,
      duration,
      issueDate,
      certId: verifyId,
      offerNo: offerLetterNo,
      attendanceCertId,
      email: studentEmail,
      phone: studentPhone,
      totalWorkingDays: working.totalWorkingDays,
      presentDays: working.presentDays,
      holidayCalendar: isCustomWorkingDays ? 'CUSTOM' : attendanceSchedule.calendarType,
      customWorkingDays: isCustomWorkingDays,
      attendance: working.attendancePctNum,
      status: 'active',
      certGenerated: true,
      sentToAdministration: true,
      certGeneratedAt: nowIso,
      ...completionPatch
    };
    const updated = updateStudentInRegistry(selectedStudentId, singleUpdates);
    void updateStudentInDb(selectedStudentId, singleUpdates).catch(() => false);
    const found = updated.find(s => s.id === selectedStudentId);
    if (found && onStudentUpdated) {
      onStudentUpdated(found);
    }
    toast.success(
      isPreviouslyGenerated
        ? `Official Document successfully regenerated and updated in Student Administration for ${studentName}!`
        : `Official Document generated and sent to Student Administration for ${studentName}!`
    );
  };

  // Admin Privilege: Hold / Release Certificate
  const handleToggleHold = () => {
    if (!selectedStudentId) return;
    const isCurrentlyHeld = Boolean(selectedStudent?.certHold);
    const updated = toggleStudentCertificateHold(selectedStudentId, !isCurrentlyHeld);
    const found = updated.find(s => s.id === selectedStudentId);
    if (found && onStudentUpdated) {
      onStudentUpdated(found);
    }
    toast.success(
      !isCurrentlyHeld
        ? `Certificate placed on HOLD for ${studentName}. Withheld from student portal and public verification.`
        : `Certificate hold RELEASED for ${studentName}. Document is active.`
    );
  };

  // Open individual Offer Letter Zoho Mail dispatch dialog
  const handleOpenSendOfferModal = () => {
    if (isBatchAllMode || !selectedStudent) {
      toast.error('Select a single student to send an individual Offer Letter.');
      return;
    }
    const cleanName = studentName.trim() || 'Candidate';
    const cleanOfferNo = offerLetterNo.trim() || `ATD-OFL-${new Date().getFullYear()}-0001`;
    const cleanDomain = domain.trim() || 'Internship';
    setSendOfferTargetEmail(String(studentEmail || '').trim());
    setSendOfferSubject(`Internship Offer Letter (${cleanOfferNo}) – ${cleanName} | Atideto Technologies`);
    setSendOfferMessage(
      [
        `We are pleased to offer you an internship position in ${cleanDomain} with Atideto Technologies (issued in association with Zyrflow Technologies Pvt. Ltd.).`,
        '',
        'Your official Internship Offer Letter is attached to this email as a PDF document. Please review the internship schedule and details below and retain the attached letter for your academic and college records.',
      ].join('\n')
    );
    setSendOfferError('');
    setShowSendOfferModal(true);
  };

  // Render live Offer Letter PDF and dispatch directly via Zoho SMTP for this individual candidate
  const handleSendSingleOfferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSendingSingleOffer) return;

    const cleanEmail = String(sendOfferTargetEmail || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Please enter a valid candidate email address.';
      setSendOfferError(msg);
      toast.error(msg);
      return;
    }

    const targetEl = offerContainerRef.current;
    if (!targetEl) {
      const msg = 'Offer Letter preview canvas is not ready. Please try again.';
      setSendOfferError(msg);
      toast.error(msg);
      return;
    }

    try {
      setIsSendingSingleOffer(true);
      setSendOfferError('');

      const pdfBlob = await renderElementToPdfBlob(targetEl, {
        orientation: 'portrait',
        canonicalWidth: 850,
        canonicalHeight: 1202,
        quality: 0.88,
      });
      const pdfBase64 = await blobToBase64(pdfBlob);
      const safeName = studentName.trim().replace(/[^a-z0-9]+/gi, '_') || 'Candidate';
      const safeOfferNo = (offerLetterNo || 'ATD-OFL').trim().replace(/[^a-z0-9_-]+/gi, '_');
      const pdfFilename = `ATIDETO_Official_OfferLetter_${safeName}_${safeOfferNo}.pdf`;

      await mailApi.sendOfferLetter({
        studentName: studentName.trim(),
        email: cleanEmail,
        collegeName: collegeName.trim(),
        domain: domain.trim(),
        duration: duration.trim() || '30 Days',
        startDate,
        endDate,
        mode: modeOfWork,
        offerLetterNo: offerLetterNo.trim(),
        issueDate,
        salutation,
        subject: sendOfferSubject.trim() || undefined,
        message: sendOfferMessage.trim() || undefined,
        pdfBase64,
        pdfFilename,
      });

      const sentDateIso = new Date().toISOString().slice(0, 10);
      setStudentEmail(cleanEmail);
      const updates: Partial<StudentCohortRecord> = {
        ...buildCurrentStudentUpdates(),
        email: cleanEmail,
        offerLetterStatus: 'sent',
        offerLetterDate: sentDateIso,
      };
      await updateStudentInDb(selectedStudentId, updates).catch(() => false);
      const refreshed = getStoredStudents().find((s) => s.id === selectedStudentId);
      if (refreshed && onStudentUpdated) {
        onStudentUpdated(refreshed);
      }

      setSendOfferSuccessInfo({
        email: cleanEmail,
        offerNo: offerLetterNo.trim(),
        sentAt: sentDateIso,
      });
      setShowSendOfferModal(false);
      toast.success(`Offer Letter (${offerLetterNo}) sent via Zoho Mail to ${cleanEmail}!`);
    } catch (err) {
      const msg =
        err instanceof MailApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Failed to send Offer Letter email.';
      setSendOfferError(msg);
      toast.error(msg);
    } finally {
      setIsSendingSingleOffer(false);
    }
  };

  // Dedicated isolated print handler
  const handlePrint = () => {
    const targetEl = 
      activeDocMode === 'certificate' 
        ? certContainerRef.current 
        : activeDocMode === 'attendance'
        ? attendanceContainerRef.current 
        : offerContainerRef.current;
    if (!targetEl) return;

    printOfficialDocument(targetEl, {
      orientation: activeDocMode === 'certificate' ? 'landscape' : 'portrait',
      title: activeDocMode === 'certificate' 
        ? `Official_${certificateFileSlug}_${studentName}` 
        : activeDocMode === 'attendance'
        ? `Official_Attendance_Certificate_${studentName}`
        : `Official_OfferLetter_${studentName}`
    });
  };

  // Download High-Resolution PNG (Optimized under 2MB for fast loading)
  const handleDownloadPng = async () => {
    const targetEl = 
      activeDocMode === 'certificate' 
        ? certContainerRef.current 
        : activeDocMode === 'attendance'
        ? attendanceContainerRef.current 
        : offerContainerRef.current;
    if (!targetEl) return;

    try {
      setIsExporting(true);
      const cleanName = studentName.trim().replace(/\s+/g, '_');
      const filename = activeDocMode === 'certificate' 
        ? `ATIDETO_${certificateFileSlug}_${cleanName}_${verifyId}.png`
        : activeDocMode === 'attendance'
        ? `ATIDETO_AttendanceCertificate_${cleanName}_${attendanceCertId.replace(/\//g, '_')}.png`
        : `ATIDETO_OfferLetter_${cleanName}_${offerLetterNo.replace(/\//g, '_')}.png`;

      await exportElementToImage(targetEl, {
        filename,
        canonicalWidth: baseWidth,
        canonicalHeight: baseHeight
      });
    } catch (err) {
      console.error('Download PNG failed:', err);
      toast.dismiss();
      toast.error('Failed to export PNG. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  // Download Official PDF (Compressed under 2MB for fast loading)
  const handleDownloadPdf = async () => {
    const targetEl = 
      activeDocMode === 'certificate' 
        ? certContainerRef.current 
        : activeDocMode === 'attendance'
        ? attendanceContainerRef.current 
        : offerContainerRef.current;
    if (!targetEl) return;

    try {
      setIsExporting(true);
      const cleanName = studentName.trim().replace(/\s+/g, '_');
      const filename = activeDocMode === 'certificate' 
        ? `ATIDETO_Official_${certificateFileSlug}_${cleanName}.pdf`
        : activeDocMode === 'attendance'
        ? `ATIDETO_Official_AttendanceCertificate_${cleanName}.pdf`
        : `ATIDETO_Official_OfferLetter_${cleanName}.pdf`;

      await exportElementToA4Pdf(targetEl, {
        filename,
        orientation: activeDocMode === 'certificate' ? 'landscape' : 'portrait',
        canonicalWidth: baseWidth,
        canonicalHeight: baseHeight
      });
    } catch (err) {
      console.error('Download PDF failed:', err);
      toast.error('Failed to export PDF.');
    } finally {
      setIsExporting(false);
    }
  };

  // ── Batch ZIP download ────────────────────────────────────────────────
  const handleOpenBatchZip = () => {
    if (studentsList.length === 0) {
      toast.error('No students available for batch download.');
      return;
    }
    setBatchSelectedIds(studentsList.map((s) => s.id));
    setShowBatchZipModal(true);
  };

  const toggleBatchStudent = (id: string) => {
    setBatchSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]
    );
  };

  const handleStartBatchZip = async () => {
    if (isBatchProcessing) return;
    const selectedStudents = studentsList.filter((s) => batchSelectedIds.includes(s.id));
    if (selectedStudents.length === 0) {
      toast.error('Select at least one student to download.');
      return;
    }

    setShowBatchZipModal(false);
    setIsBatchProcessing(true);
    showBatchProgressToast(0, selectedStudents.length, 'Preparing documents...');

    try {
      const singleMode: BatchDocMode =
        activeDocMode === 'certificate' && selectedCertVariant === 'project'
          ? 'project-certificate'
          : activeDocMode;
      const modesToExport: BatchDocMode[] =
        batchDocScope === 'all'
          ? ['certificate', 'project-certificate', 'offer-letter', 'attendance']
          : [singleMode];

      const itemsNested = await Promise.all(
        selectedStudents.map(async (st) => {
          const fields = deriveStudentDocFields(st);
          let itemQrCodeUrl: string | undefined;
          if (modesToExport.includes('certificate') || modesToExport.includes('project-certificate')) {
            try {
              itemQrCodeUrl = await QRCode.toDataURL(getVerificationUrl(fields.verifyId), {
                width: 250,
                margin: 1,
                errorCorrectionLevel: 'M',
                color: { dark: '#000000', light: '#ffffff' }
              });
            } catch {
              itemQrCodeUrl = undefined;
            }
          }
          return modesToExport.map(
            (docMode) =>
              ({
                student: st,
                mode: docMode,
                qrCodeUrl:
                  docMode === 'certificate' || docMode === 'project-certificate'
                    ? itemQrCodeUrl
                    : undefined,
                filename: buildBatchDocumentFilename(st, docMode, batchFormat),
                fields
              }) satisfies BatchZipItem
          );
        })
      );
      const items: BatchZipItem[] = itemsNested.flat();

      batchSessionRef.current = {
        items,
        index: 0,
        files: [],
        format: batchFormat,
        archiveName: buildBatchArchiveName(batchDocScope === 'all' ? 'all' : singleMode, batchFormat)
      };
      showBatchProgressToast(0, items.length, items[0].student.name);
      setBatchRenderItem(items[0]);
    } catch (err) {
      console.error('Batch ZIP preparation failed:', err);
      toast.error('Could not prepare batch documents. Please try again.', {
        id: BATCH_ZIP_TOAST_ID
      });
      setIsBatchProcessing(false);
    }
  };

  const getBatchCertificateData = (item: BatchZipItem) => {
    const base = getStudentCertificateCanvasData(item.student, item.fields);
    if (
      (item.mode === 'project-certificate' || selectedCertVariant === 'project') &&
      item.student.id === selectedStudentId
    ) {
      return {
        ...base,
        projectTitle: (projectTitle || '').trim() || base.projectTitle
      };
    }
    return base;
  };

  const getBatchOfferLetterData = (item: BatchZipItem) =>
    getStudentOfferLetterCanvasData(item.student, item.fields, modeOfWork);

  const getBatchAttendanceData = (item: BatchZipItem) =>
    getStudentAttendanceCanvasData(item.student, item.fields);

  // Sequentially render each selected document off-screen, then bundle into a ZIP.
  useEffect(() => {
    if (!batchRenderItem) return;
    const session = batchSessionRef.current;
    if (!session) return;

    let cancelled = false;

    const run = async () => {
      try {
        // Two frames lets React commit the off-screen canvas and paint its <img> nodes.
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        if (cancelled) return;

        const el = batchCanvasRef.current;
        if (!el) throw new Error('Off-screen document host was not ready.');

        const isLandscape =
          batchRenderItem.mode === 'certificate' || batchRenderItem.mode === 'project-certificate';
        const options = {
          canonicalWidth: isLandscape ? 1414 : 850,
          canonicalHeight: isLandscape ? 1000 : 1202,
          orientation: isLandscape ? ('landscape' as const) : ('portrait' as const),
          scale: DEFAULT_EXPORT_SCALE
        };

        const blob =
          session.format === 'pdf'
            ? await renderElementToPdfBlob(el, options)
            : await renderElementToPngBlob(el, options);

        if (cancelled) return;

        session.files.push({ name: batchRenderItem.filename, blob });
        const processed = session.index + 1;
        const total = session.items.length;

        if (processed < total) {
          session.index = processed;
          showBatchProgressToast(processed, total, session.items[processed].student.name);
          setBatchRenderItem(session.items[processed]);
        } else {
          showBatchProgressToast(total, total, 'Compressing ZIP archive...');
          const archive = await createZipArchive(session.files);
          if (cancelled) return;
          downloadBlob(archive, session.archiveName);
          batchSessionRef.current = null;
          setBatchRenderItem(null);
          setIsBatchProcessing(false);
          toast.success(
            `Downloaded ${total} document${total === 1 ? '' : 's'} as a ZIP archive!`,
            { id: BATCH_ZIP_TOAST_ID, duration: 4500 }
          );
        }
      } catch (err) {
        console.error('Batch ZIP export failed:', err);
        batchSessionRef.current = null;
        setBatchRenderItem(null);
        setIsBatchProcessing(false);
        toast.error('Batch ZIP download failed. Please try again.', {
          id: BATCH_ZIP_TOAST_ID
        });
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [batchRenderItem]);

  const renderSizeControl = (
    label: string,
    value: number,
    setter: (v: number) => void,
    min: number,
    max: number,
    step = 1,
    unit = 'px',
    description?: string
  ) => (
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/90 hover:border-slate-300 transition space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="font-bold text-slate-800 text-xs block truncate">{label}</span>
          {description && <p className="text-[10px] text-slate-500 leading-tight mt-0.5">{description}</p>}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setter(Math.max(min, Number((value - step).toFixed(1))))}
            className="w-6 h-6 rounded-md bg-white hover:bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-700 transition cursor-pointer active:scale-95 shadow-2xs"
            title={`Decrease ${label}`}
          >
            <Minus size={11} />
          </button>
          <span className="min-w-[46px] text-center font-mono font-bold text-blue-700 text-xs px-1.5 py-0.5 bg-white border border-slate-200 rounded-md shadow-2xs">
            {value}{unit}
          </span>
          <button
            type="button"
            onClick={() => setter(Math.min(max, Number((value + step).toFixed(1))))}
            className="w-6 h-6 rounded-md bg-white hover:bg-slate-200 border border-slate-300 flex items-center justify-center text-slate-700 transition cursor-pointer active:scale-95 shadow-2xs"
            title={`Increase ${label}`}
          >
            <Plus size={11} />
          </button>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => setter(parseFloat(e.target.value))}
        className="w-full accent-blue-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer"
      />
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-slate-50 text-slate-800 select-text overflow-hidden">
      
      {/* ───────────────────────────────────────────────────────────────── */}
      {/* DRAWER TOP BAR                                                    */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <div className="p-4 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-black shadow-md shadow-blue-500/20">
            {activeDocMode === 'offer-letter' ? (
              <Briefcase size={20} />
            ) : activeDocMode === 'attendance' ? (
              <CalendarCheck size={20} />
            ) : selectedCertVariant === 'project' ? (
              <FolderGit2 size={20} />
            ) : (
              <Award size={20} />
            )}
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900 tracking-tight flex items-center gap-2">
              <span>
                {activeDocMode === 'offer-letter' 
                  ? 'Official Offer Letter Generator' 
                  : activeDocMode === 'attendance'
                  ? 'Attendance Certificate Generator'
                  : `Official ${certificateDocLabel} Studio`}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold">
                Live Engine
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              Official ATIDETO Document Studio with 1:1 ID Synchronization
            </p>
          </div>
        </div>

        {/* Mode Toggle Pills */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => {
              setActiveDocMode('certificate');
              setSelectedCertVariant(initialCertVariant === 'course' ? 'course' : 'internship');
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeDocMode === 'certificate' && selectedCertVariant !== 'project'
                ? 'bg-white text-blue-600 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Award size={13} />
            <span>{baseCompletionTabLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveDocMode('certificate');
              setSelectedCertVariant('project');
            }}
            title="Project Completion Certificate"
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeDocMode === 'certificate' && selectedCertVariant === 'project'
                ? 'bg-white text-blue-600 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderGit2 size={13} />
            <span>Project Completion</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveDocMode('offer-letter')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeDocMode === 'offer-letter'
                ? 'bg-white text-blue-600 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Briefcase size={13} />
            <span>Offer Letter</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveDocMode('attendance')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeDocMode === 'attendance'
                ? 'bg-white text-blue-600 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarCheck size={13} />
            <span>Attendance Certificate</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 hover:bg-slate-100 rounded-xl text-slate-500 hover:text-slate-900 transition cursor-pointer"
          title="Close Generator"
        >
          <X size={18} />
        </button>
      </div>

      {/* ───────────────────────────────────────────────────────────────── */}
      {/* WORKSPACE SPLIT: LEFT CONFIG FORM | RIGHT LIVE DOCUMENT PREVIEW  */}
      {/* ───────────────────────────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6">

        {/* TOP CANDIDATE SELECTOR & QUICK ISSUE BAR (Exact Reference Styling) */}
        <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex flex-wrap lg:flex-nowrap items-center justify-between gap-5">
          {/* Left: Candidate Selector */}
          <div className="w-full sm:w-80 shrink-0">
            <label className="block text-[11px] font-black text-slate-800 uppercase tracking-wider mb-2 leading-tight">
              SELECT ENROLLED CANDIDATE<br />TO GENERATE
            </label>
            <div className="relative">
              <select
                value={selectedStudentId}
                onChange={(e) => handleStudentSelect(e.target.value)}
                className="w-full appearance-none pl-3.5 pr-10 py-2.5 rounded-xl bg-white border border-blue-500 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition cursor-pointer shadow-xs"
              >
                <option value="ALL_COHORT" className="font-extrabold text-blue-700 bg-blue-50">
                  👥 All Candidates ({studentsList.length} Students) — Batch Cohort Mode
                </option>
                {studentsList.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} — {st.id} ({st.domain || 'Engineering'}) {st.certHold ? '[HELD]' : st.certGenerated ? '[ISSUED]' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-700 pointer-events-none" />
            </div>
            {isBatchAllMode && (
              <div className="mt-2 p-2 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 font-bold flex items-center justify-between gap-2 shadow-2xs">
                <span className="flex items-center gap-1.5">
                  <Sparkles size={13} className="text-blue-600 shrink-0" />
                  <span>Batch Cohort Mode: Changes apply to all {studentsList.length} students</span>
                </span>
                <span className="bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-md font-mono">
                  {studentsList.length} Active
                </span>
              </div>
            )}
          </div>

          {/* Right: Actions & Status matching reference image */}
          <div className="flex flex-wrap items-center gap-3.5 flex-1 justify-start lg:justify-end">
            {/* Orange Regenerate Button */}
            <button
              type="button"
              onClick={handleSaveAndIssue}
              className={`px-5 py-3 rounded-2xl text-white font-black text-xs transition flex items-center gap-2 shadow-sm cursor-pointer ${
                isBatchAllMode || syncDatesToAllStudents
                  ? 'bg-blue-600 hover:bg-blue-500'
                  : isAlreadyGenerated 
                  ? 'bg-[#d97706] hover:bg-[#b45309]' 
                  : 'bg-emerald-600 hover:bg-emerald-500'
              }`}
              title={
                isBatchAllMode || syncDatesToAllStudents
                  ? `Update All ${studentsList.length} Candidates in Administration`
                  : isAlreadyGenerated 
                  ? 'Regenerate Document & Push Updates' 
                  : 'Generate & Send to Student Administration'
              }
            >
              {isBatchAllMode || syncDatesToAllStudents ? (
                <>
                  <Sparkles size={15} className="shrink-0" />
                  <span>Update All {studentsList.length} Candidates in Administration</span>
                </>
              ) : isAlreadyGenerated ? (
                <>
                  <RotateCcw size={15} className="shrink-0" />
                  <span>Regenerate & Update Administration</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={15} className="shrink-0" />
                  <span>Generate & Send to Student Administration</span>
                </>
              )}
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="w-11 h-11 rounded-2xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-800 flex items-center justify-center transition cursor-pointer shrink-0 shadow-xs"
              title="Print Official Document"
            >
              <Printer size={16} />
            </button>

            {/* Status Indicator */}
            {isAlreadyGenerated && (
              <div className="flex items-center gap-2 text-xs font-bold text-[#059669] shrink-0">
                <CheckCircle2 size={16} className="text-[#059669] shrink-0" />
                <span>Official credential generated and active in student portal. Only Admin can regenerate.</span>
              </div>
            )}

            {/* Admin Privilege: Hold / Release Certificate */}
            <button
              type="button"
              onClick={handleToggleHold}
              className={`px-3.5 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer border shadow-2xs ${
                selectedStudent?.certHold
                  ? 'bg-rose-50 text-rose-700 border-rose-300 hover:bg-rose-100'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
              title="Admin privilege: Toggle Certificate Hold for Student Portal & Verification"
            >
              {selectedStudent?.certHold ? (
                <>
                  <PlayCircle size={14} className="text-rose-600 shrink-0" />
                  <span>On Hold (Click to Release)</span>
                </>
              ) : (
                <>
                  <PauseCircle size={14} className="text-slate-500 shrink-0" />
                  <span>Hold Certificate</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* STUDIO TABS: DETAILS | TYPOGRAPHY | PRESETS */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveStudioTab('details')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeStudioTab === 'details'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <FileText size={13} />
            <span>Document Details & Content</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveStudioTab('typography')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeStudioTab === 'typography'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Type size={13} />
            <span>Typography & Styles</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveStudioTab('presets')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
              activeStudioTab === 'presets'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Palette size={13} />
            <span>Theme Presets</span>
          </button>
        </div>

        {/* TAB 1: FORM INPUTS */}
        {activeStudioTab === 'details' && (
          <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4 text-xs">
            
            {/* General Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Recipient Student Name</label>
                <input
                  type="text"
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Register No / Roll No</label>
                <input
                  type="text"
                  value={registerNo}
                  onChange={(e) => setRegisterNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">College / Institution</label>
                <input
                  type="text"
                  value={collegeName}
                  onChange={(e) => {
                    const nextCollege = e.target.value;
                    setCollegeName(nextCollege);
                    applyWorkingDaysFromSchedule(startDate, endDate, duration, nextCollege);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Internship Domain / Track</label>
                <input
                  type="text"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-blue-700 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              {activeDocMode === 'certificate' && selectedCertVariant === 'project' && (
                <div className="space-y-1 sm:col-span-2 lg:col-span-4">
                  <label className="font-bold text-slate-700">
                    Project Title <span className="text-[11px] font-medium text-sky-700">(Centered on Project Completion Certificate)</span>
                  </label>
                  <input
                    type="text"
                    value={projectTitle}
                    onChange={(e) => setProjectTitle(e.target.value)}
                    placeholder="e.g. AI-Powered Smart Attendance & Enterprise Analytics ERP"
                    className="w-full px-3 py-2 rounded-lg bg-sky-50/60 border border-sky-300 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-sky-600"
                  />
                </div>
              )}
            </div>

            {/* Dates & Duration with Workable Calendar Pickers and Multiple Student Update */}
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                  <Calendar size={14} className="text-blue-600" />
                  <span>Internship Schedule, Dates & Tenure</span>
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isApplyingBatch || isSavingDetails}
                    onClick={() => void handleApplyCommonDetailsToSameBatch()}
                    className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-[11px] flex items-center gap-1.5 shadow-2xs transition cursor-pointer active:scale-95"
                    title={`Apply College, Domain, Dates, Duration & Issue Date to ${sameBatchInfo.students.length} students in ${sameBatchInfo.label}`}
                  >
                    {sameBatchInfo.isQrBatch ? <QrCode size={11} /> : <Users size={11} />}
                    <span>
                      Apply to Same Batch ({sameBatchInfo.students.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleApplyDatesToAllStudents()}
                    className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-2xs transition cursor-pointer active:scale-95"
                    title="Apply current Start Date, End Date, Duration, and Issue Date to all enrolled candidates"
                  >
                    <Sparkles size={11} />
                    <span>⚡ Apply Dates to All ({studentsList.length}) Students</span>
                  </button>
                </div>
              </div>

              {/* Batch Auto-Sync Checkbox */}
              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 cursor-pointer select-none bg-blue-50/70 hover:bg-blue-50 p-2.5 rounded-xl border border-blue-200/80 transition">
                <input
                  type="checkbox"
                  checked={syncDatesToAllStudents || isBatchAllMode}
                  onChange={(e) => setSyncDatesToAllStudents(e.target.checked)}
                  className="rounded accent-blue-600 cursor-pointer w-4 h-4"
                />
                <span className="flex-1">
                  <b>Multiple Student Update:</b> Automatically apply any date or duration change to all <b>{studentsList.length} enrolled candidates</b> in real-time
                </span>
                {(syncDatesToAllStudents || isBatchAllMode) && (
                  <span className="text-[10px] bg-blue-600 text-white font-mono px-2 py-0.5 rounded-full font-bold">
                    ACTIVE
                  </span>
                )}
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Start Date */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Calendar size={13} className="text-blue-600" />
                      <span>Start Date</span>
                    </label>
                    <span className="text-[10px] text-blue-600 font-mono font-bold">Click to pick</span>
                  </div>
                  <div className="relative">
                    <input
                      ref={startDateRef}
                      type="date"
                      value={startDate}
                      onClick={(e) => {
                        try {
                          (e.currentTarget as any).showPicker?.();
                        } catch {
                          /* fallback to native focus */
                        }
                      }}
                      onChange={(e) => {
                        const newStart = e.target.value;
                        setStartDate(newStart);
                        if (newStart && endDate) {
                          applyWorkingDaysFromSchedule(newStart, endDate, duration, collegeName);
                        }
                        if (syncDatesToAllStudents || isBatchAllMode) {
                          bulkUpdateStudentsInRegistry(studentsList.map(s => s.id), {
                            startDate: newStart
                          });
                        }
                      }}
                      className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 cursor-pointer shadow-xs text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (startDateRef.current) {
                          if (typeof startDateRef.current.showPicker === 'function') {
                            try { startDateRef.current.showPicker(); } catch { startDateRef.current.focus(); }
                          } else {
                            startDateRef.current.focus();
                          }
                        }
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-blue-600 rounded transition cursor-pointer"
                      title="Choose Start Date"
                    >
                      <Calendar size={15} />
                    </button>
                  </div>
                </div>

                {/* End Date */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Calendar size={13} className="text-emerald-600" />
                      <span>End Date</span>
                    </label>
                    <span className="text-[10px] text-emerald-600 font-semibold">Editable</span>
                  </div>
                  <div className="relative">
                    <input
                      ref={endDateRef}
                      type="date"
                      value={endDate}
                      onClick={(e) => {
                        try {
                          (e.currentTarget as any).showPicker?.();
                        } catch {
                          /* fallback to native focus */
                        }
                      }}
                      onChange={(e) => {
                        const newEnd = e.target.value;
                        setEndDate(newEnd);
                        if (startDate && newEnd) {
                          applyWorkingDaysFromSchedule(startDate, newEnd, duration, collegeName);
                        }
                        if (syncDatesToAllStudents || isBatchAllMode) {
                          bulkUpdateStudentsInRegistry(studentsList.map(s => s.id), {
                            endDate: newEnd
                          });
                        }
                      }}
                      className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 cursor-pointer shadow-xs text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (endDateRef.current) {
                          if (typeof endDateRef.current.showPicker === 'function') {
                            try { endDateRef.current.showPicker(); } catch { endDateRef.current.focus(); }
                          } else {
                            endDateRef.current.focus();
                          }
                        }
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-emerald-600 rounded transition cursor-pointer"
                      title="Choose End Date"
                    >
                      <Calendar size={15} />
                    </button>
                  </div>
                </div>

                {/* Duration */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Clock size={13} className="text-amber-600" />
                      <span>Duration</span>
                    </label>
                    <span className="text-[10px] text-amber-600 font-semibold">Manual / Custom</span>
                  </div>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => {
                      const newDur = e.target.value;
                      setDuration(newDur);
                      if (syncDatesToAllStudents || isBatchAllMode) {
                        bulkUpdateStudentsInRegistry(studentsList.map(s => s.id), {
                          duration: newDur
                        });
                      }
                    }}
                    placeholder="e.g. 30 Days"
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 shadow-xs text-xs"
                  />
                </div>

                {/* Issue Date */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Calendar size={13} className="text-purple-600" />
                      <span>Issue Date</span>
                    </label>
                    <span className="text-[10px] text-purple-600 font-mono font-bold">Click to pick</span>
                  </div>
                  <div className="relative">
                    <input
                      ref={issueDateRef}
                      type="date"
                      value={issueDate}
                      onClick={(e) => {
                        try {
                          (e.currentTarget as any).showPicker?.();
                        } catch {
                          /* fallback to native focus */
                        }
                      }}
                      onChange={(e) => {
                        const newIssue = e.target.value;
                        setIssueDate(newIssue);
                        if (syncDatesToAllStudents || isBatchAllMode) {
                          bulkUpdateStudentsInRegistry(studentsList.map(s => s.id), {
                            issueDate: newIssue
                          });
                        }
                      }}
                      className="w-full pl-3 pr-9 py-2 rounded-lg bg-slate-50 border border-slate-300 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-blue-600 cursor-pointer shadow-xs text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (issueDateRef.current) {
                          if (typeof issueDateRef.current.showPicker === 'function') {
                            try { issueDateRef.current.showPicker(); } catch { issueDateRef.current.focus(); }
                          } else {
                            issueDateRef.current.focus();
                          }
                        }
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-purple-600 rounded transition cursor-pointer"
                      title="Choose Issue Date"
                    >
                      <Calendar size={15} />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quick Duration Preset Chips */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
                  <Clock size={12} className="text-slate-400" />
                  Duration Presets:
                </span>
                {[
                  { label: '30 Days', dur: '30 Days' },
                  { label: '15 Days', dur: '15 Days' },
                  { label: '1 Month', dur: '1 Month' },
                  { label: '2 Months', dur: '2 Months' },
                  { label: '3 Months', dur: '3 Months' },
                  { label: '6 Months', dur: '6 Months' }
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDuration(preset.dur);
                      if (syncDatesToAllStudents || isBatchAllMode) {
                        bulkUpdateStudentsInRegistry(studentsList.map(s => s.id), {
                          duration: preset.dur
                        });
                        toast.success(`Applied ${preset.dur} duration to all ${studentsList.length} students!`);
                      } else {
                        toast.info(`Updated duration to ${preset.dur}`);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer border ${
                      duration.toLowerCase() === preset.dur.toLowerCase()
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Attendance Certificate Specific Fields */}
            {activeDocMode === 'attendance' && (() => {
              const effectiveWorking = getEffectiveWorkingDaysValues();
              const typedPresentNum = parseInt(presentDaysDraft, 10);
              const presentExceedsTotal =
                presentDaysDraft.trim() !== '' &&
                Number.isFinite(typedPresentNum) &&
                typedPresentNum > effectiveWorking.totalWorkingDays;

              return (
                <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-200/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-extrabold text-blue-900 text-xs flex flex-wrap items-center gap-1.5">
                      <CalendarCheck size={14} />
                      <span>Attendance Certificate Specific Parameters</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          isCustomWorkingDays
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {isCustomWorkingDays ? 'Custom Working Days' : 'Auto (Holiday Schedule)'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          applyWorkingDaysFromSchedule(
                            startDate,
                            endDate,
                            duration,
                            collegeName,
                            attendancePct,
                            { force: true }
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-blue-200 text-[11px] font-bold text-blue-700 hover:bg-blue-100/70 transition cursor-pointer"
                        title="Reset and recalculate working days excluding Sundays and official holidays"
                      >
                        <RotateCcw size={11} />
                        <span>
                          {isCustomWorkingDays && attendanceSchedule.hasValidRange
                            ? `Reset to Auto (${attendanceSchedule.totalWorkingDays})`
                            : 'Recalculate'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isApplyingBatch || isSavingDetails}
                        onClick={() => void handleApplyWorkingDaysToSameBatch()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-[11px] font-bold text-white transition cursor-pointer shadow-2xs"
                        title={`Apply working days (${effectiveWorking.presentDays}/${effectiveWorking.totalWorkingDays}) to all ${sameBatchInfo.students.length} students in ${sameBatchInfo.label}`}
                      >
                        <Users size={11} />
                        <span>Apply to Batch ({sameBatchInfo.students.length})</span>
                      </button>
                    </div>
                  </div>

                  {attendanceSchedule.hasValidRange && (
                    <div className="rounded-lg bg-white/90 border border-blue-200/70 px-3 py-2 text-[11px] text-slate-700 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold">
                          {attendanceSchedule.calendarLabel}
                        </span>
                        <span className="font-mono font-semibold text-slate-800">
                          {attendanceSchedule.totalCalendarDays} days &minus; {attendanceSchedule.sundayCount} Sun &minus; {attendanceSchedule.holidayCount} holiday{attendanceSchedule.holidayCount === 1 ? '' : 's'} = <strong className="text-blue-700">{attendanceSchedule.totalWorkingDays} working days</strong>
                        </span>
                        {isCustomWorkingDays && (
                          <span className="font-mono font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            Custom Active: {effectiveWorking.presentDays} / {effectiveWorking.totalWorkingDays} days ({effectiveWorking.attendancePctLabel})
                          </span>
                        )}
                      </div>
                      {attendanceSchedule.holidaysExcluded.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {attendanceSchedule.holidaysExcluded.map((h) => (
                            <span
                              key={h.date}
                              className="inline-flex items-center px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-medium"
                            >
                              {h.date}: {h.name}
                            </span>
                          ))}
                        </div>
                      )}
                      {attendanceSchedule.holidaysOnSunday.length > 0 && (
                        <div className="text-[10.5px] text-slate-500">
                          Falls on Sunday (not double-deducted):{' '}
                          {attendanceSchedule.holidaysOnSunday.map((h) => `${h.date} ${h.name}`).join(', ')}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">Academic Department</label>
                      <input
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                        placeholder="e.g. Department of Computer Science and Engineering"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">
                        Total Working Days <span className="text-[10px] font-medium text-slate-500">(Custom)</span>
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={totalDaysDraft}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^\d]/g, '');
                          setTotalDaysDraft(raw);
                          if (!raw) return;
                          const tot = Math.max(1, parseInt(raw, 10) || 1);
                          setTotalDays(tot);
                          setIsCustomWorkingDays(true);
                          const currentPres =
                            presentDaysDraft.trim() !== ''
                              ? Math.max(0, parseInt(presentDaysDraft, 10) || 0)
                              : presentDays;
                          const clampedPresent = Math.min(tot, currentPres);
                          setPresentDays(clampedPresent);
                          setAttendancePct(formatPctLabel((clampedPresent / tot) * 100));
                        }}
                        onBlur={() => {
                          const parsed = parseInt(totalDaysDraft, 10);
                          const finalTot = Math.max(
                            1,
                            Number.isFinite(parsed) && parsed > 0
                              ? parsed
                              : totalDays || attendanceSchedule.totalWorkingDays || 1
                          );
                          setTotalDays(finalTot);
                          setTotalDaysDraft(String(finalTot));
                          const currentPres =
                            presentDaysDraft.trim() !== ''
                              ? Math.max(0, parseInt(presentDaysDraft, 10) || 0)
                              : presentDays;
                          const finalPres = Math.min(finalTot, currentPres);
                          setPresentDays(finalPres);
                          setPresentDaysDraft(String(finalPres));
                          setAttendancePct(formatPctLabel((finalPres / finalTot) * 100));
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                        placeholder={String(attendanceSchedule.totalWorkingDays || 'Auto')}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">
                        Attended Working Days <span className="text-[10px] font-medium text-slate-500">(Custom)</span>
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={presentDaysDraft}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^\d]/g, '');
                          setPresentDaysDraft(raw);
                          if (!raw) return;
                          const safeTot = Math.max(1, effectiveWorking.totalWorkingDays);
                          const typed = Math.max(0, parseInt(raw, 10) || 0);
                          const clamped = Math.min(safeTot, typed);
                          setPresentDays(clamped);
                          setIsCustomWorkingDays(true);
                          setAttendancePct(formatPctLabel((clamped / safeTot) * 100));
                        }}
                        onBlur={() => {
                          const safeTot = Math.max(1, effectiveWorking.totalWorkingDays);
                          const parsed = parseInt(presentDaysDraft, 10);
                          const finalPres =
                            presentDaysDraft.trim() !== '' && Number.isFinite(parsed)
                              ? Math.min(safeTot, Math.max(0, parsed))
                              : Math.min(safeTot, Math.max(0, presentDays));
                          setPresentDays(finalPres);
                          setPresentDaysDraft(String(finalPres));
                          setAttendancePct(formatPctLabel((finalPres / safeTot) * 100));
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-mono text-slate-900 focus:outline-none focus:border-blue-600"
                        placeholder="Auto"
                      />
                      {presentExceedsTotal && (
                        <p className="text-[10px] font-semibold text-amber-700">
                          Capped at Total ({effectiveWorking.totalWorkingDays}) unless Total is raised.
                        </p>
                      )}
                    </div>
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">Attendance Percentage</label>
                      <input
                        type="text"
                        value={attendancePct}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAttendancePct(val);
                          const parsed = parseFloat(val.replace('%', ''));
                          if (Number.isFinite(parsed)) {
                            const safeTot = Math.max(1, effectiveWorking.totalWorkingDays);
                            const clampedPct = Math.min(100, Math.max(0, parsed));
                            const nextPres = Math.min(
                              safeTot,
                              Math.max(0, Math.round((safeTot * clampedPct) / 100))
                            );
                            setPresentDays(nextPres);
                            setPresentDaysDraft(String(nextPres));
                            setIsCustomWorkingDays(true);
                          }
                        }}
                        onBlur={() => {
                          const safeTot = Math.max(1, effectiveWorking.totalWorkingDays);
                          const finalPres = effectiveWorking.presentDays;
                          setPresentDays(finalPres);
                          setPresentDaysDraft(String(finalPres));
                          setAttendancePct(formatPctLabel(safeTot > 0 ? (finalPres / safeTot) * 100 : 0));
                        }}
                        className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-mono font-bold text-emerald-700 focus:outline-none focus:border-blue-600"
                        placeholder="100%"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Offer Letter Specific Fields */}
            {activeDocMode === 'offer-letter' && (
              <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-200/60 space-y-3">
                <div className="font-extrabold text-blue-900 text-xs flex items-center gap-1.5">
                  <Briefcase size={14} />
                  <span>Offer Letter Addressee & Dispatch Parameters</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">Candidate Salutation</label>
                    <select
                      value={salutation}
                      onChange={(e) => setSalutation(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-bold text-slate-900"
                    >
                      <option value="Mr.">Mr.</option>
                      <option value="Ms.">Ms.</option>
                      <option value="Mrs.">Mrs.</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">Mode of Work</label>
                    <input
                      type="text"
                      value={modeOfWork}
                      onChange={(e) => setModeOfWork(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-semibold text-slate-900"
                      placeholder="Offline / Industrial Hybrid"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">Candidate Email</label>
                    <input
                      type="email"
                      value={studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-slate-900"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-bold text-slate-700">Candidate Phone</label>
                    <input
                      type="text"
                      value={studentPhone}
                      onChange={(e) => setStudentPhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 font-mono text-slate-900"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Identifiers & Registrations */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Completion Certificate ID</label>
                <input
                  type="text"
                  value={verifyId}
                  onChange={(e) => setVerifyId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-mono font-bold text-blue-700 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Offer Letter No.</label>
                <input
                  type="text"
                  value={offerLetterNo}
                  onChange={(e) => setOfferLetterNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-mono font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Attendance Certificate ID</label>
                <input
                  type="text"
                  value={attendanceCertId}
                  onChange={(e) => setAttendanceCertId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-mono font-bold text-slate-800 focus:bg-white focus:outline-none focus:border-blue-600"
                />
              </div>
            </div>

            {/* Save Details & Apply Common Details to Same Batch Action Bar */}
            <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-700">
                  {sameBatchInfo.isQrBatch ? (
                    <QrCode size={12} className="text-blue-600 shrink-0" />
                  ) : (
                    <Users size={12} className="text-slate-600 shrink-0" />
                  )}
                  <span>
                    {sameBatchInfo.isQrBatch ? 'QR Batch:' : 'Batch:'}{' '}
                    <strong className="text-slate-900">{sameBatchInfo.label}</strong> ({sameBatchInfo.students.length})
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={isSavingDetails || isApplyingBatch}
                  onClick={() => void handleSaveCommonDetails()}
                  className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer active:scale-95"
                  title="Save edited details for the current student to Administration & Database"
                >
                  {isSavingDetails ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  <span>{isSavingDetails ? 'Saving...' : 'Save Information'}</span>
                </button>

                <button
                  type="button"
                  disabled={isApplyingBatch || isSavingDetails}
                  onClick={() => void handleApplyCommonDetailsToSameBatch()}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 shadow-xs transition cursor-pointer active:scale-95"
                  title={`Apply College, Domain, Dates, Duration, Issue Date & Dept to all ${sameBatchInfo.students.length} students in this batch`}
                >
                  {isApplyingBatch ? <Loader2 size={14} className="animate-spin" /> : <Users size={14} />}
                  <span>
                    {isApplyingBatch
                      ? 'Applying...'
                      : `Apply Common Details to Same Batch (${sameBatchInfo.students.length})`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: TYPOGRAPHY STUDIO */}
        {activeStudioTab === 'typography' && (
          activeDocMode === 'certificate' ? (
            /* DEDICATED INTERNSHIP CERTIFICATE SIZING & TYPOGRAPHY SUITE */
            <div className="space-y-4">
              {/* MASTER OVERALL SCALING CARD */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-50/90 via-indigo-50/70 to-slate-50 border-2 border-blue-400/40 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
                      <SlidersHorizontal size={17} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-sm text-slate-900">Overall Certificate Scale</h4>
                        <span className="px-2.5 py-0.5 rounded-full font-mono font-bold bg-blue-600 text-white text-[11px] shadow-2xs">
                          {Math.round(overallScale * 100)}%
                        </span>
                      </div>
                      <p className="text-slate-600 text-[11px] leading-tight mt-0.5">
                        Proportionally scale all logos, title, student name, domain box, QR code & footer together
                      </p>
                    </div>
                  </div>

                  {/* Master Scale Quick Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDecreaseOverallScale}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                      title="Decrease overall certificate size by 5%"
                    >
                      <Minus size={13} className="text-red-600" />
                      <span>Decrease All (-5%)</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleIncreaseOverallScale}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                      title="Increase overall certificate size by 5%"
                    >
                      <Plus size={13} className="text-white" />
                      <span>Increase All (+5%)</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetSizing}
                      className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      title="Reset all sizes and scaling to official defaults"
                    >
                      <RotateCcw size={12} className="text-slate-500" />
                      <span>Reset to Default</span>
                    </button>
                  </div>
                </div>

                {/* Master Slider */}
                <div className="space-y-1 pt-1">
                  <input
                    type="range"
                    min="75"
                    max="130"
                    step="1"
                    value={Math.round(overallScale * 100)}
                    onChange={(e) => setOverallScale(Number(e.target.value) / 100)}
                    className="w-full accent-blue-600 h-2 bg-blue-200/70 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-bold text-slate-500 px-0.5">
                    <span>75% (Compact)</span>
                    <span className={overallScale === 1.0 ? 'text-blue-600 font-extrabold' : ''}>100% (Default Official)</span>
                    <span>130% (Spacious)</span>
                  </div>
                </div>
              </div>

              {/* GRANULAR SIZING ACCORDION / GRID */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                {/* CARD 1: STUDENT NAME & HEADING */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3 text-xs">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">Student Name & Typography</h4>
                      <p className="text-slate-500 text-[11px]">Font family, name color, and heading scale</p>
                    </div>
                    <Type size={16} className="text-blue-600" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">Font Family</label>
                      <select
                        value={nameFont}
                        onChange={(e: any) => setNameFont(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-bold text-slate-900"
                      >
                        <option value="Cormorant Garamond">Cormorant Garamond (Official)</option>
                        <option value="Playfair Display">Playfair Display</option>
                        <option value="Great Vibes">Great Vibes (Calligraphy)</option>
                        <option value="Cinzel">Cinzel (Royal Serif)</option>
                        <option value="Inter">Inter (Modern Clean)</option>
                        <option value="Bodoni Moda">Bodoni Moda</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700">Name Text Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={nameColor}
                          onChange={(e) => setNameColor(e.target.value)}
                          className="w-10 h-9 p-0.5 rounded border border-slate-300 cursor-pointer"
                        />
                        <input
                          type="text"
                          value={nameColor}
                          onChange={(e) => setNameColor(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-mono text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  {renderSizeControl('Student Name Font Size', nameSize, setNameSize, 32, 72, 1, 'px', 'Primary recipient name typography size')}
                  {renderSizeControl('Certificate Title Size', certTitleSize, setCertTitleSize, 26, 56, 1, 'px', 'Internship Completion Certificate heading font size')}
                </div>

                {/* CARD 2: HEADER INSTITUTIONAL LOGOS */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3 text-xs">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">Header Logos & Emblems</h4>
                      <p className="text-slate-500 text-[11px]">ATIDETO, MSME, Startup India & UDYAM registration</p>
                    </div>
                    <Award size={16} className="text-blue-600" />
                  </div>

                  {renderSizeControl(
                    'Header Logos Height',
                    logoHeight,
                    setLogoHeight,
                    45,
                    120,
                    1,
                    'px',
                    'Proportionally balances ATIDETO logo, MSME emblem, Startup India badge, and UDYAM registration font'
                  )}

                  <div className="p-2.5 rounded-xl bg-blue-50/50 border border-blue-200/60 text-slate-600 text-[11px] leading-relaxed">
                    💡 <strong className="text-slate-800">Proportional Layout Note:</strong> Adjusting the logo height keeps the official MSME emblem, Ashoka seal, and Startup India badge aligned at the exact same horizontal baseline across PDF, image, and print.
                  </div>
                </div>

                {/* CARD 3: DOMAIN CAPSULE BOX & MARGIN */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3 text-xs">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">Internship Domain Box</h4>
                      <p className="text-slate-500 text-[11px]">Pill typography size and vertical spacing from name</p>
                    </div>
                    <Layers size={16} className="text-blue-600" />
                  </div>

                  {renderSizeControl('Domain Pill Font Size', domainFontSize, setDomainFontSize, 10, 22, 1, 'px', 'Text size of "Internship Domain :" and selected domain')}
                  {renderSizeControl('Domain Box Top Gap from Name', domainMarginTop, setDomainMarginTop, 6, 45, 1, 'px', 'Vertical spacing between student name and domain capsule')}
                  {renderSizeControl('Domain Box Bottom Gap', domainMarginBottom, setDomainMarginBottom, 4, 30, 1, 'px', 'Vertical spacing between domain capsule and description text')}
                </div>

                {/* CARD 4: BODY PARAGRAPHS & DESCRIPTION */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3 text-xs">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">Certificate Body Description</h4>
                      <p className="text-slate-500 text-[11px]">Official recognition statement text size & readability</p>
                    </div>
                    <FileText size={16} className="text-blue-600" />
                  </div>

                  {renderSizeControl(
                    'Body Description Text Size',
                    bodyFontSize,
                    setBodyFontSize,
                    11,
                    22,
                    0.5,
                    'px',
                    'Controls font size of both recognition paragraphs and date metadata'
                  )}

                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-[11px] leading-relaxed">
                    Lines automatically wrap and maintain optimal line height (1.75) for crisp rendering on high-DPI prints.
                  </div>
                </div>

                {/* CARD 5: VERIFICATION, QR & FOOTER STRIP */}
                <div className="md:col-span-2 p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3 text-xs">
                  <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">Credentials, Verification QR & Footer</h4>
                      <p className="text-slate-500 text-[11px]">Scan QR code size, metadata font, and support footer strip</p>
                    </div>
                    <CheckCircle2 size={16} className="text-blue-600" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {renderSizeControl('Verification QR Code Size', qrSize, setQrSize, 60, 130, 2, 'px', 'Center QR code width & height')}
                    {renderSizeControl('Metadata & Signatory Font Size', metaFontSize, setMetaFontSize, 10, 18, 0.5, 'px', 'Duration, Issue Date, Verify ID & Signature')}
                    {renderSizeControl('Footer Contact Info Font Size', footerFontSize, setFooterFontSize, 9, 16, 0.5, 'px', 'Email, phone, and website footer')}
                  </div>
                </div>

              </div>
            </div>
          ) : (
            /* DEFAULT TYPOGRAPHY FOR OTHER DOCUMENTS (OFFER LETTER / ATTENDANCE) */
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4 text-xs">
              <div>
                <h4 className="font-extrabold text-sm text-slate-900">Student Name Font & Styling</h4>
                <p className="text-slate-500 text-[11px]">Select elegant fonts from Google Fonts for official document presentation</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Font Family</label>
                  <select
                    value={nameFont}
                    onChange={(e: any) => setNameFont(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-bold text-slate-900"
                  >
                    <option value="Cormorant Garamond">Cormorant Garamond (Official)</option>
                    <option value="Playfair Display">Playfair Display</option>
                    <option value="Great Vibes">Great Vibes (Calligraphy)</option>
                    <option value="Cinzel">Cinzel (Royal Serif)</option>
                    <option value="Inter">Inter (Modern Clean)</option>
                    <option value="Bodoni Moda">Bodoni Moda</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Text Color</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={nameColor}
                      onChange={(e) => setNameColor(e.target.value)}
                      className="w-10 h-9 p-0.5 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={nameColor}
                      onChange={(e) => setNameColor(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between items-center">
                    <label className="font-bold text-slate-700">Font Size ({nameSize}px)</label>
                  </div>
                  <input
                    type="range"
                    min="28"
                    max="56"
                    value={nameSize}
                    onChange={(e) => setNameSize(parseInt(e.target.value, 10))}
                    className="w-full accent-blue-600 mt-2"
                  />
                </div>
              </div>
            </div>
          )
        )}

        {/* TAB 3: DESIGN PRESETS */}
        {activeStudioTab === 'presets' && (
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3 text-xs">
            <div>
              <h4 className="font-extrabold text-sm text-slate-900">Official Theme Presets</h4>
              <p className="text-slate-500 text-[11px]">Instant design configurations for corporate and academic credentials</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'navy-gold', title: 'Royal Navy & Gold', font: 'Cormorant Garamond', col: '#12539c' },
                { id: 'executive', title: 'Executive Navy', font: 'Playfair Display', col: '#0b2545' },
                { id: 'modern-blue', title: 'Modern Azure', font: 'Inter', col: '#0066FF' },
                { id: 'classic-serif', title: 'Classic Gold', font: 'Cinzel', col: '#a8791f' }
              ].map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyThemePreset(p.id as any)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer space-y-1 ${
                    themePreset === p.id 
                      ? 'border-blue-600 bg-blue-50/50 shadow-xs' 
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <p className="font-bold text-slate-900">{p.title}</p>
                  <p className="text-[10px] text-slate-500 font-mono">{p.font}</p>
                  <div className="w-4 h-4 rounded-full mt-1 border" style={{ backgroundColor: p.col }} />
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ───────────────────────────────────────────────────────────────── */}
        {/* LIVE DOCUMENT PREVIEW CANVAS (Image 2 Parity)                     */}
        {/* ───────────────────────────────────────────────────────────────── */}
        <div ref={previewWrapperRef} className="space-y-3">
          
          {/* Header Bar with Show Full View & Print Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-2">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10b981]" />
              <span className="text-xs font-bold text-slate-900">
                {activeDocMode === 'certificate' 
                  ? `Official ${certificateDocLabel} Canvas`
                  : activeDocMode === 'attendance'
                  ? 'Official Attendance Certificate Canvas'
                  : 'Official Internship Offer Letter'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                {activeDocMode === 'certificate' ? 'A4 Landscape (1414×1000)' : 'A4 Portrait (850×1202)'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                title="Print Document"
              >
                <Printer size={13} className="text-blue-600" />
                <span>Print {activeDocMode === 'certificate' ? 'Certificate' : activeDocMode === 'attendance' ? 'Attendance Cert' : 'Offer Letter'}</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadPng}
                className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-50"
              >
                <Download size={13} className="text-blue-600" />
                <span>Download PNG</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadPdf}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                <Download size={13} />
                <span>Official PDF</span>
              </button>

              {activeDocMode === 'offer-letter' && (
                <button
                  type="button"
                  disabled={
                    isExporting ||
                    isBatchProcessing ||
                    isSendingSingleOffer ||
                    isBatchAllMode ||
                    !selectedStudent
                  }
                  onClick={handleOpenSendOfferModal}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  title={
                    isBatchAllMode
                      ? 'Select an individual student to send Offer Letter by email'
                      : 'Send this individual Official Offer Letter PDF via Zoho Mail'
                  }
                >
                  {isSendingSingleOffer ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Send size={13} />
                  )}
                  <span>
                    {isSendingSingleOffer
                      ? 'Sending...'
                      : sendOfferSuccessInfo || selectedStudent?.offerLetterStatus === 'sent'
                      ? 'Resend Offer Letter'
                      : 'Send Offer Letter'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isExporting || isBatchProcessing || Boolean(exportingAllThreeId) || isBatchAllMode || !selectedStudent}
                onClick={() => {
                  if (!selectedStudent) return;
                  const working = getEffectiveWorkingDaysValues();
                  void downloadAllThreeForStudent(
                    {
                      ...selectedStudent,
                      name: studentName,
                      college: collegeName,
                      registerNumber: registerNo,
                      department,
                      mode: modeOfWork,
                      gender:
                        salutation === 'Ms.' || salutation === 'Mrs.'
                          ? 'Female'
                          : selectedStudent.gender || 'Male',
                      domain,
                      course: domain,
                      project: (projectTitle || '').trim() || selectedStudent.project,
                      attendance: working.attendancePctNum,
                      totalWorkingDays: working.totalWorkingDays,
                      presentDays: working.presentDays,
                      holidayCalendar: isCustomWorkingDays ? 'CUSTOM' : attendanceSchedule.calendarType,
                      customWorkingDays: isCustomWorkingDays,
                      startDate,
                      endDate,
                      duration,
                      issueDate,
                      certId: verifyId,
                      offerNo: offerLetterNo,
                      attendanceCertId,
                      email: studentEmail,
                      phone: studentPhone
                    },
                    {
                      certVariant: selectedCertVariant,
                      modeOfWork,
                      nameFont,
                      nameColor,
                      nameSize,
                      signatoryTitle,
                      udyamId,
                      overallScale,
                      logoHeight,
                      certTitleSize,
                      domainFontSize,
                      domainMarginTop,
                      domainMarginBottom,
                      bodyFontSize,
                      qrSize,
                      metaFontSize,
                      footerFontSize
                    }
                  );
                }}
                className="px-4 py-2 bg-slate-900 hover:bg-black text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                title="Download Completion Certificate, Project Completion Certificate, Offer Letter, and Attendance Certificate for this student in 1 click"
              >
                {exportingAllThreeId ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Download size={13} />
                )}
                <span>{exportingAllThreeId ? 'Exporting 4 Docs...' : 'Download All 4 (PDF ZIP)'}</span>
              </button>

              <button
                type="button"
                disabled={isBatchProcessing}
                onClick={handleOpenBatchZip}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                title="Select multiple students and download all documents as a ZIP archive"
              >
                {isBatchProcessing ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <FileArchive size={13} />
                )}
                <span>{isBatchProcessing ? 'Preparing ZIP...' : 'Batch ZIP'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFullViewModal(true)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer"
                title="Open Big Popup of Full Screen Certificate"
              >
                <Maximize2 size={13} />
                <span>Show Full View</span>
              </button>
            </div>
          </div>

          {/* Actual Scaled Canvas Container */}
          <div className="w-full overflow-x-auto rounded-2xl border border-slate-800 shadow-2xl bg-slate-950 p-2 sm:p-4 flex items-center justify-center min-h-[350px]">
            <div
              style={{
                width: `${Math.round(baseWidth * effectiveScale)}px`,
                height: `${Math.round(baseHeight * effectiveScale)}px`,
                position: 'relative',
                overflow: 'hidden',
                borderRadius: '12px',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
                transition: 'width 0.12s ease-out, height 0.12s ease-out'
              }}
              className="shrink-0 bg-white"
            >
              {activeDocMode === 'certificate' && (
                <AuthenticCertificateCanvas
                  variant={selectedCertVariant}
                  containerRef={certContainerRef}
                  data={{
                    name: studentName,
                    college: collegeName,
                    id: registerNo,
                    domain: domain,
                    projectTitle: projectTitle,
                    startDate: startDate,
                    endDate: endDate,
                    duration: duration,
                    issueDate: issueDate,
                    certId: verifyId
                  }}
                  qrCodeUrl={qrCodeUrl}
                  scale={effectiveScale}
                  nameFont={nameFont}
                  nameColor={nameColor}
                  nameSize={nameSize}
                  signatoryTitle={signatoryTitle}
                  udyamId={udyamId}
                  overallScale={overallScale}
                  logoHeight={logoHeight}
                  certTitleSize={certTitleSize}
                  domainFontSize={domainFontSize}
                  domainMarginTop={domainMarginTop}
                  domainMarginBottom={domainMarginBottom}
                  bodyFontSize={bodyFontSize}
                  qrSize={qrSize}
                  metaFontSize={metaFontSize}
                  footerFontSize={footerFontSize}
                />
              )}

              {activeDocMode === 'offer-letter' && (
                <AuthenticOfferLetterCanvas
                  containerRef={offerContainerRef}
                  data={{
                    studentName,
                    collegeName,
                    studentEmail,
                    studentPhone,
                    domain,
                    duration,
                    startDate,
                    endDate,
                    offerLetterNo,
                    issueDate,
                    salutation,
                    mode: modeOfWork
                  }}
                  scale={effectiveScale}
                />
              )}

              {activeDocMode === 'attendance' && (() => {
                const working = getEffectiveWorkingDaysValues();
                return (
                  <AuthenticAttendanceCertificateCanvas
                    containerRef={attendanceContainerRef}
                    data={{
                      studentName,
                      collegeName,
                      department,
                      registerNo,
                      domain,
                      duration,
                      startDate,
                      endDate,
                      totalDays: working.totalWorkingDays,
                      totalWorkingDays: working.totalWorkingDays,
                      presentDays: working.presentDays,
                      attendancePct: working.attendancePctLabel,
                      holidayCalendar: isCustomWorkingDays ? 'CUSTOM' : attendanceSchedule.calendarType,
                      customWorkingDays: isCustomWorkingDays,
                      certId: attendanceCertId,
                      issueDate
                    }}
                    scale={effectiveScale}
                  />
                );
              })()}
            </div>
          </div>
        </div>

      </div>

      {/* Full-Screen Document Modal Popup */}
      {(() => {
        const working = getEffectiveWorkingDaysValues();
        return (
      <FullScreenCertificateModal
        isOpen={showFullViewModal}
        onClose={() => setShowFullViewModal(false)}
        docType={activeDocMode}
        certVariant={selectedCertVariant}
        data={{
          name: studentName,
          college: collegeName,
          id: registerNo,
          domain: domain,
          projectTitle: projectTitle,
          startDate: startDate,
          endDate: endDate,
          duration: duration,
          issueDate: issueDate,
          certId: verifyId
        }}
        offerLetterData={{
          studentName,
          collegeName,
          studentEmail,
          studentPhone,
          domain,
          duration,
          startDate,
          endDate,
          offerLetterNo,
          issueDate,
          salutation,
          mode: modeOfWork
        }}
        attendanceData={{
          studentName,
          collegeName,
          department,
          registerNo,
          domain,
          duration,
          startDate,
          endDate,
          totalDays: working.totalWorkingDays,
          totalWorkingDays: working.totalWorkingDays,
          presentDays: working.presentDays,
          attendancePct: working.attendancePctLabel,
          holidayCalendar: isCustomWorkingDays ? 'CUSTOM' : attendanceSchedule.calendarType,
          customWorkingDays: isCustomWorkingDays,
          certId: attendanceCertId,
          issueDate
        }}
        qrCodeUrl={qrCodeUrl}
        nameFont={nameFont}
        nameColor={nameColor}
        nameSize={nameSize}
        signatoryTitle={signatoryTitle}
        udyamId={udyamId}
        overallScale={overallScale}
        logoHeight={logoHeight}
        certTitleSize={certTitleSize}
        domainFontSize={domainFontSize}
        domainMarginTop={domainMarginTop}
        domainMarginBottom={domainMarginBottom}
        bodyFontSize={bodyFontSize}
        qrSize={qrSize}
        metaFontSize={metaFontSize}
        footerFontSize={footerFontSize}
      />
        );
      })()}

      {/* Batch ZIP Selection Modal */}
      {showBatchZipModal && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-md shadow-emerald-500/20">
                  <FileArchive size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Batch ZIP Download</h3>
                  <p className="text-xs text-slate-500">
                    Select students to export{' '}
                    {activeDocMode === 'certificate'
                      ? selectedCertVariant === 'project'
                        ? 'project completion certificates'
                        : 'completion certificates'
                      : activeDocMode === 'attendance'
                      ? 'attendance certificates'
                      : 'offer letters'}{' '}
                    as a single ZIP file.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchZipModal(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds(studentsList.map((s) => s.id))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setBatchSelectedIds([])}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Clear
                </button>
                <span className="text-xs font-bold text-slate-600">
                  {batchSelectedIds.length}/{studentsList.length} selected
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setBatchDocScope('current')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      batchDocScope === 'current'
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Current Doc
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchDocScope('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      batchDocScope === 'all'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All 4 Certs / Student
                  </button>
                </div>
                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setBatchFormat('pdf')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      batchFormat === 'pdf'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatchFormat('png')}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      batchFormat === 'png'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    PNG
                  </button>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-2">
              {studentsList.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">No enrolled students found.</p>
              ) : (
                studentsList.map((st) => {
                  const checked = batchSelectedIds.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleBatchStudent(st.id)}
                      className={`mb-1 flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                        checked
                          ? 'border-emerald-300 bg-emerald-50'
                          : 'border-transparent hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          checked
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        <Check size={13} strokeWidth={3} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold text-slate-900">
                          {st.name}
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {st.id} · {st.domain || st.college}
                        </span>
                      </span>
                      {st.certHold && (
                        <span className="shrink-0 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 border border-amber-200">
                          HELD
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
              <button
                type="button"
                onClick={() => setShowBatchZipModal(false)}
                className="px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={batchSelectedIds.length === 0}
                onClick={handleStartBatchZip}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black hover:bg-emerald-700 transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FileArchive size={14} />
                <span>Download ZIP ({batchSelectedIds.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Individual Offer Letter Email Dispatch Modal */}
      {showSendOfferModal && (
        <div
          onClick={() => !isSendingSingleOffer && setShowSendOfferModal(false)}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/55 p-3 sm:p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSendSingleOfferSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-5 py-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-indigo-700">
                  <Send size={11} />
                  <span>Individual Offer Dispatch</span>
                </div>
                <h3 className="mt-1 text-base font-black text-slate-900">
                  Send Offer Letter — {studentName}
                </h3>
                <p className="text-[11px] font-medium text-slate-500">
                  Offer No: <span className="font-mono font-bold text-slate-700">{offerLetterNo}</span> · Official A4 PDF will be attached via Zoho Mail
                </p>
              </div>
              <button
                type="button"
                disabled={isSendingSingleOffer}
                onClick={() => setShowSendOfferModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              {(sendOfferSuccessInfo || selectedStudent?.offerLetterStatus === 'sent') && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 size={14} className="shrink-0" />
                  <span>
                    Previously sent
                    {sendOfferSuccessInfo?.sentAt || selectedStudent?.offerLetterDate
                      ? ` on ${sendOfferSuccessInfo?.sentAt || selectedStudent?.offerLetterDate}`
                      : ''}
                    . Sending now will deliver an updated PDF copy.
                  </span>
                </div>
              )}

              {sendOfferError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                  {sendOfferError}
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold uppercase text-slate-600 flex items-center gap-1.5">
                  <Mail size={12} className="text-indigo-600" />
                  <span>Candidate Email *</span>
                </label>
                <input
                  type="email"
                  required
                  value={sendOfferTargetEmail}
                  onChange={(e) => setSendOfferTargetEmail(e.target.value)}
                  placeholder="candidate@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold uppercase text-slate-600">
                  Email Subject
                </label>
                <input
                  type="text"
                  value={sendOfferSubject}
                  onChange={(e) => setSendOfferSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-extrabold uppercase text-slate-600">
                  Message Body
                </label>
                <textarea
                  rows={4}
                  value={sendOfferMessage}
                  onChange={(e) => setSendOfferMessage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
              <button
                type="button"
                disabled={isSendingSingleOffer}
                onClick={() => setShowSendOfferModal(false)}
                className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSendingSingleOffer || !sendOfferTargetEmail.trim()}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black transition flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isSendingSingleOffer ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Send size={13} />
                )}
                <span>{isSendingSingleOffer ? 'Generating & Sending...' : 'Send via Zoho Mail'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Off-screen render host used only while building a batch ZIP */}
      {batchRenderItem && (
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            opacity: 0,
            pointerEvents: 'none',
            zIndex: 0
          }}
        >
          {(batchRenderItem.mode === 'certificate' || batchRenderItem.mode === 'project-certificate') && (
            <AuthenticCertificateCanvas
              key={`${batchRenderItem.student.id}-${batchRenderItem.mode}`}
              containerRef={batchCanvasRef}
              variant={
                batchRenderItem.mode === 'project-certificate'
                  ? 'project'
                  : selectedCertVariant === 'course'
                  ? 'course'
                  : 'internship'
              }
              data={getBatchCertificateData(batchRenderItem)}
              qrCodeUrl={batchRenderItem.qrCodeUrl}
              scale={1}
              nameFont={nameFont}
              nameColor={nameColor}
              nameSize={nameSize}
              signatoryTitle={signatoryTitle}
              udyamId={udyamId}
              overallScale={overallScale}
              logoHeight={logoHeight}
              certTitleSize={certTitleSize}
              domainFontSize={domainFontSize}
              domainMarginTop={domainMarginTop}
              domainMarginBottom={domainMarginBottom}
              bodyFontSize={bodyFontSize}
              qrSize={qrSize}
              metaFontSize={metaFontSize}
              footerFontSize={footerFontSize}
            />
          )}
          {batchRenderItem.mode === 'offer-letter' && (
            <AuthenticOfferLetterCanvas
              key={batchRenderItem.student.id}
              containerRef={batchCanvasRef}
              data={getBatchOfferLetterData(batchRenderItem)}
              scale={1}
            />
          )}
          {batchRenderItem.mode === 'attendance' && (
            <AuthenticAttendanceCertificateCanvas
              key={batchRenderItem.student.id}
              containerRef={batchCanvasRef}
              data={getBatchAttendanceData(batchRenderItem)}
              scale={1}
            />
          )}
        </div>
      )}

      {AllThreeExportHost}
    </div>
  );
};
