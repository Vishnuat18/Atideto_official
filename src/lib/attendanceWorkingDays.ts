import holidayData from '../../shared/attendanceHolidays.json';

export interface ExcludedHolidayEntry {
  date: string;
  name: string;
}

export type HolidayCalendarType = 'TN_GO' | 'IN_DOPT';

export interface WorkingDaysInput {
  startDate?: string | null;
  endDate?: string | null;
  duration?: string | null;
  collegeName?: string | null;
  attendancePct?: number | string | null;
  presentDays?: number | null;
}

export interface ResolveWorkingDaysInput extends WorkingDaysInput {
  college?: string | null;
  attendance?: number | string | null;
  totalWorkingDays?: number | null;
  holidayCalendar?: string | null;
  customWorkingDays?: boolean | null;
}

export interface WorkingDaysResult {
  startDate: string;
  endDate: string;
  endDateDerived: boolean;
  hasValidRange: boolean;
  calendarType: HolidayCalendarType;
  calendarLabel: string;
  totalCalendarDays: number;
  sundayCount: number;
  holidayCount: number;
  holidaysExcluded: ExcludedHolidayEntry[];
  holidaysOnSunday: ExcludedHolidayEntry[];
  unverifiedYears: number[];
  totalWorkingDays: number;
  presentDays: number;
  attendancePct: number;
  attendancePctLabel: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const TN_PATTERNS: RegExp[] = (holidayData.tamilNaduCollegePatterns || []).map(
  (token) => new RegExp(`(?:^|[^a-z0-9])${escapeRegex(String(token).toLowerCase())}(?:$|[^a-z0-9])`, 'i')
);

function makeUtcDate(year: number, monthIndex: number, day: number): Date | null {
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) return null;
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, monthIndex, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== monthIndex ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

export function formatUtcDateIso(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Parses common internship date strings into a UTC midnight Date without timezone drift.
 */
export function parseFlexibleDateToUtc(input?: string | Date | null): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return makeUtcDate(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate());
  }
  const raw = String(input).trim();
  if (!raw) return null;

  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return makeUtcDate(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
  }

  const dmyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return makeUtcDate(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
  }

