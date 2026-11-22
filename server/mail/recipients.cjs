const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const CATEGORY_ALIASES = {
  students: 'students',
  student: 'students',
  administrators: 'administrators',
  administrator: 'administrators',
  admins: 'administrators',
  admin: 'administrators',
  employees: 'employees',
  employee: 'employees',
  staff: 'employees',
  all: 'all',
  'all users': 'all',
  all_users: 'all'
};

function normalizeEmail(value) {
  return String(value || '').toLowerCase().trim();
}

function isValidEmail(value) {
  const email = normalizeEmail(value);
  return email.length <= 320 && EMAIL_RE.test(email);
}

function normalizeCategories(value) {
  const input = Array.isArray(value) ? value : String(value || '').split(',');
  const result = [];
  input.forEach((item) => {
    const key = String(item || '').toLowerCase().trim();
    const mapped = CATEGORY_ALIASES[key];
    if (mapped && !result.includes(mapped)) result.push(mapped);
  });
  return result.length > 0 ? result : ['students'];
}

function normalizeFilterValue(value) {
  const clean = String(value == null ? '' : value).trim();
  if (!clean || /^all$/i.test(clean)) return '';
  return clean;
}

function normalizeAudience(audience) {
  const raw = audience && typeof audience === 'object' ? audience : {};
  const filters = raw.filters && typeof raw.filters === 'object' ? raw.filters : {};
  const selectionMode = String(raw.selectionMode || raw.selection_mode || 'all').toLowerCase() === 'manual'
    ? 'manual'
    : 'all';
  const includedEmails = Array.from(new Set(
    (Array.isArray(raw.includedEmails) ? raw.includedEmails : [])
      .map(normalizeEmail)
      .filter(isValidEmail)
  ));
  const excludedEmails = Array.from(new Set(
    (Array.isArray(raw.excludedEmails) ? raw.excludedEmails : [])
      .map(normalizeEmail)
      .filter(isValidEmail)
  ));
  const extraEmails = Array.from(new Set(
    (Array.isArray(raw.extraEmails) ? raw.extraEmails : [])
      .map(normalizeEmail)
      .filter(isValidEmail)
  ));
  return {
    categories: normalizeCategories(raw.categories),
    filters: {
      studentDepartment: normalizeFilterValue(filters.studentDepartment),
      studentCourse: normalizeFilterValue(filters.studentCourse),
      studentGradYear: normalizeFilterValue(filters.studentGradYear),
      studentBatch: normalizeFilterValue(filters.studentBatch),
      studentStatus: normalizeFilterValue(filters.studentStatus),
      staffDepartment: normalizeFilterValue(filters.staffDepartment),
      staffRole: normalizeFilterValue(filters.staffRole),
      staffStatus: normalizeFilterValue(filters.staffStatus)
    },
    selectionMode,
    includedEmails,
    excludedEmails,
    extraEmails
  };
}

function normalizeRow(row, type) {
  return {
    recipientType: type,
    recipientRef: row.recipient_ref == null ? '' : String(row.recipient_ref),
    name: String(row.name || '').trim(),
    email: normalizeEmail(row.email),
    department: String(row.department || '').trim(),
    roleOrCourse: String(row.role_or_course || '').trim(),
    batch: String(row.batch || '').trim(),
    academicYear: String(row.academic_year || '').trim(),
    statusLabel: String(row.status_label || '').trim(),
    recipientTypes: [type]
  };
}

async function queryRows(pool, sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return Array.isArray(rows) ? rows : [];
}

async function loadStudents(pool) {
  return queryRows(
    pool,
    `SELECT student_id AS recipient_ref, name, email, degree AS department,
            course AS role_or_course, batch, grad_year AS academic_year,
            status AS status_label
     FROM students
     WHERE email IS NOT NULL AND TRIM(email) <> ''
       AND LOWER(COALESCE(status, '')) NOT LIKE 'archived%'
     ORDER BY name ASC
     LIMIT 20000`
  ).then((rows) => rows.map((row) => normalizeRow(row, 'students')));
}

function isAdministratorUser(row, adminEmail) {
  const email = normalizeEmail(row.email);
  const role = String(row.user_role || '').toLowerCase().trim();
  if (email && email === normalizeEmail(adminEmail)) return true;
  if (Number(row.has_staff_account || 0) === 1) return false;
  if (role === 'admin' || role === 'administrator') return true;
  return email.endsWith('@atideto.in');
}

