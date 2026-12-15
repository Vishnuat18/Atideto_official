import { parseCurrencyNumber } from './certificateStore';

export type StudentSortOption =
  | 'recent'
  | 'oldest'
  | 'name-asc'
  | 'name-desc'
  | 'id-asc'
  | 'id-desc'
  | 'attendance-desc'
  | 'attendance-asc'
  | 'score-desc'
  | 'payment-due'
  | 'payment-paid'
  | 'college-asc'
  | 'grad-year-desc';

export const STUDENT_SORT_OPTIONS: { value: StudentSortOption; label: string }[] = [
  { value: 'recent', label: 'Sort: Newly Added First' },
  { value: 'oldest', label: 'Sort: Oldest First' },
  { value: 'name-asc', label: 'Sort: Name (A → Z)' },
  { value: 'name-desc', label: 'Sort: Name (Z → A)' },
  { value: 'id-asc', label: 'Sort: Student / Reg ID (Asc)' },
  { value: 'id-desc', label: 'Sort: Student / Reg ID (Desc)' },
  { value: 'attendance-desc', label: 'Sort: Attendance (High → Low)' },
  { value: 'attendance-asc', label: 'Sort: Attendance (Low → High)' },
  { value: 'score-desc', label: 'Sort: Evaluation Score (High → Low)' },
  { value: 'payment-due', label: 'Sort: Payment Due First' },
  { value: 'payment-paid', label: 'Sort: Amount Paid (High → Low)' },
  { value: 'college-asc', label: 'Sort: College (A → Z)' },
  { value: 'grad-year-desc', label: 'Sort: Grad Year (Newest)' }
];

const MIN_EPOCH_MS = 1704067200000; // 2024-01-01T00:00:00Z
const MAX_EPOCH_MS = 2051222400000; // 2035-01-01T00:00:00Z

function parseTimestamp(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return value < 10000000000 ? value * 1000 : value;
  }
  const time = new Date(String(value)).getTime();
  return Number.isFinite(time) && time > 0 ? time : 0;
}

/**
 * Computes recency timestamp (ms) so newly added / submitted students always
 * float to the top of Admin ERP lists, tables, batch cards, and certificate studios.
 */
export function getStudentRecency(student: any): number {
  if (!student) return 0;

  // 1. Explicit creation / submission timestamps take top priority.
  const creationCandidates = [
    student.createdAt,
    student.created_at,
    student.submittedAt,
    student.submitted_at,
    student.registeredAt,
    student.registered_at,
    student.joinedAt,
    student.joined_at,
    student.enrolledAt,
    student.enrolled_at
  ];
  for (const candidate of creationCandidates) {
    const time = parseTimestamp(candidate);
    if (time > 0) return time;
  }

  // 2. Timestamp encoded inside generated IDs (e.g. AT-STU-2026-<base36> or epoch digits).
  const idCandidates = [student.id, student.studentId, student.regId];
  for (const rawId of idCandidates) {
    if (typeof rawId !== 'string') continue;
    const digitMatch = rawId.match(/\d{10,13}/);
    if (digitMatch) {
      const time = parseTimestamp(Number(digitMatch[0]));
      if (time >= MIN_EPOCH_MS && time <= MAX_EPOCH_MS) return time;
    }
    const base36Match = rawId.match(/(?:AT-(?:STU|REG)-\d{4}-)([0-9A-Z]{7,10})/i);
    if (base36Match) {
      const parsed = parseInt(base36Match[1], 36);
      if (parsed >= MIN_EPOCH_MS && parsed <= MAX_EPOCH_MS) return parsed;
    }
  }

  // 3. Program / enrollment dates as fallback.
  const programDateCandidates = [
    student.enrolled,
    student.startDate,
    student.start_date,
    student.issueDate,
    student.date,
    student.timestamp
  ];
  for (const candidate of programDateCandidates) {
    const time = parseTimestamp(candidate);
    if (time > 0) return time;
  }

  return 0;
}

/** Checks if a student has an explicit recent creation timestamp or was added after the initial cohort. */
export function isNewlyAddedStudent(student: any, withinDays = 7): boolean {
  if (!student) return false;
  const created =
    parseTimestamp(student.createdAt) ||
    parseTimestamp(student.created_at) ||
    parseTimestamp(student.submittedAt) ||
    parseTimestamp(student.submitted_at) ||
    parseTimestamp(student.registeredAt) ||
    parseTimestamp(student.registered_at);

  if (created > 0) {
    const windowMs = withinDays * 24 * 60 * 60 * 1000;
    return Date.now() - created <= windowMs;
  }

  // Fallback for records created with AT-STU / AT-QR / AT-REG prefixes
  const id = String(student.id || student.studentId || '').toUpperCase();
  return id.startsWith('AT-STU-') || id.startsWith('AT-QR-') || id.startsWith('AT-REG-');
}

