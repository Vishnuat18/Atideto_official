import type { StudentCohortRecord } from './certificateStore';
import { resolveStudentWorkingDays } from './attendanceWorkingDays';

export type BatchDocMode = 'certificate' | 'project-certificate' | 'offer-letter' | 'attendance';
export type BatchFormat = 'pdf' | 'png';

export interface BatchStudentDocFields {
  verifyId: string;
  offerLetterNo: string;
  attendanceCertId: string;
  salutation: string;
  totalDays: number;
  presentDays: number;
  attendancePct: string;
}

const FEMALE_NAME_HINTS = [
  'srishanmathi',
  'sailisha',
  'prasantha',
  'priya',
  'shibiya',
  'preethiroshini',
  'priyadharshini',
  'yoshika'
];

/** Mirrors the single-student form derivation so batch output matches the live preview. */
export function resolveStudentSalutation(student: Pick<StudentCohortRecord, 'name' | 'gender'>): string {
  const g = String(student.gender || '').trim().toLowerCase();
  if (g === 'female' || g === 'f' || g === 'ms' || g === 'ms.' || g === 'mrs' || g === 'mrs.') {
    return 'Ms.';
  }
  if (g === 'male' || g === 'm' || g === 'mr' || g === 'mr.') {
    return 'Mr.';
  }
  const lowerName = (student.name || '').toLowerCase();
  return FEMALE_NAME_HINTS.some((hint) => lowerName.includes(hint)) ? 'Ms.' : 'Mr.';
}

export function formatStudentDepartment(student: Pick<StudentCohortRecord, 'degree' | 'department'>): string {
  const rawDept = String(student.department || '').trim();
  const rawDegree = String(student.degree || '').trim();
  if (rawDept && rawDegree && !rawDept.toLowerCase().includes(rawDegree.toLowerCase())) {
    return `${rawDegree} — ${rawDept}`;
  }
  return rawDept || rawDegree || 'Department of Computer Science and Engineering';
}

export function deriveStudentDocFields(student: StudentCohortRecord): BatchStudentDocFields {
  const digits = student.certId
    ? String(student.certId).replace(/[^0-9]/g, '').slice(-4)
    : String(student.id || student.studentId || '').replace(/[^0-9]/g, '').slice(-4) || '0001';
  const padded = digits.padStart(4, '0');

  const verifyId = student.certId?.trim() || `ATD-INT-2026-${padded}`;
  const offerLetterNo = student.offerNo?.trim() || `ATD-OFL-2026-${padded}`;
  const attendanceCertId = student.attendanceCertId?.trim() || `ATD-ATT-2026-${padded}`;

  const rawAttendance = student.attendance !== undefined ? Number(student.attendance) : 100;
  const workCalc = resolveStudentWorkingDays({
    startDate: student.startDate || '2026-09-14',
    endDate: student.endDate,
    duration: student.duration || '30 Days',
    collegeName: student.college,
    attendancePct: rawAttendance,
    totalWorkingDays: student.totalWorkingDays,
    presentDays: student.presentDays,
    holidayCalendar: student.holidayCalendar,
    customWorkingDays: student.customWorkingDays,
  });
  const totalDays = workCalc.totalWorkingDays;
  const presentDays = workCalc.presentDays;
  const attendancePct = workCalc.attendancePctLabel;

  const salutation = resolveStudentSalutation(student);

  return {
    verifyId,
    offerLetterNo,
    attendanceCertId,
    salutation,
    totalDays,
    presentDays,
    attendancePct
  };
}

export function sanitizeFileSegment(value: string): string {
  return (value || '')
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '')
    .replace(/_+/g, '_');
}

export function buildBatchDocumentFilename(
  student: StudentCohortRecord,
  mode: BatchDocMode,
  format: BatchFormat
): string {
  const fields = deriveStudentDocFields(student);
  const cleanName = sanitizeFileSegment(student.name) || sanitizeFileSegment(student.id) || 'Candidate';
  const ext = format === 'pdf' ? 'pdf' : 'png';
  const pdfTag = format === 'pdf' ? 'Official_' : '';

  if (mode === 'certificate') {
    return `ATIDETO_${pdfTag}Certificate_${cleanName}_${sanitizeFileSegment(fields.verifyId)}.${ext}`;
  }
  if (mode === 'project-certificate') {
    return `ATIDETO_${pdfTag}ProjectCertificate_${cleanName}_${sanitizeFileSegment(fields.verifyId)}.${ext}`;
  }
  if (mode === 'attendance') {
    return `ATIDETO_${pdfTag}AttendanceCertificate_${cleanName}_${sanitizeFileSegment(
      fields.attendanceCertId
    )}.${ext}`;
  }
  return `ATIDETO_${pdfTag}OfferLetter_${cleanName}_${sanitizeFileSegment(
    fields.offerLetterNo
  )}.${ext}`;
}