  const dMonYMatch = raw.match(/^(\d{1,2})\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (dMonYMatch) {
    const mIdx = MONTH_MAP[dMonYMatch[2].toLowerCase()];
    if (mIdx !== undefined) {
      return makeUtcDate(Number(dMonYMatch[3]), mIdx, Number(dMonYMatch[1]));
    }
  }

  const monDYMatch = raw.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (monDYMatch) {
    const mIdx = MONTH_MAP[monDYMatch[1].toLowerCase()];
    if (mIdx !== undefined) {
      return makeUtcDate(Number(monDYMatch[3]), mIdx, Number(monDYMatch[2]));
    }
  }

  return null;
}

export function deriveEndDateFromDuration(startUtc: Date, durationStr?: string | null): Date | null {
  if (!(startUtc instanceof Date)) return null;
  const raw = String(durationStr || '').toLowerCase().trim();
  if (!raw) return null;

  const year = startUtc.getUTCFullYear();
  const month = startUtc.getUTCMonth();
  const day = startUtc.getUTCDate();

  const monthMatch = raw.match(/(\d+)\s*(?:month|months|mo)\b/);
  if (monthMatch) {
    const count = parseInt(monthMatch[1], 10);
    if (count > 0) {
      const targetMonthIndex = month + count;
      const targetYear = year + Math.floor(targetMonthIndex / 12);
      const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
      const maxDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
      return makeUtcDate(targetYear, targetMonth, Math.min(day, maxDay));
    }
  }

  const weekMatch = raw.match(/(\d+)\s*(?:week|weeks|w)\b/);
  if (weekMatch) {
    const count = parseInt(weekMatch[1], 10);
    if (count > 0) {
      return new Date(Date.UTC(year, month, day + count * 7 - 1));
    }
  }

  const dayMatch = raw.match(/^(\d+)\s*(?:day|days|d)?$/);
  if (dayMatch) {
    const count = parseInt(dayMatch[1], 10);
    if (count > 0) {
      return new Date(Date.UTC(year, month, day + Math.max(0, count - 1)));
    }
  }

  const embeddedDayMatch = raw.match(/(\d+)\s*(?:day|days)\b/);
  if (embeddedDayMatch) {
    const count = parseInt(embeddedDayMatch[1], 10);
    if (count > 0) {
      return new Date(Date.UTC(year, month, day + Math.max(0, count - 1)));
    }
  }

  return null;
}

export function isTamilNaduCollege(collegeName?: string | null): boolean {
  const normalized = String(collegeName || '').trim().toLowerCase();
  if (!normalized) return false;
  return TN_PATTERNS.some((regex) => regex.test(normalized));
}

function getHolidaysForYear(year: number, isTn: boolean): { map: Map<string, string>; isFallback: boolean } {
  const key = String(year);
  const bucket = (isTn ? holidayData.tamilNadu : holidayData.indiaGazetted) as Record<
    string,
    ExcludedHolidayEntry[] | undefined
  >;
  const list = bucket?.[key];
  const map = new Map<string, string>();
  let isFallback = false;

  if (Array.isArray(list)) {
    for (const item of list) {
      map.set(item.date, item.name);
    }
  } else {
    isFallback = true;
    const fallbackList = isTn
      ? holidayData.fixedStatutoryFallback.tamilNadu
      : holidayData.fixedStatutoryFallback.indiaGazetted;
    for (const item of fallbackList || []) {
      map.set(`${year}-${item.md}`, item.name);
    }
  }

  return { map, isFallback };
}

function formatPctNumber(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function formatPctLabel(value: number): string {
  const rounded = formatPctNumber(value);
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
}

/**
 * Calculates inclusive internship working days between startDate and endDate, excluding:
 *   1. All Sundays
 *   2. Official Tamil Nadu G.O. holidays (when collegeName matches a Tamil Nadu institution)
 *      OR official Government of India DoPT Gazetted holidays (otherwise).
 */
export function calculateWorkingDays({
  startDate,
  endDate,
  duration,
  collegeName,
  attendancePct,
  presentDays,
}: WorkingDaysInput = {}): WorkingDaysResult {
  const isTn = isTamilNaduCollege(collegeName);
  const calendarType: HolidayCalendarType = isTn ? 'TN_GO' : 'IN_DOPT';
  const calendarLabel = isTn
    ? 'Tamil Nadu Govt. & College Holidays'
    : 'Govt. of India Official Holidays';

  const startUtc = parseFlexibleDateToUtc(startDate);
  let endUtc = parseFlexibleDateToUtc(endDate);
  let endDateDerived = false;

  if (startUtc && !endUtc) {
    endUtc = deriveEndDateFromDuration(startUtc, duration);
    endDateDerived = Boolean(endUtc);
  }

  if (!startUtc || !endUtc || endUtc.getTime() < startUtc.getTime()) {
    return {
      startDate: startUtc ? formatUtcDateIso(startUtc) : String(startDate || ''),
      endDate: endUtc ? formatUtcDateIso(endUtc) : String(endDate || ''),
      endDateDerived,
      hasValidRange: false,
      calendarType,
      calendarLabel,
      totalCalendarDays: 0,
      sundayCount: 0,
      holidayCount: 0,
      holidaysExcluded: [],
      holidaysOnSunday: [],
      unverifiedYears: [],
      totalWorkingDays: 0,
      presentDays: 0,
      attendancePct: 0,
      attendancePctLabel: '0%',
    };
  }

  const startYear = startUtc.getUTCFullYear();
  const endYear = endUtc.getUTCFullYear();
  const combinedHolidays = new Map<string, string>();
  const unverifiedYears: number[] = [];

  for (let y = startYear; y <= endYear; y += 1) {
    const { map, isFallback } = getHolidaysForYear(y, isTn);
    if (isFallback) unverifiedYears.push(y);
    for (const [dateStr, name] of map.entries()) {
      combinedHolidays.set(dateStr, name);
    }
  }

  let totalCalendarDays = 0;
  let sundayCount = 0;
  let totalWorkingDays = 0;
  const holidaysExcluded: ExcludedHolidayEntry[] = [];
  const holidaysOnSunday: ExcludedHolidayEntry[] = [];

  const cursor = new Date(startUtc.getTime());
  while (cursor.getTime() <= endUtc.getTime()) {
    totalCalendarDays += 1;
    const iso = formatUtcDateIso(cursor);
    const dayOfWeek = cursor.getUTCDay();
    const holidayName = combinedHolidays.get(iso);

    if (dayOfWeek === 0) {
      sundayCount += 1;
      if (holidayName) {
        holidaysOnSunday.push({ date: iso, name: holidayName });
      }
    } else if (holidayName) {
      holidaysExcluded.push({ date: iso, name: holidayName });
    } else {
      totalWorkingDays += 1;
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  let computedPresentDays = 0;
  let computedPct = 0;

  if (totalWorkingDays > 0) {
    const parsedPct =
      attendancePct !== undefined && attendancePct !== null && String(attendancePct).trim() !== ''
        ? parseFloat(String(attendancePct).replace('%', ''))
        : NaN;

    if (Number.isFinite(parsedPct)) {
      const clampedPct = Math.min(100, Math.max(0, parsedPct));
      computedPresentDays = Math.min(
        totalWorkingDays,
        Math.max(0, Math.round((totalWorkingDays * clampedPct) / 100))
      );
      computedPct = formatPctNumber((computedPresentDays / totalWorkingDays) * 100);
    } else if (
      presentDays !== undefined &&
      presentDays !== null &&
      Number.isFinite(Number(presentDays))
    ) {
      computedPresentDays = Math.min(totalWorkingDays, Math.max(0, Math.round(Number(presentDays))));
      computedPct = formatPctNumber((computedPresentDays / totalWorkingDays) * 100);
    } else {
      computedPresentDays = totalWorkingDays;
      computedPct = 100;
    }
  }

  return {
    startDate: formatUtcDateIso(startUtc),
    endDate: formatUtcDateIso(endUtc),
    endDateDerived,
    hasValidRange: true,
    calendarType,
    calendarLabel,
    totalCalendarDays,
    sundayCount,
    holidayCount: holidaysExcluded.length,
    holidaysExcluded,
    holidaysOnSunday,
    unverifiedYears,
    totalWorkingDays,
    presentDays: computedPresentDays,
    attendancePct: computedPct,
    attendancePctLabel: formatPctLabel(computedPct),
  };
}

export interface ResolvedStudentWorkingDaysResult extends Omit<WorkingDaysResult, 'calendarType'> {
  calendarType: HolidayCalendarType | 'CUSTOM';
  isCustom: boolean;
  autoTotalWorkingDays: number;
  autoPresentDays: number;
  autoCalendarType: HolidayCalendarType;
}

/**
 * Resolves working days for a student record or document:
 * - Honors explicitly customized working days (`holidayCalendar === 'CUSTOM'` or `customWorkingDays === true`)
 * - Otherwise derives total & attended working days automatically from the holiday calendar & Sundays.
 */
export function resolveStudentWorkingDays(
  input: ResolveWorkingDaysInput = {}
): ResolvedStudentWorkingDaysResult {
  const effectiveCollege = input.collegeName ?? input.college;
  const effectiveAttendance = input.attendancePct ?? input.attendance;
  const autoCalc = calculateWorkingDays({
    startDate: input.startDate,
    endDate: input.endDate,
    duration: input.duration,
    collegeName: effectiveCollege,
    attendancePct: effectiveAttendance,
    presentDays: input.presentDays,
  });

  const savedTotal =
    input.totalWorkingDays !== undefined &&
    input.totalWorkingDays !== null &&
    Number.isFinite(Number(input.totalWorkingDays))
      ? Math.round(Number(input.totalWorkingDays))
      : 0;
  const hasCustomFlag =
    Boolean(input.customWorkingDays) ||
    String(input.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM';

  if (hasCustomFlag && savedTotal > 0) {
    const resolvedTotal = Math.max(1, savedTotal);
    const savedPresent =
      input.presentDays !== undefined &&
      input.presentDays !== null &&
      String(input.presentDays).trim() !== '' &&
      Number.isFinite(Number(input.presentDays))
        ? Math.round(Number(input.presentDays))
        : null;

    let resolvedPresent = resolvedTotal;
    if (savedPresent !== null && savedPresent >= 0) {
      resolvedPresent = Math.min(resolvedTotal, Math.max(0, savedPresent));
    } else {
      const parsedPct =
        effectiveAttendance !== undefined &&
        effectiveAttendance !== null &&
        String(effectiveAttendance).trim() !== ''
          ? parseFloat(String(effectiveAttendance).replace('%', ''))
          : NaN;
      if (Number.isFinite(parsedPct)) {
        const clampedPct = Math.min(100, Math.max(0, parsedPct));
        resolvedPresent = Math.min(
          resolvedTotal,
          Math.max(0, Math.round((resolvedTotal * clampedPct) / 100))
        );
      }
    }

    const resolvedPct = formatPctNumber(
      resolvedTotal > 0 ? (resolvedPresent / resolvedTotal) * 100 : 0
    );

    return {
      ...autoCalc,
      calendarType: 'CUSTOM',
      isCustom: true,
      totalWorkingDays: resolvedTotal,
      presentDays: resolvedPresent,
      attendancePct: resolvedPct,
      attendancePctLabel: formatPctLabel(resolvedPct),
      autoTotalWorkingDays: autoCalc.totalWorkingDays,
      autoPresentDays: autoCalc.presentDays,
      autoCalendarType: autoCalc.calendarType,
    };
  }

  const resolvedTotal = autoCalc.hasValidRange
    ? autoCalc.totalWorkingDays
    : Math.max(0, savedTotal);
  const savedPresent =
    input.presentDays !== undefined &&
    input.presentDays !== null &&
    Number.isFinite(Number(input.presentDays))
      ? Math.round(Number(input.presentDays))
      : 0;
  const resolvedPresent = autoCalc.hasValidRange
    ? autoCalc.presentDays
    : Math.min(resolvedTotal, Math.max(0, savedPresent));
  const fallbackPct =
    resolvedTotal > 0
      ? formatPctNumber((resolvedPresent / resolvedTotal) * 100)
      : Number.isFinite(Number(effectiveAttendance))
      ? formatPctNumber(Math.min(100, Math.max(0, Number(effectiveAttendance))))
      : 100;
  const resolvedPct = autoCalc.hasValidRange ? autoCalc.attendancePct : fallbackPct;

  return {
    ...autoCalc,
    calendarType: autoCalc.calendarType,
    isCustom: false,
    totalWorkingDays: resolvedTotal,
    presentDays: resolvedPresent,
    attendancePct: resolvedPct,
    attendancePctLabel: formatPctLabel(resolvedPct),
    autoTotalWorkingDays: autoCalc.totalWorkingDays,
    autoPresentDays: autoCalc.presentDays,
    autoCalendarType: autoCalc.calendarType,
  };
}
