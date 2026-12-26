'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isTamilNaduCollege,
  parseFlexibleDateToUtc,
  formatUtcDateIso,
  calculateWorkingDays,
  resolveStudentWorkingDays,
} = require('../attendanceHolidays.cjs');

test('isTamilNaduCollege accurately detects TN colleges without false positives', () => {
  assert.equal(isTamilNaduCollege('Mahendra College of Engineering'), true);
  assert.equal(isTamilNaduCollege('Mahendra Engineering College'), true);
  assert.equal(isTamilNaduCollege('Anna University, Chennai'), true);
  assert.equal(isTamilNaduCollege('PSG College of Technology, Coimbatore'), true);
  assert.equal(isTamilNaduCollege('Sona College of Technology, Salem'), true);
  assert.equal(isTamilNaduCollege('NIT Trichy'), true);
  assert.equal(isTamilNaduCollege('K.S.R. College of Engineering, Tiruchengode'), true);
  assert.equal(isTamilNaduCollege('VIT Vellore'), true);

  assert.equal(isTamilNaduCollege('RV College of Engineering, Bengaluru'), false);
  assert.equal(isTamilNaduCollege('COEP Technological University, Pune'), false);
  assert.equal(isTamilNaduCollege('IIT Delhi'), false);
  assert.equal(isTamilNaduCollege('City University of Science'), false);
  assert.equal(isTamilNaduCollege('Global Institute of Management'), false);
  assert.equal(isTamilNaduCollege(''), false);
});

test('parseFlexibleDateToUtc supports ISO, DMY, and human month formats', () => {
  assert.equal(formatUtcDateIso(parseFlexibleDateToUtc('2026-10-25')), '2026-10-25');
  assert.equal(formatUtcDateIso(parseFlexibleDateToUtc('25-10-2026')), '2026-10-25');
  assert.equal(formatUtcDateIso(parseFlexibleDateToUtc('25/10/2026')), '2026-10-25');
  assert.equal(formatUtcDateIso(parseFlexibleDateToUtc('25 Oct 2026')), '2026-10-25');
  assert.equal(formatUtcDateIso(parseFlexibleDateToUtc('October 25, 2026')), '2026-10-25');
  assert.equal(parseFlexibleDateToUtc('2026-02-30'), null);
});

test('real MySQL Tamil Nadu student cohorts exclude Sundays and TN G.O. holidays accurately', () => {
  const dec12 = calculateWorkingDays({
    startDate: '2026-12-12',
    endDate: '2026-12-27',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 100,
  });
  assert.equal(dec12.calendarType, 'TN_GO');
  assert.equal(dec12.totalCalendarDays, 16);
  assert.equal(dec12.sundayCount, 3);
  assert.equal(dec12.holidayCount, 1); // 2026-12-25 Christmas
  assert.equal(dec12.totalWorkingDays, 12);
  assert.equal(dec12.presentDays, 12);
  assert.equal(dec12.attendancePctLabel, '100%');

  const sep14Oct14 = calculateWorkingDays({
    startDate: '2026-09-14',
    endDate: '2026-10-14',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 97,
  });
  assert.equal(sep14Oct14.totalCalendarDays, 31);
  assert.equal(sep14Oct14.sundayCount, 4);
  assert.equal(sep14Oct14.holidayCount, 2); // Vinayakar Chathurthi (14 Sep) + Gandhi Jayanthi (2 Oct)
  assert.equal(sep14Oct14.totalWorkingDays, 25);
  assert.equal(sep14Oct14.presentDays, 24);
  assert.equal(sep14Oct14.attendancePctLabel, '96%');

  const sep28Oct28 = calculateWorkingDays({
    startDate: '2026-09-28',
    endDate: '2026-10-28',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 100,
  });
  assert.equal(sep28Oct28.totalCalendarDays, 31);
  assert.equal(sep28Oct28.sundayCount, 4);
  assert.equal(sep28Oct28.holidayCount, 3); // Gandhi Jayanthi, Ayudha Poojai, Vijayadasami
  assert.equal(sep28Oct28.totalWorkingDays, 24);

  const dec01Dec15 = calculateWorkingDays({
    startDate: '2026-12-01',
    endDate: '2026-12-15',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 100,
  });
  assert.equal(dec01Dec15.totalWorkingDays, 13);

  const nov28Dec14 = calculateWorkingDays({
    startDate: '2026-11-28',
    endDate: '2026-12-14',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 100,
  });
  assert.equal(nov28Dec14.totalWorkingDays, 14);
});