async function loadAdministrators(pool) {
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || '');
  const rows = await queryRows(
    pool,
    `SELECT u.uid AS recipient_ref, u.name, u.email, u.role AS user_role,
            COALESCE(s.department, 'Administration') AS department,
            COALESCE(s.role, 'Administrator') AS role_or_course,
            COALESCE(s.status, 'Active') AS status_label,
            CASE WHEN s.email IS NULL THEN 0 ELSE 1 END AS has_staff_account,
            '' AS batch, '' AS academic_year
     FROM users u
     LEFT JOIN staff s ON LOWER(s.email) = LOWER(u.email)
     WHERE u.email IS NOT NULL AND TRIM(u.email) <> ''
       AND (LOWER(u.role) IN ('admin', 'administrator') OR LOWER(u.email) LIKE '%@atideto.in' OR LOWER(u.email) = ?)
     ORDER BY u.name ASC
     LIMIT 20000`,
    [adminEmail]
  );
  return rows
    .filter((row) => isAdministratorUser(row, adminEmail))
    .map((row) => normalizeRow(row, 'administrators'));
}

async function loadEmployees(pool, adminEmails) {
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || '');
  const rows = await queryRows(
    pool,
    `SELECT emp_id AS recipient_ref, name, email, department,
            role AS role_or_course, status AS status_label,
            '' AS batch, '' AS academic_year
     FROM staff
     WHERE email IS NOT NULL AND TRIM(email) <> ''
     ORDER BY name ASC
     LIMIT 20000`
  );
  return rows
    .map((row) => normalizeRow(row, 'employees'))
    .filter((row) => !adminEmails.has(row.email) && row.email !== adminEmail);
}

async function loadSuppressions(pool) {
  try {
    const rows = await queryRows(pool, 'SELECT email FROM mail_suppressions');
    return new Set(rows.map((row) => normalizeEmail(row.email)).filter(Boolean));
  } catch {
    return new Set();
  }
}

function matchesStudentFilters(row, filters) {
  if (filters.studentDepartment && row.department !== filters.studentDepartment) return false;
  if (filters.studentCourse) {
    const haystack = `${row.roleOrCourse || ''}`.toLowerCase();
    if (!haystack.includes(filters.studentCourse.toLowerCase())) return false;
  }
  if (filters.studentGradYear && row.academicYear !== filters.studentGradYear) return false;
  if (filters.studentBatch && row.batch !== filters.studentBatch) return false;
  if (filters.studentStatus && row.statusLabel !== filters.studentStatus) return false;
  return true;
}

function matchesStaffFilters(row, filters) {
  if (filters.staffDepartment && row.department !== filters.staffDepartment) return false;
  if (filters.staffRole && row.roleOrCourse !== filters.staffRole) return false;
  if (filters.staffStatus && row.statusLabel !== filters.staffStatus) return false;
  return true;
}

function dedupeByEmail(rows) {
  const map = new Map();
  rows.forEach((row) => {
    if (!isValidEmail(row.email)) return;
    const existing = map.get(row.email);
    if (!existing) {
      map.set(row.email, { ...row });
      return;
    }
    existing.recipientTypes = Array.from(new Set([...existing.recipientTypes, row.recipientType]));
    if (!existing.department && row.department) existing.department = row.department;
    if (!existing.roleOrCourse && row.roleOrCourse) existing.roleOrCourse = row.roleOrCourse;
    if (!existing.batch && row.batch) existing.batch = row.batch;
    if (!existing.academicYear && row.academicYear) existing.academicYear = row.academicYear;
  });
  return Array.from(map.values());
}