export function buildBatchArchiveName(mode: BatchDocMode | 'all', format: BatchFormat): string {
  const stamp = new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, '-');
  const label =
    mode === 'all'
      ? 'All_Certificates_Bundle'
      : mode === 'certificate'
      ? 'Completion_Certificates'
      : mode === 'project-certificate'
      ? 'Project_Completion_Certificates'
      : mode === 'attendance'
      ? 'Attendance_Certificates'
      : 'Offer_Letters';
  return `ATIDETO_${label}_${format.toUpperCase()}_${stamp}.zip`;
}

export function buildAllFourCertificatesArchiveName(student: StudentCohortRecord): string {
  const cleanName = sanitizeFileSegment(student.name) || sanitizeFileSegment(student.id) || 'Candidate';
  const cleanId = sanitizeFileSegment(student.registerNumber || student.id) || 'ID';
  return `ATIDETO_All_4_Certificates_${cleanName}_${cleanId}.zip`;
}

export const buildAllThreeCertificatesArchiveName = buildAllFourCertificatesArchiveName;

export function getStudentCertificateCanvasData(
  st: StudentCohortRecord,
  fields: BatchStudentDocFields = deriveStudentDocFields(st)
) {
  return {
    name: st.name,
    college: st.college,
    id: st.registerNumber || st.id,
    domain: st.domain || st.course || 'Full Stack Web Development',
    projectTitle: st.project || st.domain || st.course || 'Full Stack Web Development',
    startDate: st.startDate || '2026-09-14',
    endDate: st.endDate || '2026-10-14',
    duration: st.duration || '30 Days',
    issueDate: st.issueDate || st.endDate || st.startDate || '2026-10-14',
    certId: fields.verifyId
  };
}

export function getStudentOfferLetterCanvasData(
  st: StudentCohortRecord,
  fields: BatchStudentDocFields = deriveStudentDocFields(st),
  modeOfWork = 'Offline'
) {
  return {
    studentName: st.name,
    collegeName: st.college,
    studentEmail: st.email,
    studentPhone: st.phone,
    domain: st.domain || st.course || 'Full Stack Web Development',
    duration: st.duration || '30 Days',
    startDate: st.startDate || '2026-09-14',
    endDate: st.endDate || '2026-10-14',
    offerLetterNo: fields.offerLetterNo,
    issueDate: st.issueDate || st.endDate || st.startDate || '2026-10-14',
    salutation: fields.salutation,
    mode: st.mode || modeOfWork
  };
}

export function getStudentAttendanceCanvasData(
  st: StudentCohortRecord,
  fields: BatchStudentDocFields = deriveStudentDocFields(st)
) {
  const workCalc = resolveStudentWorkingDays({
    startDate: st.startDate || '2026-09-14',
    endDate: st.endDate,
    duration: st.duration || '30 Days',
    collegeName: st.college,
    attendancePct: st.attendance !== undefined ? Number(st.attendance) : 100,
    totalWorkingDays: st.totalWorkingDays,
    presentDays: st.presentDays,
    holidayCalendar: st.holidayCalendar,
    customWorkingDays: st.customWorkingDays,
  });
  return {
    studentName: st.name,
    collegeName: st.college,
    department: formatStudentDepartment(st),
    registerNo: st.registerNumber || st.id,
    domain: st.domain || st.course || 'Full Stack Web Development',
    duration: st.duration || '30 Days',
    startDate: st.startDate || '2026-09-14',
    endDate: st.endDate || workCalc.endDate || st.startDate || '2026-10-14',
    totalDays: fields.totalDays,
    totalWorkingDays: fields.totalDays,
    presentDays: fields.presentDays,
    attendancePct: fields.attendancePct,
    holidayCalendar: workCalc.calendarType,
    customWorkingDays: workCalc.isCustom,
    certId: fields.attendanceCertId,
    issueDate: st.issueDate || st.endDate || workCalc.endDate || st.startDate || '2026-10-14'
  };
}

export interface BatchFileEntry {
  name: string;
  blob: Blob;
}

/** Bundles already-rendered blobs into a ZIP archive (store mode, since PDFs/PNGs are compressed). */
export async function createZipArchive(files: BatchFileEntry[]): Promise<Blob> {
  // Lazy-load JSZip so the dashboard's initial bundle stays lean.
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const file of files) {
    let name = file.name;
    if (usedNames.has(name)) {
      const dot = name.lastIndexOf('.');
      const base = dot === -1 ? name : name.slice(0, dot);
      const ext = dot === -1 ? '' : name.slice(dot);
      let counter = 2;
      while (usedNames.has(`${base}_${counter}${ext}`)) counter += 1;
      name = `${base}_${counter}${ext}`;
    }
    usedNames.add(name);
    zip.file(name, file.blob);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'STORE'
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
