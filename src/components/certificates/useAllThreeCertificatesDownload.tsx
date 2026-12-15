import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  AuthenticCertificateCanvas,
  type CertificateVariant
} from '@/components/certificates/AuthenticCertificateCanvas';
import { AuthenticOfferLetterCanvas } from '@/components/certificates/AuthenticOfferLetterCanvas';
import { AuthenticAttendanceCertificateCanvas } from '@/components/certificates/AuthenticAttendanceCertificateCanvas';
import { preloadCertificateAssets } from '@/lib/certificateAssets';
import { getVerificationUrl, type StudentCohortRecord } from '@/lib/certificateStore';
import { DEFAULT_EXPORT_SCALE, renderElementToPdfBlob } from '@/lib/exportPdfDocument';
import {
  type BatchDocMode,
  type BatchFileEntry,
  type BatchStudentDocFields,
  buildAllFourCertificatesArchiveName,
  buildBatchDocumentFilename,
  createZipArchive,
  deriveStudentDocFields,
  downloadBlob,
  getStudentAttendanceCanvasData,
  getStudentCertificateCanvasData,
  getStudentOfferLetterCanvasData
} from '@/lib/batchDocumentExport';

export interface ThreeCertExportOptions {
  certVariant?: CertificateVariant;
  modeOfWork?: string;
  nameFont?: 'Cormorant Garamond' | 'Playfair Display' | 'Great Vibes' | 'Inter' | 'Cinzel' | 'Bodoni Moda';
  nameColor?: string;
  nameSize?: number;
  signatoryTitle?: string;
  udyamId?: string;
  overallScale?: number;
  logoHeight?: number;
  certTitleSize?: number;
  domainFontSize?: number;
  domainMarginTop?: number;
  domainMarginBottom?: number;
  bodyFontSize?: number;
  qrSize?: number;
  metaFontSize?: number;
  footerFontSize?: number;
}

interface ThreeCertQueueItem {
  student: StudentCohortRecord;
  mode: BatchDocMode;
  label: string;
  filename: string;
  fields: BatchStudentDocFields;
  qrCodeUrl?: string;
  options?: ThreeCertExportOptions;
}

interface ThreeCertSession {
  student: StudentCohortRecord;
  items: ThreeCertQueueItem[];
  index: number;
  files: BatchFileEntry[];
  archiveName: string;
}

const THREE_CERT_TOAST_ID = 'all-three-certs-download';

function showThreeCertProgressToast(done: number, total: number, studentName: string, stepLabel: string) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  toast.custom(
    () => (
      <div className="w-[340px] max-w-[88vw] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl">
        <div className="mb-2 flex items-center gap-2">
          <Loader2 className="animate-spin text-blue-600 shrink-0" size={16} />
          <div className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold text-slate-900">
              Downloading All 4 Documents
            </span>
            <span className="block truncate text-[11px] font-semibold text-slate-500">
              {studentName}
            </span>
          </div>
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
        <p className="mt-2 truncate text-[11px] text-slate-500">{stepLabel}</p>
      </div>
    ),
    { id: THREE_CERT_TOAST_ID, duration: Infinity, position: 'bottom-right' }
  );
}

/**
 * Provides a 1-click exporter that renders a student's Completion Certificate,
 * Project Completion Certificate, Offer Letter, and Attendance Certificate sequentially
 * off-screen and downloads all four PDFs bundled cleanly in a single ZIP archive.
 */
