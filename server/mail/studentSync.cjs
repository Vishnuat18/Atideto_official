const FIREBASE_BASE = (
  process.env.FIREBASE_DATABASE_URL ||
  process.env.VITE_FIREBASE_DATABASE_URL ||
  'https://nitha-8f9f4-default-rtdb.firebaseio.com'
).replace(/\/+$/, '');
const CLOUD_STUDENTS_PATH = '/erp_live/students.json';
const DEFAULT_TTL_MS = 5 * 60 * 1000;

let lastSyncedAt = 0;
let syncInFlight = null;

function cleanText(value, maxLength = 255) {
  if (value === null || value === undefined) return '';
  return String(value).trim().slice(0, maxLength);
}

function cleanNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeGradYear(record) {
  const candidates = [record.gradYear, record.academicBatch, record.batch];
  for (const candidate of candidates) {
    const value = cleanText(candidate, 50);
    if (!value) continue;
    const year = value.match(/\b(?:19|20)\d{2}\b/);
    if (year) return year[0];
    if (value.length <= 10) return value;
  }
  return null;
}

function cleanJson(value) {
  if (Array.isArray(value)) return JSON.stringify(value);
  if (value && typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return JSON.stringify(Array.isArray(parsed) || (parsed && typeof parsed === 'object') ? parsed : []);
    } catch {
      return JSON.stringify(value.split(',').map((item) => item.trim()).filter(Boolean));
    }
  }
  return JSON.stringify([]);
}

function normalizeCloudStudent(record) {
  if (!record || typeof record !== 'object') return null;
  const email = cleanText(record.email, 255).toLowerCase();
  const studentId = cleanText(
    record.studentId || record.id || record.registerNumber || record.registerNo,
    50
  );
  const name = cleanText(record.name || record.fullName, 255);
  if (!studentId || !name || !email.includes('@')) return null;

  return {
    studentId,
    name,
    email,
    phone: cleanText(record.phone, 50),
    college: cleanText(record.college || record.collegeName, 255) || 'Mahendra Engineering College',
    degree: cleanText(record.degree, 255),
    gradYear: normalizeGradYear(record),
    course: cleanText(record.course || record.domain, 255) || 'Full Stack Web Development',
    domain: cleanText(record.domain || record.course, 255),
    startDate: cleanText(record.startDate, 50),
    batch: cleanText(record.batch || record.academicBatch || record.gradYear, 50) || '2026-MEC',
    status: cleanText(record.status, 50) || 'Verified Enrolled',
    internshipStatus: cleanText(record.internshipStatus, 100) || 'Active Industrial Track',
    internshipDuration: cleanText(record.internshipDuration || record.duration, 50) || '30 Days',
    mentor: cleanText(record.mentor, 255) || 'Atideto Internship Team',
    attendance: cleanNumber(record.attendance, 0),
    score: cleanNumber(record.score, 0),
    feePaid: cleanText(record.feePaid, 50) || '0',
    feeTotal: cleanText(record.feeTotal, 50) || '0',
    paymentStatus: cleanText(record.paymentStatus, 50) || 'Pending',
    tools: cleanJson(record.tools),
    area: cleanJson(record.area),
    certId: cleanText(record.certId, 100) || null,
    offerNo: cleanText(record.offerNo, 100) || null,
    attendanceCertId: cleanText(record.attendanceCertId, 100) || null,
    project: cleanText(record.project, 255) || null,
    issueDate: cleanText(record.issueDate, 50) || null,
    certGenerated: record.certGenerated ? 1 : 0,
    sentToAdministration: record.sentToAdministration ? 1 : 0
  };
}