export function getStudentDisplayName(student: any): string {
  return String(student?.name || student?.studentName || student?.student_name || student?.fullName || '').trim();
}

export function getStudentDisplayId(student: any): string {
  return String(student?.registerNumber || student?.studentId || student?.regId || student?.id || '').trim();
}

export function getStudentPaidAmount(student: any): number {
  return parseCurrencyNumber(student?.feePaid);
}

export function getStudentDueAmount(student: any): number {
  const total = parseCurrencyNumber(student?.feeTotal);
  const paid = parseCurrencyNumber(student?.feePaid);
  if (total > 0) return Math.max(0, total - paid);
  const status = String(student?.paymentStatus || '').toLowerCase();
  if (status.includes('due') || status.includes('pending')) return 1;
  return 0;
}

export function isStudentCertIssued(student: any): boolean {
  if (!student) return false;
  if (student.certGenerated) return true;
  const statuses = [
    student.offerLetterStatus,
    student.courseCompletionStatus,
    student.internshipCompletionStatus,
    student.attendanceCertificateStatus,
    student.projectCompletionStatus
  ];
  return statuses.some((v) =>
    ['completed', 'certified', 'verified', 'generated', 'sent', 'accepted'].includes(String(v || '').toLowerCase())
  );
}

/**
 * Sorts student or registration records according to the selected Admin ERP sort mode.
 * Always falls back to recency descending so newly added students lead ties.
 */
export function sortStudentsList<T>(list: T[], sortBy: StudentSortOption = 'recent'): T[] {
  const copy = [...list];
  const compareRecency = (a: any, b: any) => getStudentRecency(b) - getStudentRecency(a);

  return copy.sort((a: any, b: any) => {
    switch (sortBy) {
      case 'oldest': {
        const diff = getStudentRecency(a) - getStudentRecency(b);
        return diff !== 0 ? diff : getStudentDisplayName(a).localeCompare(getStudentDisplayName(b));
      }
      case 'name-asc': {
        const cmp = getStudentDisplayName(a).localeCompare(getStudentDisplayName(b), undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : compareRecency(a, b);
      }
      case 'name-desc': {
        const cmp = getStudentDisplayName(b).localeCompare(getStudentDisplayName(a), undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : compareRecency(a, b);
      }
      case 'id-asc': {
        const cmp = getStudentDisplayId(a).localeCompare(getStudentDisplayId(b), undefined, { numeric: true });
        return cmp !== 0 ? cmp : compareRecency(a, b);
      }
      case 'id-desc': {
        const cmp = getStudentDisplayId(b).localeCompare(getStudentDisplayId(a), undefined, { numeric: true });
        return cmp !== 0 ? cmp : compareRecency(a, b);
      }
      case 'attendance-desc': {
        const diff = (Number(b?.attendance) || 0) - (Number(a?.attendance) || 0);
        return diff !== 0 ? diff : compareRecency(a, b);
      }
      case 'attendance-asc': {
        const diff = (Number(a?.attendance) || 0) - (Number(b?.attendance) || 0);
        return diff !== 0 ? diff : compareRecency(a, b);
      }
      case 'score-desc': {
        const diff = (Number(b?.score) || 0) - (Number(a?.score) || 0);
        return diff !== 0 ? diff : compareRecency(a, b);
      }
      case 'payment-due': {
        const diff = getStudentDueAmount(b) - getStudentDueAmount(a);
        return diff !== 0 ? diff : compareRecency(a, b);
      }
      case 'payment-paid': {
        const diff = getStudentPaidAmount(b) - getStudentPaidAmount(a);
        return diff !== 0 ? diff : compareRecency(a, b);
      }
      case 'college-asc': {
        const cmp = String(a?.college || '').localeCompare(String(b?.college || ''), undefined, { sensitivity: 'base' });
        return cmp !== 0 ? cmp : compareRecency(a, b);
      }
      case 'grad-year-desc': {
        const yA = parseInt(String(a?.gradYear || '0'), 10) || 0;
        const yB = parseInt(String(b?.gradYear || '0'), 10) || 0;
        const diff = yB - yA;
        return diff !== 0 ? diff : compareRecency(a, b);
      }
      case 'recent':
      default:
        return compareRecency(a, b);
    }
  });
}