test('non-null derivation from human startDate + duration works across 2026-2027', () => {
  const res = calculateWorkingDays({
    startDate: '25 Oct 2026',
    endDate: null,
    duration: '3 Months',
    collegeName: 'Mahendra Engineering College',
    attendancePct: 98,
  });
  assert.equal(res.endDateDerived, true);
  assert.equal(res.startDate, '2026-10-25');
  assert.equal(res.endDate, '2027-01-25');
  assert.equal(res.totalWorkingDays, 74);
  assert.equal(res.presentDays, 73);
  // Deepavali 2026-11-08 and Uzhavar Thirunal 2027-01-17 fall on Sundays (not double-deducted)
  assert.deepEqual(
    res.holidaysOnSunday.map((h) => h.date),
    ['2026-11-08', '2027-01-17']
  );
  assert.deepEqual(
    res.holidaysExcluded.map((h) => h.date),
    ['2026-12-25', '2027-01-01', '2027-01-15', '2027-01-16', '2027-01-22']
  );
});

test('2025, 2026, and 2027 distinguish TN G.O. vs India DoPT holidays and exclude April 1 bank closing', () => {
  // Holi 2026-03-04: DoPT Gazetted holiday, NOT a TN G.O. holiday
  const holiTn = calculateWorkingDays({
    startDate: '2026-03-02',
    endDate: '2026-03-07',
    collegeName: 'Mahendra College of Engineering',
  });
  const holiIn = calculateWorkingDays({
    startDate: '2026-03-02',
    endDate: '2026-03-07',
    collegeName: 'IIT Delhi',
  });
  assert.equal(holiTn.totalWorkingDays, 6);
  assert.equal(holiIn.totalWorkingDays, 5);
  assert.equal(holiIn.holidaysExcluded[0].name, 'Holi');

  // April 1 bank closing must NOT be excluded for colleges
  const apr1Tn = calculateWorkingDays({
    startDate: '2026-04-01',
    endDate: '2026-04-03',
    collegeName: 'Anna University, Chennai',
  });
  // Apr 1 (Wed working), Apr 2 (Thu working), Apr 3 (Good Friday excluded)
  assert.equal(apr1Tn.totalWorkingDays, 2);
  assert.deepEqual(apr1Tn.holidaysExcluded.map((h) => h.date), ['2026-04-03']);

  // Bakrid 2026: TN observes May 28, DoPT observes May 27 (no double deduction!)
  const bakridTn = calculateWorkingDays({
    startDate: '2026-05-25',
    endDate: '2026-05-30',
    collegeName: 'PSG College of Technology, Coimbatore',
  });
  const bakridIn = calculateWorkingDays({
    startDate: '2026-05-25',
    endDate: '2026-05-30',
    collegeName: 'Pune Institute of Computer Technology',
  });
  assert.equal(bakridTn.totalWorkingDays, 5);
  assert.deepEqual(bakridTn.holidaysExcluded.map((h) => h.date), ['2026-05-28']);
  assert.equal(bakridIn.totalWorkingDays, 5);
  assert.deepEqual(bakridIn.holidaysExcluded.map((h) => h.date), ['2026-05-27']);

  // 2025 Pongal window in TN: Jan 14, 15, 16 excluded; Jan 13, 17, 18 working
  const pongal2025 = calculateWorkingDays({
    startDate: '2025-01-13',
    endDate: '2025-01-18',
    collegeName: 'Sona College of Technology, Salem',
  });
  assert.equal(pongal2025.totalWorkingDays, 3);
  assert.equal(pongal2025.holidayCount, 3);

  // 2027 TN G.O.: Jan 15 (Pongal), Jan 16 (Thiruvalluvar Day), Jan 17 (Sun - not double deducted), Jan 22 (Thai Poosam)
  const jan2027 = calculateWorkingDays({
    startDate: '2027-01-14',
    endDate: '2027-01-23',
    collegeName: 'Mahendra College of Engineering',
  });
  assert.equal(jan2027.totalCalendarDays, 10);
  assert.equal(jan2027.sundayCount, 1);
  assert.equal(jan2027.holidayCount, 3);
  assert.equal(jan2027.totalWorkingDays, 6);
  assert.deepEqual(jan2027.holidaysOnSunday.map((h) => h.date), ['2027-01-17']);
});

