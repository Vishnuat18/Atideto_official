import { calculateDurationFromDates, parseDateFlexible } from '@/constants/registrationOptions';
import { STANDARD_DOMAINS, getStandardDomainValue } from '@/constants/internshipDomains';
import { formatStudentName } from './nameFormatter';

export type EnrollStudentFormFields = {
  name: string;
  registerNumber: string;
  email: string;
  phone: string;
  gender: string;
  college: string;
  degree: string;
  department: string;
  academicBatch: string;
  gradYear: string;
  domain: string;
  mode: string;
  startDate: string;
  endDate: string;
  duration: string;
  mentor: string;
  feeTotal: string;
  feePaid: string;
  paymentStatus: string;
};

export interface StudentPasteFieldDef {
  key: keyof EnrollStudentFormFields;
  pasteKey: string;
  label: string;
  required?: boolean;
  inputType: 'text' | 'email' | 'date' | 'gender' | 'domain';
  placeholder: string;
  example: string;
  aliases: string[];
}

export const STUDENT_PASTE_FIELDS: StudentPasteFieldDef[] = [
  {
    key: 'name',
    pasteKey: 'NAME',
    label: 'Full Name',
    required: true,
    inputType: 'text',
    placeholder: 'e.g. MIDHUN BHARATHI (auto-capitalized)',
    example: 'MIDHUN BHARATHI',
    aliases: ['name', 'full name', 'fullname', 'student name', 'candidate name'],
  },
  {
    key: 'registerNumber',
    pasteKey: 'REGISTER NUMBER',
    label: 'Register Number',
    inputType: 'text',
    placeholder: 'e.g. 621525205064',
    example: '621525205064',
    aliases: [
      'register number',
      'register no',
      'reg no',
      'reg number',
      'roll number',
      'roll no',
      'student id',
    ],
  },
  {
    key: 'email',
    pasteKey: 'EMAIL',
    label: 'Email',
    inputType: 'email',
    placeholder: 'e.g. student@gmail.com',
    example: 'midhunbharathi62@gmail.com',
    aliases: ['email', 'email id', 'e-mail', 'mail', 'mail id'],
  },
  {
    key: 'phone',
    pasteKey: 'PHONE',
    label: 'Phone / Mobile',
    inputType: 'text',
    placeholder: 'e.g. 9361848954',
    example: '9361848954',
    aliases: [
      'phone',
      'phone number',
      'phone no',
      'mobile',
      'mobile number',
      'mobile no',
      'contact',
      'contact number',
      'whatsapp',
    ],
  },
  {
    key: 'gender',
    pasteKey: 'GENDER',
    label: 'Gender',
    inputType: 'gender',
    placeholder: 'Male / Female / Other',
    example: 'Male',
    aliases: ['gender', 'sex'],
  },
  {
    key: 'college',
    pasteKey: 'COLLEGE',
    label: 'College / Institution',
    inputType: 'text',
    placeholder: 'e.g. Mahendra College of Engineering',
    example: 'Mahendra College of Engineering',
    aliases: ['college', 'college name', 'institution', 'institution name', 'institute', 'university'],
  },
  {
    key: 'degree',
    pasteKey: 'DEGREE',
    label: 'Degree',
    inputType: 'text',
    placeholder: 'e.g. B.Tech (Bachelor of Technology)',
    example: 'B.Tech (Bachelor of Technology)',
    aliases: ['degree', 'qualification', 'programme', 'program'],
  },
  {
    key: 'department',
    pasteKey: 'DEPARTMENT',
    label: 'Department',
    inputType: 'text',
    placeholder: 'e.g. Information Technology (IT)',
    example: 'Information Technology (IT)',
    aliases: ['department', 'dept', 'branch', 'specialization', 'stream'],
  },
  {
    key: 'academicBatch',
    pasteKey: 'BATCH',
    label: 'Academic Batch',
    inputType: 'text',
    placeholder: 'e.g. 2025 - 2029',
    example: '2025 - 2029',
    aliases: ['batch', 'academic batch', 'year of study', 'academic year'],
  },
  {
    key: 'gradYear',
    pasteKey: 'GRAD YEAR',
    label: 'Graduation Year',
    inputType: 'text',
    placeholder: 'e.g. 2029',
    example: '2029',
    aliases: ['grad year', 'graduation year', 'passout year', 'passing year', 'year'],
  },
  {
    key: 'domain',
    pasteKey: 'DOMAIN',
    label: 'Internship Domain',
    inputType: 'domain',
    placeholder: 'e.g. Cyber Security',
    example: 'Cyber Security',
    aliases: ['domain', 'internship domain', 'intership domain', 'track', 'course'],
  },
  {
    key: 'mode',
    pasteKey: 'MODE',
    label: 'Mode',
    inputType: 'text',
    placeholder: 'e.g. Offline / On-campus',
    example: 'Offline / On-campus',
    aliases: ['mode', 'internship mode', 'work mode'],
  },
  {
    key: 'startDate',
    pasteKey: 'START DATE',
    label: 'Start Date',
    inputType: 'date',
    placeholder: 'DD-MM-YYYY or YYYY-MM-DD',
    example: '12-12-2026',
    aliases: ['start date', 'preferred start date', 'from date', 'starting date', 'from'],
  },
  {
    key: 'endDate',
    pasteKey: 'END DATE',
    label: 'End Date',
    inputType: 'date',
    placeholder: 'DD-MM-YYYY or YYYY-MM-DD',
    example: '27-12-2026',
    aliases: ['end date', 'preferred end date', 'preferred end data', 'end data', 'to date', 'ending date', 'to'],
  },
  {
    key: 'duration',
    pasteKey: 'DURATION',
    label: 'Duration',
    inputType: 'text',
    placeholder: 'e.g. 15 Days',
    example: '15 Days',
    aliases: ['duration', 'internship duration', 'days', 'period'],
  },
  {
    key: 'feeTotal',
    pasteKey: 'FEE TOTAL',
    label: 'Fee Total',
    inputType: 'text',
    placeholder: 'e.g. 800 or ₹800',
    example: '800',
    aliases: ['fee total', 'total fee', 'fee', 'fees', 'amount', 'tuition', 'internship fee'],
  },
  {
    key: 'feePaid',
    pasteKey: 'FEE PAID',
    label: 'Fee Paid',
    inputType: 'text',
    placeholder: 'e.g. 0 or ₹800',
    example: '0',
    aliases: ['fee paid', 'paid', 'paid amount', 'amount paid', 'received'],
  },
];