async function fetchCloudStudents() {
  const response = await fetch(`${FIREBASE_BASE}${CLOUD_STUDENTS_PATH}?_t=${Date.now()}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw new Error(`Cloud student roster returned HTTP ${response.status}`);
  }
  const data = await response.json();
  if (!data) return [];
  if (Array.isArray(data)) return data.filter(Boolean);
  if (typeof data === 'object') return Object.values(data).filter(Boolean);
  return [];
}

async function upsertStudents(pool, students) {
  let inserted = 0;
  let updated = 0;
  for (const student of students) {
    const [existing] = await pool.query(
      'SELECT id FROM students WHERE student_id = ? LIMIT 1',
      [student.studentId]
    );
    await pool.query(
      `INSERT INTO students (
        student_id, name, email, phone, college, degree, grad_year, course, domain,
        start_date, batch, status, internship_status, internship_duration, mentor,
        attendance, score, fee_paid, fee_total, payment_status, tools, area,
        cert_id, offer_no, attendance_cert_id, project, issue_date, cert_generated,
        sent_to_administration
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        email = VALUES(email),
        phone = VALUES(phone),
        college = VALUES(college),
        degree = VALUES(degree),
        grad_year = VALUES(grad_year),
        course = VALUES(course),
        domain = VALUES(domain),
        start_date = VALUES(start_date),
        batch = VALUES(batch),
        status = VALUES(status),
        internship_status = VALUES(internship_status),
        internship_duration = VALUES(internship_duration),
        mentor = VALUES(mentor),
        attendance = VALUES(attendance),
        score = VALUES(score),
        fee_paid = VALUES(fee_paid),
        fee_total = VALUES(fee_total),
        payment_status = VALUES(payment_status),
        tools = VALUES(tools),
        area = VALUES(area),
        cert_id = VALUES(cert_id),
        offer_no = VALUES(offer_no),
        attendance_cert_id = VALUES(attendance_cert_id),
        project = VALUES(project),
        issue_date = VALUES(issue_date),
        cert_generated = VALUES(cert_generated),
        sent_to_administration = VALUES(sent_to_administration)`,
      [
        student.studentId,
        student.name,
        student.email,
        student.phone,
        student.college,
        student.degree,
        student.gradYear,
        student.course,
        student.domain,
        student.startDate,
        student.batch,
        student.status,
        student.internshipStatus,
        student.internshipDuration,
        student.mentor,
        student.attendance,
        student.score,
        student.feePaid,
        student.feeTotal,
        student.paymentStatus,
        student.tools,
        student.area,
        student.certId,
        student.offerNo,
        student.attendanceCertId,
        student.project,
        student.issueDate,
        student.certGenerated,
        student.sentToAdministration
      ]
    );
    if (existing.length > 0) updated += 1;
    else inserted += 1;
  }
  return { inserted, updated };
}

async function archiveMissingStudents(pool, keepStudentIds) {
  if (!keepStudentIds.length) return 0;
  const placeholders = keepStudentIds.map(() => '?').join(',');
  const [result] = await pool.query(
    `UPDATE students
     SET status = 'Archived'
     WHERE student_id NOT IN (${placeholders})
       AND LOWER(COALESCE(status, '')) NOT LIKE 'archived%'`,
    keepStudentIds
  );
  return result.affectedRows || 0;
}

async function syncStudentsFromCloud(pool, options = {}) {
  const ttlMs = Number(options.ttlMs) || DEFAULT_TTL_MS;
  if (!options.force && Date.now() - lastSyncedAt < ttlMs) {
    return { skipped: true, lastSyncedAt };
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const records = await fetchCloudStudents();
    const students = records.map(normalizeCloudStudent).filter(Boolean);
    const unique = Array.from(new Map(students.map((student) => [student.studentId, student])).values());
    if (unique.length === 0) {
      throw new Error('Cloud student roster is empty; MySQL students left unchanged');
    }
    const result = await upsertStudents(pool, unique);
    const archived = await archiveMissingStudents(pool, unique.map((student) => student.studentId));
    lastSyncedAt = Date.now();
    return { skipped: false, cloudCount: records.length, synced: unique.length, ...result, archived, lastSyncedAt };
  })()
    .finally(() => {
      syncInFlight = null;
    });

  return syncInFlight;
}

module.exports = {
  FIREBASE_BASE,
  CLOUD_STUDENTS_PATH,
  normalizeCloudStudent,
  fetchCloudStudents,
  syncStudentsFromCloud
};