export function useAllThreeCertificatesDownload() {
  const [exportingStudentId, setExportingStudentId] = useState<string | null>(null);
  const [activeRenderItem, setActiveRenderItem] = useState<ThreeCertQueueItem | null>(null);
  const sessionRef = useRef<ThreeCertSession | null>(null);
  const offscreenCanvasRef = useRef<HTMLDivElement | null>(null);

  const downloadAllThreeForStudent = async (
    rawStudent: Partial<StudentCohortRecord> & Record<string, any>,
    options?: ThreeCertExportOptions
  ) => {
    if (!rawStudent) return;
    if (sessionRef.current) {
      toast.info('Please wait for the current certificate bundle download to finish.');
      return;
    }

    const student: StudentCohortRecord = {
      ...rawStudent,
      id: String(rawStudent.id || rawStudent.studentId || rawStudent.registerNumber || '0001'),
      studentId: String(rawStudent.studentId || rawStudent.id || rawStudent.registerNumber || '0001'),
      registerNumber: String(
        rawStudent.registerNumber || rawStudent.registerNo || rawStudent.id || rawStudent.studentId || '0001'
      ),
      name: String(rawStudent.name || rawStudent.studentName || 'Candidate'),
      email: String(rawStudent.email || ''),
      phone: String(rawStudent.phone || ''),
      college: String(rawStudent.college || 'Mahendra College of Engineering'),
      degree: String(rawStudent.degree || 'B.Tech Information Technology'),
      department: rawStudent.department ? String(rawStudent.department) : undefined,
      gender: rawStudent.gender ? String(rawStudent.gender) : undefined,
      mode: rawStudent.mode ? String(rawStudent.mode) : undefined,
      gradYear: String(rawStudent.gradYear || '2027'),
      course: String(rawStudent.course || rawStudent.domain || 'Full Stack Web Development'),
      domain: String(rawStudent.domain || rawStudent.course || 'Full Stack Web Development'),
      startDate: String(rawStudent.startDate || '2026-09-14'),
      endDate: String(rawStudent.endDate || '2026-10-14'),
      duration: String(rawStudent.duration || '30 Days'),
      mentor: String(rawStudent.mentor || 'Karthik Ramanathan (AI & Web Lead)'),
      attendance: rawStudent.attendance !== undefined ? Number(rawStudent.attendance) : 100,
      score: rawStudent.score !== undefined ? Number(rawStudent.score) : 95,
      feePaid: String(rawStudent.feePaid || '₹0'),
      feeTotal: String(rawStudent.feeTotal || 'To Be Decided by Admin'),
      paymentStatus: String(rawStudent.paymentStatus || 'Pending Admin Decision'),
      certId: String(rawStudent.certId || ''),
      offerNo: String(rawStudent.offerNo || ''),
      attendanceCertId: rawStudent.attendanceCertId ? String(rawStudent.attendanceCertId) : '',
      issueDate: String(rawStudent.issueDate || rawStudent.endDate || rawStudent.startDate || '2026-10-14'),
      status: (rawStudent.status as any) || 'active',
      tools: Array.isArray(rawStudent.tools) ? rawStudent.tools : [],
      area: Array.isArray(rawStudent.area) ? rawStudent.area : []
    };

    setExportingStudentId(student.id);
    showThreeCertProgressToast(0, 4, student.name, 'Loading official certificate assets...');

    try {
      await preloadCertificateAssets();

      const fields = deriveStudentDocFields(student);
      let qrCodeUrl: string | undefined;
      try {
        qrCodeUrl = await QRCode.toDataURL(getVerificationUrl(fields.verifyId), {
          width: 280,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#000000', light: '#ffffff' }
        });
      } catch {
        qrCodeUrl = undefined;
      }

      const items: ThreeCertQueueItem[] = [
        {
          student,
          mode: 'certificate',
          label: 'Generating Completion Certificate PDF (1/4)...',
          filename: buildBatchDocumentFilename(student, 'certificate', 'pdf'),
          fields,
          qrCodeUrl,
          options
        },
        {
          student,
          mode: 'project-certificate',
          label: 'Generating Project Completion Certificate PDF (2/4)...',
          filename: buildBatchDocumentFilename(student, 'project-certificate', 'pdf'),
          fields,
          qrCodeUrl,
          options
        },
        {
          student,
          mode: 'offer-letter',
          label: 'Generating Offer Letter PDF (3/4)...',
          filename: buildBatchDocumentFilename(student, 'offer-letter', 'pdf'),
          fields,
          options
        },
        {
          student,
          mode: 'attendance',
          label: 'Generating Attendance Certificate PDF (4/4)...',
          filename: buildBatchDocumentFilename(student, 'attendance', 'pdf'),
          fields,
          options
        }
      ];

      sessionRef.current = {
        student,
        items,
        index: 0,
        files: [],
        archiveName: buildAllFourCertificatesArchiveName(student)
      };

      showThreeCertProgressToast(0, 4, student.name, items[0].label);
      setActiveRenderItem(items[0]);
    } catch (err) {
      console.error('Failed to initialize all-4 documents export:', err);
      sessionRef.current = null;
      setActiveRenderItem(null);
      setExportingStudentId(null);
      toast.error('Could not prepare certificates for download. Please try again.', {
        id: THREE_CERT_TOAST_ID
      });
    }
  };

  useEffect(() => {
    if (!activeRenderItem) return;
    const session = sessionRef.current;
    if (!session) return;

    let cancelled = false;

    const run = async () => {
      try {
        // Wait two animation frames so React paints the off-screen canvas and images
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        if (cancelled) return;

        const el = offscreenCanvasRef.current;
        if (!el) throw new Error('Off-screen certificate renderer not ready.');

        const isLandscape =
          activeRenderItem.mode === 'certificate' || activeRenderItem.mode === 'project-certificate';
        const pdfBlob = await renderElementToPdfBlob(el, {
          canonicalWidth: isLandscape ? 1414 : 850,
          canonicalHeight: isLandscape ? 1000 : 1202,
          orientation: isLandscape ? 'landscape' : 'portrait',
          scale: DEFAULT_EXPORT_SCALE
        });

        if (cancelled) return;

        session.files.push({ name: activeRenderItem.filename, blob: pdfBlob });
        const processed = session.index + 1;
        const total = session.items.length;

        if (processed < total) {
          session.index = processed;
          showThreeCertProgressToast(
            processed,
            total,
            session.student.name,
            session.items[processed].label
          );
          setActiveRenderItem(session.items[processed]);
        } else {
          showThreeCertProgressToast(
            total,
            total,
            session.student.name,
            'Bundling all 4 PDFs into ZIP archive...'
          );
          const archive = await createZipArchive(session.files);
          if (cancelled) return;
          downloadBlob(archive, session.archiveName);
          const completedName = session.student.name;
          sessionRef.current = null;
          setActiveRenderItem(null);
          setExportingStudentId(null);
          toast.success(
            `Downloaded all 4 documents (Completion, Project Completion, Offer Letter & Attendance) for ${completedName}!`,
            { id: THREE_CERT_TOAST_ID, duration: 4500 }
          );
        }
      } catch (err) {
        console.error('All-4 documents export failed:', err);
        sessionRef.current = null;
        setActiveRenderItem(null);
        setExportingStudentId(null);
        toast.error('Failed to generate all 4 documents. Please try again.', {
          id: THREE_CERT_TOAST_ID
        });
      }
    };

    void run();

    return () => {
      cancelled = true;
    };
  }, [activeRenderItem]);

  const AllThreeExportHost = activeRenderItem ? (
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
      {(activeRenderItem.mode === 'certificate' || activeRenderItem.mode === 'project-certificate') && (
        <AuthenticCertificateCanvas
          key={`${activeRenderItem.student.id}-${activeRenderItem.mode}`}
          containerRef={offscreenCanvasRef}
          variant={
            activeRenderItem.mode === 'project-certificate'
              ? 'project'
              : activeRenderItem.options?.certVariant === 'course'
              ? 'course'
              : 'internship'
          }
          data={getStudentCertificateCanvasData(activeRenderItem.student, activeRenderItem.fields)}
          qrCodeUrl={activeRenderItem.qrCodeUrl}
          scale={1}
          nameFont={activeRenderItem.options?.nameFont}
          nameColor={activeRenderItem.options?.nameColor}
          nameSize={activeRenderItem.options?.nameSize}
          signatoryTitle={activeRenderItem.options?.signatoryTitle}
          udyamId={activeRenderItem.options?.udyamId}
          overallScale={activeRenderItem.options?.overallScale}
          logoHeight={activeRenderItem.options?.logoHeight}
          certTitleSize={activeRenderItem.options?.certTitleSize}
          domainFontSize={activeRenderItem.options?.domainFontSize}
          domainMarginTop={activeRenderItem.options?.domainMarginTop}
          domainMarginBottom={activeRenderItem.options?.domainMarginBottom}
          bodyFontSize={activeRenderItem.options?.bodyFontSize}
          qrSize={activeRenderItem.options?.qrSize}
          metaFontSize={activeRenderItem.options?.metaFontSize}
          footerFontSize={activeRenderItem.options?.footerFontSize}
        />
      )}
      {activeRenderItem.mode === 'offer-letter' && (
        <AuthenticOfferLetterCanvas
          key={`${activeRenderItem.student.id}-offer`}
          containerRef={offscreenCanvasRef}
          data={getStudentOfferLetterCanvasData(
            activeRenderItem.student,
            activeRenderItem.fields,
            activeRenderItem.options?.modeOfWork
          )}
          scale={1}
        />
      )}
      {activeRenderItem.mode === 'attendance' && (
        <AuthenticAttendanceCertificateCanvas
          key={`${activeRenderItem.student.id}-attendance`}
          containerRef={offscreenCanvasRef}
          data={getStudentAttendanceCanvasData(activeRenderItem.student, activeRenderItem.fields)}
          scale={1}
        />
      )}
    </div>
  ) : null;

  return {
    exportingStudentId,
    downloadAllThreeForStudent,
    AllThreeExportHost
  };
}