export const STUDENT_PASTE_TEMPLATE = STUDENT_PASTE_FIELDS.map(
  (f) => `${f.pasteKey}: `
).join('\n');

export const STUDENT_PASTE_SAMPLE = STUDENT_PASTE_FIELDS.map(
  (f) => `${f.pasteKey}: ${f.example}`
).join('\n');

function normalizeKeyLabel(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^[\s\-*•●\d.)]+/, '')
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ALIAS_LOOKUP: Map<string, StudentPasteFieldDef> = (() => {
  const map = new Map<string, StudentPasteFieldDef>();
  for (const field of STUDENT_PASTE_FIELDS) {
    map.set(normalizeKeyLabel(field.pasteKey), field);
    for (const alias of field.aliases) {
      map.set(normalizeKeyLabel(alias), field);
    }
  }
  return map;
})();

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function normalizeDateToIso(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';

  const isoMatch = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  // Handle India DD-MM-YYYY or DD/MM/YYYY explicitly before Date() (which swaps month/day)
  const dmyMatch = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${pad2(month)}-${pad2(day)}`;
    }
  }

  const parsed = parseDateFlexible(clean);
  if (parsed && !isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return clean;
}

export function normalizeGenderValue(raw: string): string {
  const lower = String(raw || '').trim().toLowerCase();
  if (!lower) return '';
  if (lower === 'm' || lower.startsWith('male')) return 'Male';
  if (lower === 'f' || lower.startsWith('female')) return 'Female';
  if (lower.startsWith('other')) return 'Other';
  return raw.trim();
}

export function normalizeDomainValue(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const standard = getStandardDomainValue(clean);
  if (standard) return standard;
  const fuzzy = STANDARD_DOMAINS.find((d) =>
    d.toLowerCase().includes(clean.toLowerCase()) ||
    clean.toLowerCase().includes(d.toLowerCase())
  );
  return fuzzy || clean;
}

export function normalizeFeeValue(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  const numericOnly = clean.replace(/(?:rs\.?|inr|₹|\s)/gi, '').trim();
  if (/^\d+(?:\.\d{1,2})?$/.test(numericOnly)) {
    return `₹${Number(numericOnly).toLocaleString('en-IN')}`;
  }
  return clean;
}

export function extractGradYearFromBatch(batchStr: string): string {
  const clean = String(batchStr || '').trim();
  if (!clean) return '';
  const shortRange = clean.match(/\b20\d{2}\s*[-/–]\s*(\d{2})\b(?!\d)/);
  if (shortRange) {
    return `20${shortRange[1]}`;
  }
  const fourDigitMatches = clean.match(/\b(20\d{2})\b/g);
  if (fourDigitMatches && fourDigitMatches.length > 0) {
    return fourDigitMatches[fourDigitMatches.length - 1];
  }
  return '';
}

export interface ParsedStudentPasteResult {
  values: EnrollStudentFormFields;
  matchedFields: StudentPasteFieldDef[];
  missingFields: StudentPasteFieldDef[];
  matchedLineCount: number;
}

export function formatParsedFieldValue(
  key: keyof EnrollStudentFormFields,
  rawValue: string
): string {
  const trimmed = String(rawValue || '').trim();
  if (!trimmed) return '';
  switch (key) {
    case 'name':
      return formatStudentName(trimmed.replace(/^(?:mr|ms|mrs|dr)\.?\s+/i, ''));
    case 'email':
      return trimmed.toLowerCase();
    case 'gender':
      return normalizeGenderValue(trimmed);
    case 'domain':
      return normalizeDomainValue(trimmed);
    case 'startDate':
    case 'endDate':
      return normalizeDateToIso(trimmed);
    case 'feeTotal':
    case 'feePaid':
      return normalizeFeeValue(trimmed);
    case 'registerNumber':
      return trimmed.toUpperCase();
    default:
      return trimmed;
  }
}

export function parseStudentPasteText(rawText: string): ParsedStudentPasteResult {
  const values: EnrollStudentFormFields = {
    name: '',
    registerNumber: '',
    email: '',
    phone: '',
    gender: '',
    college: '',
    degree: '',
    department: '',
    academicBatch: '',
    gradYear: '',
    domain: '',
    mode: '',
    startDate: '',
    endDate: '',
    duration: '',
    mentor: 'Karthik Ramanathan (AI & Web Lead)',
    feeTotal: '',
    feePaid: '',
    paymentStatus: 'Pending Admin Decision',
  };

  const matchedKeys = new Set<keyof EnrollStudentFormFields>();
  let matchedLineCount = 0;

  const lines = String(rawText || '').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Split on first ':' or '=' or '\t' or ' - '
    const sepMatch = trimmed.match(/^([^:=\t]+?)\s*(?::|=|\t)\s*(.*)$/) ||
      trimmed.match(/^([A-Za-z\s]{2,32}?)\s+-\s+(.*)$/);
    if (!sepMatch) continue;

    const rawKey = sepMatch[1];
    const rawVal = sepMatch[2].trim();
    const fieldDef = ALIAS_LOOKUP.get(normalizeKeyLabel(rawKey));
    if (!fieldDef) continue;

    matchedLineCount++;
    if (!rawVal) continue;

    const formatted = formatParsedFieldValue(fieldDef.key, rawVal);
    if (formatted) {
      values[fieldDef.key] = formatted;
      matchedKeys.add(fieldDef.key);
    }
  }

  // Derive graduation year from batch if batch is provided and gradYear wasn't
  if (!values.gradYear && values.academicBatch) {
    const derivedGradYear = extractGradYearFromBatch(values.academicBatch);
    if (derivedGradYear) {
      values.gradYear = derivedGradYear;
      matchedKeys.add('gradYear');
    }
  }

  // Derive duration if both valid start/end dates exist and duration wasn't explicitly set
  if (!values.duration && values.startDate && values.endDate) {
    const derivedDuration = calculateDurationFromDates(values.startDate, values.endDate);
    if (derivedDuration && derivedDuration !== '0 Days') {
      values.duration = derivedDuration;
      matchedKeys.add('duration');
    }
  }

  const matchedFields = STUDENT_PASTE_FIELDS.filter((f) => matchedKeys.has(f.key));
  const missingFields = STUDENT_PASTE_FIELDS.filter((f) => !matchedKeys.has(f.key));

  return {
    values,
    matchedFields,
    missingFields,
    matchedLineCount,
  };
}