test('clamping, reversed dates, and unverified future years behave safely', () => {
  const overPct = calculateWorkingDays({
    startDate: '2026-12-01',
    endDate: '2026-12-15',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 140,
  });
  assert.equal(overPct.presentDays, 13);
  assert.equal(overPct.attendancePctLabel, '100%');

  const negPct = calculateWorkingDays({
    startDate: '2026-12-01',
    endDate: '2026-12-15',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: -15,
  });
  assert.equal(negPct.presentDays, 0);
  assert.equal(negPct.attendancePctLabel, '0%');

  const reversed = calculateWorkingDays({
    startDate: '2026-12-20',
    endDate: '2026-12-10',
    collegeName: 'Mahendra College of Engineering',
  });
  assert.equal(reversed.hasValidRange, false);
  assert.equal(reversed.totalWorkingDays, 0);

  const future = calculateWorkingDays({
    startDate: '2028-01-01',
    endDate: '2028-01-31',
    collegeName: 'Mahendra College of Engineering',
  });
  assert.deepEqual(future.unverifiedYears, [2028]);
  // Fixed statutory holidays in Jan 2028 for TN: Jan 1 (Sat) and Jan 26 (Wed)
  assert.deepEqual(future.holidaysExcluded.map((h) => h.date), ['2028-01-01', '2028-01-26']);
});

test('resolveStudentWorkingDays defaults to holiday calculation and honors explicit CUSTOM overrides', () => {
  // Default / non-custom ignores stale saved working days and uses holiday schedule (14 working days)
  const autoMode = resolveStudentWorkingDays({
    startDate: '2026-11-28',
    endDate: '2026-12-14',
    collegeName: 'Mahendra College of Engineering',
    attendancePct: 100,
    totalWorkingDays: 26,
    presentDays: 26,
    holidayCalendar: 'TN_GO',
  });
  assert.equal(autoMode.isCustom, false);
  assert.equal(autoMode.calendarType, 'TN_GO');
  assert.equal(autoMode.totalWorkingDays, 14);
  assert.equal(autoMode.presentDays, 14);
  assert.equal(autoMode.attendancePctLabel, '100%');

  // Explicit CUSTOM override lets admin set higher total & custom attended working days cleanly
  const customHigher = resolveStudentWorkingDays({
    startDate: '2026-11-28',
    endDate: '2026-12-14',
    collegeName: 'Mahendra College of Engineering',
    totalWorkingDays: 20,
    presentDays: 18,
    holidayCalendar: 'CUSTOM',
  });
  assert.equal(customHigher.isCustom, true);
  assert.equal(customHigher.calendarType, 'CUSTOM');
  assert.equal(customHigher.totalWorkingDays, 20);
  assert.equal(customHigher.presentDays, 18);
  assert.equal(customHigher.attendancePctLabel, '90%');
  assert.equal(customHigher.autoTotalWorkingDays, 14);

  // Custom flag with lower working days & clamping present <= total
  const customLowerClamped = resolveStudentWorkingDays({
    startDate: '2026-11-28',
    endDate: '2026-12-14',
    collegeName: 'Mahendra College of Engineering',
    totalWorkingDays: 12,
    presentDays: 15,
    customWorkingDays: true,
  });
  assert.equal(customLowerClamped.isCustom, true);
  assert.equal(customLowerClamped.totalWorkingDays, 12);
  assert.equal(customLowerClamped.presentDays, 12);
  assert.equal(customLowerClamped.attendancePctLabel, '100%');
});