async function resolveRecipients(pool, audienceInput) {
  const audience = normalizeAudience(audienceInput);
  const wantsAll = audience.categories.includes('all');
  const wantsStudents = wantsAll || audience.categories.includes('students');
  const wantsAdmins = wantsAll || audience.categories.includes('administrators');
  const wantsEmployees = wantsAll || audience.categories.includes('employees');

  const rows = [];
  if (wantsStudents) {
    const students = await loadStudents(pool);
    rows.push(...students.filter((row) => matchesStudentFilters(row, audience.filters)));
  }

  let adminRows = [];
  if (wantsAdmins) {
    adminRows = await loadAdministrators(pool);
    rows.push(...adminRows.filter((row) => matchesStaffFilters(row, audience.filters)));
  }

  if (wantsEmployees) {
    const adminEmails = new Set(adminRows.map((row) => row.email));
    const employees = await loadEmployees(pool, adminEmails);
    rows.push(...employees.filter((row) => matchesStaffFilters(row, audience.filters)));
  }

  audience.extraEmails.forEach((email) => {
    rows.push({
      recipientType: 'additional',
      recipientRef: '',
      name: '',
      email,
      department: '',
      roleOrCourse: '',
      batch: '',
      academicYear: '',
      statusLabel: '',
      recipientTypes: ['additional']
    });
  });

  const suppressions = await loadSuppressions(pool);
  const included = new Set(audience.includedEmails);
  const extra = new Set(audience.extraEmails);
  const excluded = new Set(audience.excludedEmails);

  let recipients = dedupeByEmail(rows)
    .filter((row) => !suppressions.has(row.email))
    .filter((row) => !excluded.has(row.email))
    .filter((row) => audience.selectionMode === 'manual' ? (included.has(row.email) || extra.has(row.email)) : true);

  const search = String((audienceInput && audienceInput.search) || '').trim().toLowerCase();
  if (search) {
    recipients = recipients.filter((row) =>
      row.name.toLowerCase().includes(search) ||
      row.email.includes(search) ||
      row.department.toLowerCase().includes(search) ||
      row.roleOrCourse.toLowerCase().includes(search)
    );
  }

  recipients.sort((a, b) => {
    const left = (a.name || a.email).toLowerCase();
    const right = (b.name || b.email).toLowerCase();
    return left.localeCompare(right);
  });

  const maxRecipients = Math.max(1, Number(process.env.MAIL_MAX_RECIPIENTS) || 5000);
  if (recipients.length > maxRecipients) {
    const error = new Error(`Recipient count exceeds the configured limit of ${maxRecipients}. Narrow your filters or increase MAIL_MAX_RECIPIENTS.`);
    error.statusCode = 400;
    throw error;
  }

  const byCategory = { students: 0, administrators: 0, employees: 0, additional: 0 };
  recipients.forEach((row) => {
    row.recipientTypes.forEach((type) => {
      if (byCategory[type] != null) byCategory[type] += 1;
    });
  });

  return {
    audience,
    recipients,
    total: recipients.length,
    byCategory
  };
}

async function listRecipients(pool, options = {}) {
  const resolved = await resolveRecipients(pool, options);
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(options.pageSize) || 25));
  const start = (page - 1) * pageSize;
  return {
    recipients: resolved.recipients.slice(start, start + pageSize),
    total: resolved.total,
    page,
    pageSize,
    byCategory: resolved.byCategory
  };
}

async function getRecipientFilters(pool) {
  const result = {
    studentDepartments: [],
    studentCourses: [],
    studentGradYears: [],
    studentBatches: [],
    studentStatuses: [],
    staffDepartments: [],
    staffRoles: [],
    staffStatuses: []
  };

  const distinct = async (sql) => {
    try {
      const [rows] = await pool.query(sql);
      return (Array.isArray(rows) ? rows : [])
        .map((row) => String(row.value || '').trim())
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b));
    } catch {
      return [];
    }
  };

  const [
    studentDepartments,
    studentCourses,
    studentGradYears,
    studentBatches,
    studentStatuses,
    staffDepartments,
    staffRoles,
    staffStatuses
  ] = await Promise.all([
    distinct('SELECT DISTINCT degree AS value FROM students WHERE degree IS NOT NULL AND degree <> \'\''),
    distinct('SELECT DISTINCT course AS value FROM students WHERE course IS NOT NULL AND course <> \'\''),
    distinct('SELECT DISTINCT grad_year AS value FROM students WHERE grad_year IS NOT NULL AND grad_year <> \'\''),
    distinct('SELECT DISTINCT batch AS value FROM students WHERE batch IS NOT NULL AND batch <> \'\''),
    distinct('SELECT DISTINCT status AS value FROM students WHERE status IS NOT NULL AND status <> \'\' AND LOWER(status) NOT LIKE \'archived%\''),
    distinct('SELECT DISTINCT department AS value FROM staff WHERE department IS NOT NULL AND department <> \'\''),
    distinct('SELECT DISTINCT role AS value FROM staff WHERE role IS NOT NULL AND role <> \'\''),
    distinct('SELECT DISTINCT status AS value FROM staff WHERE status IS NOT NULL AND status <> \'\'')
  ]);

  result.studentDepartments = studentDepartments;
  result.studentCourses = studentCourses;
  result.studentGradYears = studentGradYears;
  result.studentBatches = studentBatches;
  result.studentStatuses = studentStatuses;
  result.staffDepartments = staffDepartments;
  result.staffRoles = staffRoles;
  result.staffStatuses = staffStatuses;
  return result;
}

module.exports = {
  EMAIL_RE,
  normalizeEmail,
  isValidEmail,
  normalizeCategories,
  normalizeAudience,
  isAdministratorUser,
  resolveRecipients,
  listRecipients,
  getRecipientFilters,
  loadSuppressions
};
