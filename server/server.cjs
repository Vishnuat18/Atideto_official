const http = require('http');
const crypto = require('crypto');
const zlib = require('zlib');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// Automatically load .env configuration if present
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
  try {
    const envLines = fs.readFileSync(envPath, 'utf8').split('\n');
    envLines.forEach(line => {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
        const eqIdx = trimmed.indexOf('=');
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if (/^"[^"]*"$/.test(val) || /^'[^']*'$/.test(val)) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) process.env[key] = val;
      }
    });
  } catch (err) {
    console.warn('[SERVER] Could not load .env file:', err.message);
  }
}

const {
  signAuthToken,
  signPre2faToken,
  verifyPre2faToken,
  authenticateUser,
  authenticateAdmin,
  authenticateWithDb,
  getAuthSecret,
  isAdminIdentity,
  safeEqual
} = require('./authTokens.cjs');
const { hashPassword, isHashedPassword, verifyPassword, verifyFirebaseIdToken } = require('./firebaseVerify.cjs');
const { handleMailRoutes } = require('./mail/router.cjs');
const { startMailWorker, dispatchMail } = require('./mail/sender.cjs');
const { handleFinanceRoutes } = require('./finance/router.cjs');
const { syncStudentsFeesToRtdb, syncAllMysqlFeesToRtdb } = require('./finance/studentFeeSync.cjs');
const { handleQrRoutes } = require('./qrHandlers.cjs');
const { calculateWorkingDays, resolveStudentWorkingDays } = require('./attendanceHolidays.cjs');

async function recomputeStudentsWorkingDays(p, studentIds, options = {}) {
  if (!Array.isArray(studentIds) || studentIds.length === 0) return;
  const force = Boolean(options.force);
  const placeholders = studentIds.map(() => '?').join(', ');
  const [rows] = await p.query(
    `SELECT student_id, college, start_date, end_date, internship_duration, attendance, holiday_calendar
     FROM students
     WHERE student_id IN (${placeholders}) OR CAST(id AS CHAR) IN (${placeholders})`,
    [...studentIds, ...studentIds]
  );
  for (const r of rows) {
    if (!force && String(r.holiday_calendar || '').toUpperCase().trim() === 'CUSTOM') {
      continue;
    }
    const calc = calculateWorkingDays({
      startDate: r.start_date,
      endDate: r.end_date,
      duration: r.internship_duration,
      collegeName: r.college,
      attendancePct: r.attendance,
    });
    if (!calc.hasValidRange) continue;
    await p.query(
      `UPDATE students
       SET total_working_days = ?, present_days = ?, holiday_calendar = ?
       WHERE student_id = ?`,
      [calc.totalWorkingDays, calc.presentDays, calc.calendarType, r.student_id]
    );
  }
}
const { syncCloudToMysql } = require('./syncCloudToMysql.cjs');
const {
  parseOptionalRupeesToPaise,
  formatPaiseToInr,
  derivePaymentStatus,
  formatIstDate
} = require('./finance/money.cjs');
const financeRepo = require('./finance/repository.cjs');

function setCorsHeaders(res) {
  if (typeof res.setHeader === 'function') {
    res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Mail-Worker-Secret');
  } else if (typeof res.header === 'function') {
    res.header('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Mail-Worker-Secret');
  } else if (typeof res.set === 'function') {
    res.set('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, X-Mail-Worker-Secret');
  }
}

function sendJson(res, statusCode, data) {
  setCorsHeaders(res);
  if (typeof res.status === 'function' && typeof res.json === 'function' && !res.headersSent) {
    return res.status(statusCode).json(data);
  }
  const payload = JSON.stringify(data);
  const useGzip = Boolean(res._acceptsGzip && payload.length > 1024);
  const body = useGzip ? zlib.gzipSync(payload) : payload;
  if (!res.headersSent && typeof res.writeHead === 'function') {
    const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*'
    };
    if (useGzip) {
      headers['Content-Encoding'] = 'gzip';
      headers['Vary'] = 'Accept-Encoding';
    }
    res.writeHead(statusCode, headers);
  }
  if (typeof res.end === 'function') {
    res.end(body);
  }
}

function parseBody(req) {
  if (Buffer.isBuffer(req.body)) {
    const raw = req.body.toString('utf8').trim();
    if (!raw) return Promise.resolve({});
    try { return Promise.resolve(JSON.parse(raw)); }
    catch { return Promise.resolve({}); }
  }
  if (req.body && typeof req.body === 'object') {
    return Promise.resolve(req.body);
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return Promise.resolve(JSON.parse(req.body)); }
    catch { return Promise.resolve({}); }
  }
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch (err) { resolve({}); }
    });
    req.on('error', reject);
  });
}

const PORT = process.env.PORT || 5000;

// Database Connection Pool
let pool;
function getPool() {
  if (!pool) {
    if (process.env.DATABASE_URL) {
      pool = mysql.createPool(process.env.DATABASE_URL);
    } else {
      const isCloudDb = process.env.DB_HOST && process.env.DB_HOST !== 'localhost' && process.env.DB_HOST !== '127.0.0.1';
      pool = mysql.createPool({
        host: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        database: process.env.DB_NAME || 'atideto',
        ssl: process.env.DB_SSL === 'true' || isCloudDb ? { rejectUnauthorized: false } : undefined,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        connectTimeout: 5000
      });
    }
  }
  return pool;
}

// Generate collision-resistant unique IDs
function generateUniqueId(prefix) {
  const time = Date.now().toString(36).toUpperCase();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${time}-${rand}`;
}

// Domain and College Normalizers
function normalizeDomain(domain) {
  if (!domain) return 'Full Stack Web Development';
  const clean = String(domain).trim();
  const lower = clean.toLowerCase();
  if (lower.includes('full stack') || lower.includes('fullstack') || lower.includes('mern') || lower.includes('mean')) {
    if (lower.includes('java')) return 'Full Stack Web Development (Java)';
    if (lower.includes('mean')) return 'Full Stack Development (MEAN Stack)';
    if (lower.includes('mern')) return 'Full Stack Development (MERN Stack)';
    return 'Full Stack Web Development';
  }
  if (lower.includes('web dev') || lower.includes('web development')) return 'Web Development';
  if (lower.includes('python')) return 'Python Programming';
  if (lower.includes('cyber') || lower.includes('security')) return 'Cyber Security';
  if (lower.includes('data science') || lower.includes('machine learning')) return 'Data Science';
  if (lower.includes('data anal') || lower.includes('power bi')) return 'Data Analytics';
  if (lower.includes('java') && !lower.includes('script')) return 'Core Java';
  if (lower.includes('cloud') || lower.includes('devops')) return 'Cloud Computing & DevOps';
  if ((lower.includes('ui') && lower.includes('ux')) || lower.includes('design')) return 'UI / UX Design';
  if (lower.includes('mobile') || lower.includes('app dev') || lower.includes('flutter')) return 'Mobile App Development';
  if (lower.includes('digital market') || lower.includes('marketing')) return 'Digital Marketing';
  return clean.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function normalizeCollege(college) {
  if (!college) return '';
  return String(college).trim().replace(/[\s,]+$/, '');
}

// Route handlers
function handleHealth(req, res) {
  sendJson(res, 200, { success: true, message: 'API healthy', timestamp: new Date().toISOString() });
}

async function handleDbStatus(req, res) {
  const adminCheck = authenticateAdmin(req);
  try {
    const p = getPool();
    const conn = await p.getConnection();
    try {
      const [live] = await conn.query('SELECT 1 as live');
      const base = {
        success: true,
        live: Array.isArray(live) && live.length > 0,
        database: process.env.DB_NAME || 'atideto',
      };
      if (adminCheck.ok) {
        const [tables] = await conn.query('SHOW TABLES');
        base.host = process.env.DB_HOST || 'localhost:3306';
        base.tables = Array.isArray(tables) ? tables.map(t => Object.values(t)[0]) : [];
      }
      sendJson(res, 200, base);
    } finally {
      conn.release();
    }
  } catch (err) {
    sendJson(res, 200, {
      success: false,
      live: false,
      connected: false,
      database: process.env.DB_NAME || 'atideto',
      error: 'DB connection unavailable',
    });
  }
}

const SAFE_OVERVIEW_TABLES = {
  students:
    'SELECT student_id, register_number, name, email, college, batch, domain, payment_status, assigned_fee_paise, paid_amount_paise, fee_paid, fee_total, status, enrolled_date FROM students ORDER BY id DESC LIMIT 100',
  staff:
    'SELECT emp_id, name, email, role, department, status, is_active, finance_role FROM staff ORDER BY id ASC LIMIT 100',
  clients:
    'SELECT client_id, name, industry, contact_person, email, mou_status, contract_value, quotation_amount_paise, received_amount_paise FROM clients ORDER BY id ASC LIMIT 100',
  registrations:
    'SELECT reg_id, student_name, email, college, domain, mode, step_status, created_at FROM registrations ORDER BY id DESC LIMIT 100',
  payments:
    'SELECT txn_id, source_type, student_id, client_id, entry_type, amount_paise, method, status, payment_date, payer_name, reconciliation_status FROM payment_transactions ORDER BY id DESC LIMIT 100',
  company_expenses:
    'SELECT expense_id, title, category, expense_date, amount_paise, status, funding_source, reimbursement_status, spent_by_name FROM company_expenses WHERE deleted_at IS NULL ORDER BY expense_date DESC, id DESC LIMIT 100',
  qr_campaigns:
    'SELECT id, college_name, label, amount_paise, active, submission_count, start_date, end_date, duration FROM qr_campaigns ORDER BY created_at DESC LIMIT 100',
};

async function handleDatabaseOverview(req, res, parsedUrl) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) {
    return sendJson(res, auth.status, { success: false, error: auth.error });
  }
  const tableName = String(parsedUrl.searchParams.get('table') || 'students').trim().toLowerCase();
  const query = SAFE_OVERVIEW_TABLES[tableName];
  if (!query) {
    return sendJson(res, 400, {
      success: false,
      error: 'Unsupported table overview request.',
      allowedTables: Object.keys(SAFE_OVERVIEW_TABLES),
    });
  }
  try {
    const [rows] = await p.query(query);
    return sendJson(res, 200, {
      success: true,
      table: tableName,
      rows: Array.isArray(rows) ? rows : [],
      rowCount: Array.isArray(rows) ? rows.length : 0,
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

function ensureAuthSecretConfigured(res, useMessageField = false) {
  if (getAuthSecret()) return true;
  const msg = 'Server authentication secret (JWT_SECRET) is not configured in environment variables.';
  sendJson(res, 503, useMessageField
    ? { success: false, code: 'AUTH_SECRET_MISSING', message: msg, error: msg }
    : { success: false, code: 'AUTH_SECRET_MISSING', error: msg }
  );
  return false;
}

async function resolveStaffContext(p, email) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  try {
    const [staffRows] = await p.query(
      `SELECT emp_id, user_uid, name, email, status, is_active, finance_role
       FROM staff WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
      [cleanEmail]
    );
    if (!Array.isArray(staffRows) || staffRows.length === 0) {
      return { found: false, active: true, memberId: null, financeRole: null, name: null, dbUnavailable: false };
    }
    const s = staffRows[0];
    const statusLower = String(s.status || 'Active').toLowerCase().trim();
    const isRevoked = s.is_active === 0 || ['inactive', 'disabled', 'suspended', 'removed'].includes(statusLower);
    return {
      found: true,
      active: !isRevoked,
      memberId: s.emp_id,
      financeRole: s.finance_role || 'admin',
      name: s.name || null,
      dbUnavailable: false,
    };
  } catch {
    try {
      const staffList = await getCloudStaffListServer();
      const s = staffList.find(
        (item) => item && String(item.email || '').toLowerCase().trim() === cleanEmail
      );
      if (s) {
        const statusLower = String(s.status || 'Active').toLowerCase().trim();
        const isRevoked =
          s.is_active === 0 ||
          s.isActive === false ||
          ['inactive', 'disabled', 'suspended', 'removed'].includes(statusLower);
        return {
          found: true,
          active: !isRevoked,
          memberId: s.emp_id || s.empId || null,
          financeRole: s.finance_role || s.financeRole || 'admin',
          name: s.name || null,
          dbUnavailable: true,
        };
      }
    } catch { /* ignore cloud staff fallback notice */ }
    return { found: false, active: true, memberId: null, financeRole: null, name: null, dbUnavailable: true };
  }
}

function buildLoginResponsePayload(userObj, enforce2fa = false) {
  if (enforce2fa) {
    const methods = [];
    if (process.env.ADMIN_TOTP_SECRET) methods.push('totp');
    methods.push('email');
    return {
      success: true,
      requires2fa: true,
      pre2faToken: signPre2faToken(userObj, methods),
      methods,
      user: userObj,
    };
  }
  return {
    success: true,
    user: userObj,
    token: signAuthToken(userObj),
    pre2faToken: signPre2faToken(userObj, process.env.ADMIN_TOTP_SECRET ? ['totp', 'email'] : ['email']),
  };
}

// Secure database-verified login endpoint (zero hardcoded password backdoors)
function checkLoginScope(loginScope, userObj) {
  const scope = String(loginScope || '').toLowerCase().trim();
  const role = String(userObj?.role || '').toLowerCase();
  if (scope === 'student' && (role === 'admin' || role === 'staff')) {
    return {
      ok: false,
      status: 403,
      error: 'Administrator and staff accounts must sign in using the Admin Login portal.',
    };
  }
  if (scope === 'admin' && role !== 'admin' && role !== 'staff') {
    return {
      ok: false,
      status: 403,
      error: 'Administrator or active company staff credentials required.',
    };
  }
  return { ok: true };
}

async function handleLogin(req, res) {
  try {
    const body = await parseBody(req);
    const email = (body.email || '').toLowerCase().trim();
    const password = (body.password || '').trim();
    const loginScope = String(body.loginScope || '').toLowerCase().trim();
    const enforce2faEnv =
      Boolean(process.env.ADMIN_TOTP_SECRET) || process.env.ADMIN_2FA_REQUIRED === 'true';

    if (!email || !password) {
      return sendJson(res, 400, { success: false, error: 'Email and password are required' });
    }

    if (!ensureAuthSecretConfigured(res)) return;

    const p = getPool();
    const staffCtx = await resolveStaffContext(p, email);
    if (staffCtx.found && !staffCtx.active) {
      return sendJson(res, 403, {
        success: false,
        error: 'Company member account is inactive or disabled. Contact administrator.',
      });
    }

    // 1. Optional environment-configured break-glass administrator (requires explicit env vars)
    const envAdminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
    const envAdminPass = (process.env.ADMIN_PASSWORD || '').trim();
    if (envAdminEmail && envAdminPass && email === envAdminEmail && safeEqual(password, envAdminPass)) {
      const userObj = {
        uid: 'usr-admin-01',
        name: 'Administrator',
        email: envAdminEmail,
        role: 'admin',
        memberId: staffCtx.memberId || 'EMP-ADMIN',
        financeRole: 'admin',
        provider: 'env',
      };
      const scopeCheck = checkLoginScope(loginScope, userObj);
      if (!scopeCheck.ok) return sendJson(res, scopeCheck.status, { success: false, error: scopeCheck.error });
      return sendJson(res, 200, buildLoginResponsePayload(userObj, enforce2faEnv && body.request2fa !== false));
    }

    // 2. Check database users table with per-user password verification & scrypt upgrade
    if (!staffCtx.dbUnavailable) {
      try {
        const [users] = await p.query(
          'SELECT id, uid, name, email, role, password FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
          [email]
        );

        if (Array.isArray(users) && users.length > 0) {
          const u = users[0];
          if (String(u.role || '').toLowerCase() === 'revoked') {
            return sendJson(res, 403, { success: false, error: 'Account access has been revoked.' });
          }
          if (u.password && verifyPassword(password, u.password)) {
            const resolvedRole =
              staffCtx.found ? (staffCtx.financeRole === 'member' ? 'staff' : 'admin') : u.role || 'student';
            const finalRole = isAdminIdentity(u.email, resolvedRole) ? 'admin' : resolvedRole;
            if (!isHashedPassword(u.password)) {
              const upgradedHash = hashPassword(password);
              try {
                await p.query('UPDATE users SET password = ? WHERE id = ?', [upgradedHash, u.id]);
              } catch {
                /* non-fatal legacy hash upgrade */
              }
              saveCloudUserServer({
                uid: u.uid || String(u.id),
                name: staffCtx.name || u.name,
                email: u.email,
                role: finalRole,
                password: upgradedHash,
                provider: 'sql',
              }).catch(() => {});
            }
            const userObj = {
              uid: u.uid || String(u.id),
              name: staffCtx.name || u.name,
              email: u.email,
              role: finalRole,
              memberId: staffCtx.memberId || null,
              financeRole: staffCtx.financeRole || (resolvedRole === 'admin' ? 'admin' : null),
              provider: 'sql',
            };
            const scopeCheck = checkLoginScope(loginScope, userObj);
            if (!scopeCheck.ok) return sendJson(res, scopeCheck.status, { success: false, error: scopeCheck.error });
            const require2fa =
              userObj.role === 'admin' && (enforce2faEnv || body.require2fa === true);
            return sendJson(res, 200, buildLoginResponsePayload(userObj, require2fa));
          }
        }
      } catch (dbErr) {
        console.warn('[SERVER] User DB lookup notice:', dbErr.message);
      }
    }

    // 3. Check Cloud RTDB users ONLY using verified stored password (zero backdoor strings)
    try {
      const cloudUser = await getCloudUserServer(email);
      if (cloudUser && String(cloudUser.role || '').toLowerCase() === 'revoked') {
        return sendJson(res, 403, { success: false, error: 'Account access has been revoked.' });
      }
      if (cloudUser && cloudUser.password && verifyPassword(password, cloudUser.password)) {
        const cloudRoleLower = String(cloudUser.role || '').toLowerCase();
        const role =
          staffCtx.found
            ? staffCtx.financeRole === 'member'
              ? 'staff'
              : 'admin'
            : cloudRoleLower === 'admin' && isAdminIdentity(email, 'admin')
            ? 'admin'
            : cloudRoleLower === 'staff'
            ? 'staff'
            : 'student';
        if (!isHashedPassword(cloudUser.password)) {
          saveCloudUserServer({
            ...cloudUser,
            email,
            role,
            password: hashPassword(password),
          }).catch(() => {});
        }
        const userObj = {
          uid: cloudUser.uid || `usr-${Date.now()}`,
          name: staffCtx.name || cloudUser.name || email.split('@')[0],
          email: cloudUser.email || email,
          role,
          memberId: staffCtx.memberId || null,
          financeRole: staffCtx.financeRole || (role === 'admin' ? 'admin' : null),
          provider: 'cloud_rtdb',
        };
        const scopeCheck = checkLoginScope(loginScope, userObj);
        if (!scopeCheck.ok) return sendJson(res, scopeCheck.status, { success: false, error: scopeCheck.error });
        const require2fa =
          userObj.role === 'admin' && (enforce2faEnv || body.require2fa === true);
        return sendJson(res, 200, buildLoginResponsePayload(userObj, require2fa));
      }
    } catch (cloudErr) {
      console.warn('[SERVER] Cloud RTDB login check notice:', cloudErr.message);
    }

    return sendJson(res, 401, {
      success: false,
      error: 'Invalid credentials. Please verify your email and password or click Forgot? to recover your account.',
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: 'Authentication internal error' });
  }
}

// Public Self-Signup (strictly limited to student role)
async function handleRegister(req, res) {
  try {
    const body = await parseBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').toLowerCase().trim();
    const password = String(body.password || '').trim();

    if (!name || !email || password.length < 6) {
      return sendJson(res, 400, {
        success: false,
        error: 'Name, valid email, and password (min 6 characters) are required.',
      });
    }
    if (!ensureAuthSecretConfigured(res)) return;

    const p = getPool();
    const hashed = hashPassword(password);
    let uid = generateUniqueId('usr');
    let savedInMysql = false;

    try {
      const [existing] = await p.query(
        'SELECT id, password FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
        [email]
      );
      if (Array.isArray(existing) && existing.length > 0 && existing[0].password) {
        return sendJson(res, 409, {
          success: false,
          error: 'An account with this email already exists. Please sign in instead.',
        });
      }

      // Security rule: public registration ALWAYS assigns role = 'student', never admin/staff.
      await p.query(
        `INSERT INTO users (uid, name, email, password, role, provider)
         VALUES (?, ?, ?, ?, 'student', 'sql')
         ON DUPLICATE KEY UPDATE name = VALUES(name), password = VALUES(password)`,
        [uid, name, email, hashed]
      );
      savedInMysql = true;
    } catch (dbErr) {
      console.warn('[SERVER] Registration DB fallback notice:', dbErr.message);
      const cloudExisting = await getCloudUserServer(email);
      if (cloudExisting && cloudExisting.password) {
        return sendJson(res, 409, {
          success: false,
          error: 'An account with this email already exists. Please sign in instead.',
        });
      }
      if (cloudExisting && cloudExisting.uid) uid = cloudExisting.uid;
    }

    await saveCloudUserServer({
      uid,
      name,
      email,
      role: 'student',
      password: hashed,
      provider: savedInMysql ? 'sql' : 'cloud_rtdb',
    });

    const userObj = { uid, name, email, role: 'student', provider: savedInMysql ? 'sql' : 'cloud_rtdb' };
    return sendJson(res, 201, {
      success: true,
      user: userObj,
      token: signAuthToken(userObj),
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: 'Registration failed.' });
  }
}

// Firebase OAuth / Email Token Exchange (RS256 verified against Google certs)
async function handleFirebaseSession(req, res) {
  try {
    const body = await parseBody(req);
    const idToken = String(body.idToken || '').trim();
    if (!idToken) {
      return sendJson(res, 400, { success: false, error: 'Firebase ID token is required.' });
    }

    const claims = await verifyFirebaseIdToken(idToken);
    if (!claims.email) {
      return sendJson(res, 400, { success: false, error: 'Firebase account has no verified email.' });
    }
    if (!ensureAuthSecretConfigured(res)) return;

    const email = claims.email;
    const loginScope = String(body.loginScope || '').toLowerCase().trim();
    const p = getPool();
    const staffCtx = await resolveStaffContext(p, email);
    if (staffCtx.found && !staffCtx.active) {
      return sendJson(res, 403, {
        success: false,
        error: 'Company member account is inactive or disabled. Contact administrator.',
      });
    }

    let role = 'student';
    let uid = claims.uid;
    let displayName = staffCtx.name || claims.name || email.split('@')[0];

    let handledByDb = false;
    if (!staffCtx.dbUnavailable) {
      try {
        const [users] = await p.query(
          'SELECT id, uid, name, role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
          [email]
        );

        if (Array.isArray(users) && users.length > 0) {
          const u = users[0];
          if (String(u.role || '').toLowerCase() === 'revoked') {
            return sendJson(res, 403, { success: false, error: 'Account access has been revoked.' });
          }
          uid = u.uid || uid;
          displayName = staffCtx.name || u.name || displayName;
          if (staffCtx.found) {
            role = staffCtx.financeRole === 'member' ? 'staff' : 'admin';
          } else if (u.role === 'admin' || isAdminIdentity(email, u.role)) {
            role = 'admin';
          } else if (u.role === 'staff') {
            role = 'staff';
          }
          await p.query(
            'UPDATE users SET avatar_url = COALESCE(?, avatar_url), provider = ? WHERE id = ?',
            [claims.picture, claims.provider, u.id]
          );
        } else {
          if (staffCtx.found) {
            role = staffCtx.financeRole === 'member' ? 'staff' : 'admin';
          } else if (isAdminIdentity(email, 'student') && claims.emailVerified) {
            role = 'admin';
          }
          await p.query(
            'INSERT INTO users (uid, name, email, role, provider, avatar_url) VALUES (?, ?, ?, ?, ?, ?)',
            [uid, displayName, email, role, claims.provider, claims.picture]
          );
        }
        handledByDb = true;
      } catch (dbErr) {
        console.warn('[SERVER] Firebase session DB fallback notice:', dbErr.message);
      }
    }

    if (!handledByDb) {
      const cloudUser = await getCloudUserServer(email);
      if (cloudUser && String(cloudUser.role || '').toLowerCase() === 'revoked') {
        return sendJson(res, 403, { success: false, error: 'Account access has been revoked.' });
      }
      if (cloudUser) {
        uid = cloudUser.uid || uid;
        displayName = staffCtx.name || cloudUser.name || displayName;
      }
      const cloudRoleLower = String(cloudUser?.role || '').toLowerCase();
      if (staffCtx.found) {
        role = staffCtx.financeRole === 'member' ? 'staff' : 'admin';
      } else if ((cloudRoleLower === 'admin' || isAdminIdentity(email, 'student')) && claims.emailVerified) {
        role = 'admin';
      } else if (cloudRoleLower === 'staff') {
        role = 'staff';
      }
    }

    const userObj = {
      uid,
      name: displayName,
      email,
      role,
      memberId: staffCtx.memberId || null,
      financeRole: staffCtx.financeRole || (role === 'admin' ? 'admin' : null),
      provider: claims.provider,
      avatarUrl: claims.picture || undefined,
    };

    if (loginScope) {
      const scopeCheck = checkLoginScope(loginScope, userObj);
      if (!scopeCheck.ok) return sendJson(res, scopeCheck.status, { success: false, error: scopeCheck.error });
    }

    const enforce2faEnv =
      Boolean(process.env.ADMIN_TOTP_SECRET) || process.env.ADMIN_2FA_REQUIRED === 'true';
    const require2fa = role === 'admin' && (enforce2faEnv || body.require2fa === true);

    return sendJson(res, 200, buildLoginResponsePayload(userObj, require2fa));
  } catch (err) {
    return sendJson(res, 401, {
      success: false,
      error: (err && err.message) || 'Invalid Firebase authentication token.',
    });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// ADMIN 2FA & GOOGLE AUTHENTICATOR (RFC 6238 TOTP - NO STATIC DEFAULTS)
// ─────────────────────────────────────────────────────────────────────────────
const emailPasscodes = new Map();

function base32ToBuffer(base32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0, index = 0;
  const clean = (base32 || '').toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  const output = Buffer.alloc(Math.floor(clean.length * 5 / 8));
  for (let i = 0; i < clean.length; i++) {
    const val = alphabet.indexOf(clean[i]);
    if (val === -1) continue;
    value = (value << 5) | val;
    bits += 5;
    if (bits >= 8) {
      output[index++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }
  return output.slice(0, index);
}

function generateTOTP(secret, stepOffset = 0) {
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigInt64BE(BigInt(counter));
  const key = base32ToBuffer(secret);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = ((hmac[offset] & 0x7f) << 24) |
               ((hmac[offset + 1] & 0xff) << 16) |
               ((hmac[offset + 2] & 0xff) << 8) |
               (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

function verifyTOTP(token, secret) {
  if (!secret || !token) return false;
  for (const offset of [0, -1, 1]) {
    if (safeEqual(generateTOTP(secret, offset), String(token).trim())) return true;
  }
  return false;
}

// 2FA Verification Handler (REQUIRES valid pre2faToken issued after primary auth)
async function handleVerify2fa(req, res) {
  try {
    const body = await parseBody(req);
    const { pre2faToken, method, code } = body;
    const preAuth = verifyPre2faToken(pre2faToken);
    if (!preAuth) {
      return sendJson(res, 401, {
        success: false,
        error: 'Valid pre-authentication session expired or missing. Please sign in again.',
      });
    }

    const cleanEmail = preAuth.email.toLowerCase().trim();
    const cleanCode = String(code || '').trim();
    if (!cleanCode) {
      return sendJson(res, 400, { success: false, error: 'Verification code is required.' });
    }

    let isValid = false;

    if (method === 'totp') {
      const configuredTotpSecret = String(process.env.ADMIN_TOTP_SECRET || '').trim();
      if (!configuredTotpSecret) {
        return sendJson(res, 400, {
          success: false,
          error: 'TOTP secret is not configured on the server. Use Email 2FA verification instead.',
        });
      }
      isValid = verifyTOTP(cleanCode, configuredTotpSecret);
    } else if (method === 'email') {
      const stored = emailPasscodes.get(cleanEmail);
      if (stored && safeEqual(stored.code, cleanCode) && Date.now() <= stored.expires) {
        emailPasscodes.delete(cleanEmail);
        isValid = true;
      } else {
        const cloudStored = await getCloudOtpServer(`2fa_${cleanEmail}`);
        if (
          cloudStored &&
          safeEqual(String(cloudStored.code || ''), cleanCode) &&
          Date.now() <= Number(cloudStored.expires)
        ) {
          await deleteCloudOtpServer(`2fa_${cleanEmail}`);
          isValid = true;
        }
      }
    } else {
      return sendJson(res, 400, { success: false, error: 'Unsupported 2FA verification method.' });
    }

    if (!isValid) {
      return sendJson(res, 401, {
        success: false,
        error: 'Invalid or expired 2FA code. Please check your verification passcode.',
      });
    }
    if (!ensureAuthSecretConfigured(res)) return;

    const userObj = {
      uid: preAuth.uid || 'usr-admin-01',
      name: preAuth.name || 'Administrator',
      email: cleanEmail,
      role: preAuth.role || 'admin',
      memberId: preAuth.memberId || null,
      financeRole: preAuth.financeRole || 'admin',
      provider: '2fa',
    };

    return sendJson(res, 200, {
      success: true,
      message: 'Two-factor authentication verified successfully',
      user: userObj,
      token: signAuthToken(userObj),
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// EMAIL DISPATCHER & ATIDETO BRAND TEMPLATES
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function buildOtpHtmlEmail({ otp, title = 'Password Reset Verification Code', is2Fa = false, hasLogo = true }) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} - Atideto Technologies</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #F8FAFC; padding: 40px 16px;">
    <tr>
      <td align="center">
        <!-- Main Card -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 520px; background-color: #FFFFFF; border-radius: 20px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); border: 1px solid #E2E8F0; overflow: hidden;">
          
          <!-- Brand Header -->
          <tr>
            <td style="padding: 32px 32px 24px 32px; text-align: center; border-bottom: 1px solid #F1F5F9;">
              <table border="0" cellspacing="0" cellpadding="0" align="center">
                <tr>
                  <td align="center" style="vertical-align: middle;">
                    ${hasLogo ? '<img src="cid:atideto-logo" alt="Atideto Technologies" width="48" height="44" style="display: block; margin: 0 auto 10px auto; width: 48px; height: 44px; border: 0;" />' : '<div style="display: inline-block; width: 44px; height: 44px; line-height: 44px; background: linear-gradient(135deg, #0066FF, #0044B3); border-radius: 12px; color: #FFFFFF; font-weight: 900; font-size: 22px; margin-bottom: 8px;">A</div>'}
                    <div style="font-size: 22px; font-weight: 800; color: #0F172A; letter-spacing: -0.5px;">
                      atideto<span style="color: #0066FF;">.</span>
                    </div>
                    <div style="font-size: 10px; font-weight: 800; color: #64748B; text-transform: uppercase; letter-spacing: 2px; margin-top: 2px;">
                      Technologies
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td style="padding: 32px;">
              <h1 style="font-size: 20px; font-weight: 800; color: #0F172A; margin: 0 0 10px 0; text-align: center;">
                ${title}
              </h1>
              <p style="font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 24px 0; text-align: center;">
                ${is2Fa ? 'A sign-in attempt requires two-step verification for your administrator account.' : 'We received a request to reset the password for your Atideto Technologies account.'} Use the verification passcode below to continue:
              </p>

              <!-- OTP Code Display Card -->
              <div style="background-color: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 16px; padding: 24px; text-align: center; margin: 0 0 24px 0;">
                <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; color: #64748B; margin-bottom: 10px;">
                  Verification Passcode
                </div>
                <div style="display: inline-block; background-color: #FFFFFF; border: 2px solid #0066FF; border-radius: 12px; padding: 12px 28px; font-size: 34px; font-weight: 800; font-family: 'SF Mono', Consolas, Menlo, Monaco, monospace; color: #0066FF; letter-spacing: 12px; text-indent: 12px; box-shadow: 0 4px 14px rgba(0, 102, 255, 0.12);">
                  ${otp}
                </div>
                <div style="font-size: 11px; font-weight: 600; color: #94A3B8; margin-top: 12px;">
                  Valid for 15 minutes â€¢ One-time use only
                </div>
              </div>

              <!-- Spam Folder Notice -->
              <div style="background-color: #FFFBEB; border-left: 4px solid #F59E0B; padding: 14px 16px; border-radius: 8px; margin: 0 0 24px 0;">
                <p style="font-size: 12px; line-height: 1.5; color: #92400E; margin: 0;">
                  <strong>Note:</strong> If you did not receive this email in your primary inbox, please <strong>check your Spam or Junk folder</strong> and mark it as <em>"Not Spam"</em>.
                </p>
              </div>

              <p style="font-size: 12px; line-height: 1.5; color: #64748B; margin: 0; text-align: center;">
                If you did not initiate this request, you can safely disregard this email. Your password will remain unchanged.
              </p>
            </td>
          </tr>

          <!-- Corporate Footer -->
          <tr>
            <td style="padding: 24px 32px 32px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
              <p style="font-size: 12px; font-weight: 700; color: #334155; margin: 0 0 4px 0;">
                Atideto Technologies Pvt. Ltd.
              </p>
              <p style="font-size: 11px; color: #64748B; margin: 0 0 8px 0;">
                Salem, Tamil Nadu, India â€¢ <a href="mailto:contact@atideto.in" style="color: #0066FF; text-decoration: none;">contact@atideto.in</a>
              </p>
              <p style="font-size: 10px; color: #94A3B8; margin: 0;">
                Â© 2026 Atideto Technologies. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Authoritative Cloud RTDB Synchronizer for Serverless Multi-Instance Sessions
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
const RTDB_BASE = (process.env.VITE_FIREBASE_DATABASE_URL || 'https://nitha-8f9f4-default-rtdb.firebaseio.com').replace(/\/+$/, '') + '/erp_live';

function encodeEmailKey(email) {
  return String(email || '').toLowerCase().trim().replace(/\./g, '_dot_').replace(/@/g, '_at_');
}

async function saveCloudOtpServer(email, otp, expiresAt) {
  try {
    const key = encodeEmailKey(email);
    const url = `${RTDB_BASE}/otps/${key}.json`;
    await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: otp, expires: expiresAt, verified: false, createdAt: Date.now() })
    });
  } catch (e) {
    console.warn('[SERVER RTDB] Error saving cloud OTP:', e.message);
  }
}

async function getCloudOtpServer(email) {
  try {
    const key = encodeEmailKey(email);
    const url = `${RTDB_BASE}/otps/${key}.json?_t=${Date.now()}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

async function deleteCloudOtpServer(email) {
  try {
    const key = encodeEmailKey(email);
    const url = `${RTDB_BASE}/otps/${key}.json`;
    await fetch(url, { method: 'DELETE' });
  } catch (e) {}
}

async function saveCloudUserServer(userData) {
  try {
    if (!userData || !userData.email) return;
    const cleanEmail = userData.email.toLowerCase().trim();
    const key = encodeEmailKey(cleanEmail);
    const url = `${RTDB_BASE}/users/${key}.json`;
    let existing = null;
    try {
      const getRes = await fetch(`${url}?_t=${Date.now()}`);
      if (getRes.ok) existing = await getRes.json();
    } catch {}

    const payload = {
      ...(existing || {}),
      ...userData,
      email: cleanEmail,
      updatedAt: Date.now()
    };

    await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    console.warn('[SERVER RTDB] Error saving cloud user:', e.message);
  }
}

async function getCloudStaffListServer() {
  try {
    const res = await fetch(`${RTDB_BASE}/staff.json?_t=${Date.now()}`);
    if (!res.ok) return [];
    const data = await res.json();
    if (!data) return [];
    return (Array.isArray(data) ? data : Object.values(data)).filter(Boolean);
  } catch {
    return [];
  }
}

async function getCloudUserServer(email) {
  try {
    const cleanEmail = String(email || '').toLowerCase().trim();
    const key = encodeEmailKey(cleanEmail);
    const url = `${RTDB_BASE}/users/${key}.json?_t=${Date.now()}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (data) return data;
    }
    // Check legacy underscore-encoded key (e.g. name_domain_in) as fallback
    const legacyKey = cleanEmail.replace(/[@.]/g, '_');
    if (legacyKey && legacyKey !== key) {
      const legacyRes = await fetch(`${RTDB_BASE}/users/${legacyKey}.json?_t=${Date.now()}`);
      if (legacyRes.ok) {
        const legacyData = await legacyRes.json();
        if (legacyData) return legacyData;
      }
    }
    return null;
  } catch (e) {
    return null;
  }
}

async function dispatchEmail({ to, subject, html, text, attachments = [] }) {
  try {
    const result = await dispatchMail({ to, subject, html, text, attachments });
    console.log(`[ZOHO-MAIL] Successfully delivered email to ${to}: ${result.messageId}`);
    return { success: true, messageId: result.messageId, delivered: true };
  } catch (err) {
    console.error(`[ZOHO-MAIL ERROR] Delivery failed for ${to}:`, err.message);
    return { success: false, delivered: false, error: err.message };
  }
}

// In-Memory OTP Cache for Password Reset
const otpStore = new Map();

// Stateless Cryptographic Verification Tokens (uses getAuthSecret — zero static fallback)
function createSignedResetToken(email, otp, expiresAt) {
  const secret = getAuthSecret();
  const payload = `${email}:${otp}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return Buffer.from(payload).toString('base64') + '.' + sig;
}

function verifySignedResetToken(email, otp, token) {
  const secret = getAuthSecret();
  if (!secret || !token || !token.includes('.')) return false;
  try {
    const [b64, sig] = token.split('.');
    const payload = Buffer.from(b64, 'base64').toString('utf8');
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    if (!safeEqual(sig, expectedSig)) return false;
    const [tokenEmail, tokenOtp, expiresAt] = payload.split(':');
    if (tokenEmail.toLowerCase() !== email.toLowerCase()) return false;
    if (!safeEqual(tokenOtp, otp)) return false;
    if (Date.now() > Number(expiresAt)) return false;
    return true;
  } catch {
    return false;
  }
}

function createSignedVerifiedToken(email) {
  const secret = getAuthSecret();
  const expiresAt = Date.now() + 15 * 60 * 1000;
  const payload = `verified:${email}:${expiresAt}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return Buffer.from(payload).toString('base64') + '.' + sig;
}

function verifySignedVerifiedToken(email, token) {
  const secret = getAuthSecret();
  if (!secret || !token || !token.includes('.')) return false;
  try {
    const [b64, sig] = token.split('.');
    const payload = Buffer.from(b64, 'base64').toString('utf8');
    const expectedSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    if (!safeEqual(sig, expectedSig)) return false;
    const [prefix, tokenEmail, expiresAt] = payload.split(':');
    if (prefix !== 'verified') return false;
    if (tokenEmail.toLowerCase() !== email.toLowerCase()) return false;
    if (Date.now() > Number(expiresAt)) return false;
    return true;
  } catch {
    return false;
  }
}

// Send Password Reset 4-Digit OTP Handler
async function handleSendOtp(req, res) {
  try {
    const body = await parseBody(req);
    const email = (body.email || '').toLowerCase().trim();
    if (!email) {
      return sendJson(res, 400, { success: false, message: 'Email address is required' });
    }

    const otp = Math.floor(1000 + Math.random() * 9000).toString();
    const expiresAt = Date.now() + 15 * 60 * 1000;
    otpStore.set(email, { code: otp, expires: expiresAt, verified: false });
    
    // Save to Cloud RTDB so multi-instance Vercel Lambdas share state
    await saveCloudOtpServer(email, otp, expiresAt);
    const resetToken = createSignedResetToken(email, otp, expiresAt);

    const logoPath = path.resolve(__dirname, '../src/assets/atideto/logo.png');
    const hasLogo = fs.existsSync(logoPath);

    const html = buildOtpHtmlEmail({
      otp,
      title: 'Password Reset Verification Code',
      is2Fa: false,
      hasLogo
    });

    const dispatchResult = await dispatchEmail({
      to: email,
      subject: `Atideto Security Code: ${otp}`,
      html,
      text: `Your Atideto password reset code is: ${otp}. It expires in 15 minutes.`
    });

    if (dispatchResult.delivered) {
      return sendJson(res, 200, {
        success: true,
        message: `A 4-digit verification code has been dispatched to ${email}. Please check your inbox (and spam folder).`,
        delivered: true,
        resetToken
      });
    } else {
      return sendJson(res, 200, {
        success: true,
        message: `Verification code generated for ${email}. Check your inbox (or spam folder).`,
        delivered: false,
        resetToken
      });
    }
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
}

// Verify 4-Digit OTP Handler
async function handleVerifyOtp(req, res) {
  try {
    const body = await parseBody(req);
    const email = (body.email || '').toLowerCase().trim();
    const code = (body.otp || '').trim();

    if (!email || !code) {
      return sendJson(res, 400, { success: false, message: 'Email and 4-digit code are required' });
    }

    const stored = otpStore.get(email);
    const inMemoryMatch = stored && stored.code === code && Date.now() <= stored.expires;
    const tokenMatch = body.resetToken && verifySignedResetToken(email, code, body.resetToken);

    let cloudMatch = false;
    if (!inMemoryMatch && !tokenMatch) {
      const cloudOtp = await getCloudOtpServer(email);
      if (cloudOtp && String(cloudOtp.code).trim() === code && Date.now() <= Number(cloudOtp.expires)) {
        cloudMatch = true;
      }
    }

    if (inMemoryMatch || tokenMatch || cloudMatch) {
      if (stored) stored.verified = true;
      const verifiedToken = createSignedVerifiedToken(email);
      return sendJson(res, 200, {
        success: true,
        message: 'OTP verified successfully',
        verifiedToken
      });
    }

    return sendJson(res, 400, { success: false, message: 'Invalid or expired OTP. Please check the code and try again.' });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
}

// Reset Password and Return User Session Handler
async function handleResetPassword(req, res) {
  try {
    const body = await parseBody(req);
    const email = (body.email || '').toLowerCase().trim();
    const otp = (body.otp || '').trim();
    const newPassword = (body.newPassword || '').trim();

    if (!email || !newPassword) {
      return sendJson(res, 400, { success: false, message: 'Email and new password are required' });
    }

    const stored = otpStore.get(email);
    const inMemoryValid = stored && (stored.verified || stored.code === otp) && Date.now() <= stored.expires;
    const verifiedTokenValid = body.verifiedToken && verifySignedVerifiedToken(email, body.verifiedToken);
    const resetTokenValid = body.resetToken && verifySignedResetToken(email, otp, body.resetToken);

    let cloudValid = false;
    if (!inMemoryValid && !verifiedTokenValid && !resetTokenValid) {
      const cloudOtp = await getCloudOtpServer(email);
      if (cloudOtp && (cloudOtp.verified || String(cloudOtp.code).trim() === otp) && Date.now() <= Number(cloudOtp.expires)) {
        cloudValid = true;
      }
    }

    const isCodeValid = inMemoryValid || verifiedTokenValid || resetTokenValid || cloudValid;

    if (!isCodeValid) {
      return sendJson(res, 400, { success: false, message: 'Invalid or expired reset session. Please request a new code.' });
    }
    if (!ensureAuthSecretConfigured(res, true)) return;

    const hashedPassword = hashPassword(newPassword);
    let userRecord = null;
    try {
      const p = getPool();
      const [updateRes] = await p.query(
        'UPDATE users SET password = ? WHERE LOWER(TRIM(email)) = ?',
        [hashedPassword, email]
      );

      if (updateRes.affectedRows > 0) {
        const [rows] = await p.query('SELECT id, uid, name, email, role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1', [email]);
        if (rows.length > 0) userRecord = rows[0];
      } else {
        const namePart = email.split('@')[0];
        const displayName = namePart.charAt(0).toUpperCase() + namePart.slice(1);
        const role = 'student';
        const uid = generateUniqueId('usr');
        await p.query(
          'INSERT INTO users (uid, name, email, role, password, provider) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE password = VALUES(password)',
          [uid, displayName, email, role, hashedPassword, 'sql']
        );
        const [rows] = await p.query('SELECT id, uid, name, email, role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1', [email]);
        if (rows.length > 0) {
          userRecord = rows[0];
        }
      }
    } catch (dbErr) {
      console.warn('[SERVER] User DB update notice during reset:', dbErr.message);
    }

    const namePart = email.split('@')[0];
    const displayName = (userRecord && userRecord.name) || (namePart.charAt(0).toUpperCase() + namePart.slice(1));
    const role = (userRecord && userRecord.role) || 'student';
    const uid = (userRecord && userRecord.uid) || generateUniqueId('usr');

    await saveCloudUserServer({
      uid,
      name: displayName,
      email,
      role,
      password: hashedPassword,
      provider: 'sql'
    });

    otpStore.delete(email);
    await deleteCloudOtpServer(email);

    const p = getPool();
    const staffCtx = await resolveStaffContext(p, email);
    const finalUser = {
      uid,
      name: displayName,
      email,
      role,
      memberId: staffCtx.memberId || null,
      financeRole: staffCtx.financeRole || (role === 'admin' ? 'admin' : null),
      provider: 'sql'
    };

    return sendJson(res, 200, {
      success: true,
      message: 'Password updated successfully',
      user: finalUser,
      token: signAuthToken(finalUser)
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, message: err.message });
  }
}

// Student Account Activation Handler (requires OTP verification OR unactivated initial setup)
async function handleActivateAccount(req, res) {
  try {
    const body = await parseBody(req);
    const studentId = (body.studentId || '').trim();
    const email = (body.email || '').toLowerCase().trim();
    const password = (body.password || '').trim();

    if (!email || password.length < 6) {
      return sendJson(res, 400, {
        success: false,
        message: 'Valid email and password (min 6 characters) are required.'
      });
    }
    if (!ensureAuthSecretConfigured(res, true)) return;

    const p = getPool();
    let matchedStudent = null;
    let hasExistingPassword = false;
    let usedCloudFallback = false;

    try {
      const [students] = await p.query(
        'SELECT student_id, name, email FROM students WHERE LOWER(TRIM(email)) = ? OR student_id = ? LIMIT 1',
        [email, studentId || email]
      );
      if (Array.isArray(students) && students.length > 0) {
        matchedStudent = students[0];
      }

      const [existingUsers] = await p.query(
        'SELECT uid, password, role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
        [email]
      );
      hasExistingPassword = Array.isArray(existingUsers) && existingUsers.length > 0 && Boolean(existingUsers[0].password);
    } catch (dbErr) {
      usedCloudFallback = true;
      console.warn('[SERVER] Activate account DB fallback notice:', dbErr.message);
      try {
        const stRes = await fetch(`${RTDB_BASE}/students.json?_t=${Date.now()}`);
        if (stRes.ok) {
          const stData = await stRes.json();
          const stList = (Array.isArray(stData) ? stData : Object.values(stData || {})).filter(Boolean);
          const found = stList.find((s) =>
            String(s.email || '').toLowerCase().trim() === email ||
            String(s.studentId || s.student_id || '').trim() === (studentId || email)
          );
          if (found) {
            matchedStudent = {
              student_id: found.studentId || found.student_id || '',
              name: found.name || email.split('@')[0],
              email: found.email || email,
            };
          }
        }
      } catch { /* ignore */ }
      const cloudExisting = await getCloudUserServer(email);
      hasExistingPassword = Boolean(cloudExisting && cloudExisting.password);
    }

    if (!matchedStudent) {
      return sendJson(res, 404, {
        success: false,
        message: 'No student record found with this email or Student ID. Please register first.'
      });
    }

    const hasVerifiedReset = body.verifiedToken && verifySignedVerifiedToken(email, body.verifiedToken);

    if (hasExistingPassword && !hasVerifiedReset) {
      return sendJson(res, 403, {
        success: false,
        message: 'Account already activated. Use Sign In or Forgot Password OTP verification to reset.'
      });
    }

    const st = matchedStudent;
    const uid = st.student_id || generateUniqueId('usr');
    const hashed = hashPassword(password);

    if (!usedCloudFallback) {
      try {
        await p.query(
          `INSERT INTO users (uid, name, email, password, role, provider)
           VALUES (?, ?, ?, ?, 'student', 'sql')
           ON DUPLICATE KEY UPDATE password = VALUES(password), name = VALUES(name)`,
          [uid, st.name, email, hashed]
        );
      } catch { /* non-fatal */ }
    }

    await saveCloudUserServer({
      uid,
      name: st.name,
      email,
      role: 'student',
      password: hashed,
      provider: usedCloudFallback ? 'cloud_rtdb' : 'sql',
    });

    const userObj = {
      uid,
      name: st.name,
      email,
      role: 'student',
      provider: usedCloudFallback ? 'cloud_rtdb' : 'sql'
    };

    return sendJson(res, 200, {
      success: true,
      message: 'Student account activated successfully! You can now access your Student Dashboard.',
      user: userObj,
      token: signAuthToken(userObj)
    });
  } catch (err) {
    console.error('[SERVER] Activate account error:', err);
    return sendJson(res, 500, { success: false, message: err.message });
  }
}

// Send Email 2FA Passcode Handler (REQUIRES valid pre2faToken from primary auth)
async function handleSend2faEmail(req, res) {
  try {
    const body = await parseBody(req);
    const preAuth = verifyPre2faToken(body.pre2faToken);
    if (!preAuth) {
      return sendJson(res, 401, {
        success: false,
        error: 'Valid pre-authentication session is required before sending a 2FA code.'
      });
    }
    const email = preAuth.email.toLowerCase().trim();
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 5 * 60 * 1000;
    emailPasscodes.set(email, { code, expires: expiresAt });
    await saveCloudOtpServer(`2fa_${email}`, code, expiresAt);

    const html = buildOtpHtmlEmail({
      otp: code,
      title: 'Two-Factor Authentication Passcode',
      is2Fa: true
    });

    await dispatchEmail({
      to: email,
      subject: `Atideto 2FA Security Passcode: ${code}`,
      html,
      text: `Your Atideto Two-Factor Authentication passcode is: ${code}. It expires in 5 minutes.`
    });

    return sendJson(res, 200, {
      success: true,
      message: `A single-use 6-digit passcode was dispatched to ${email}`
    });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// Certificate & Student Verification Handler (Public — strictly PII-minimized)
async function handleVerify(req, res, customPath) {
  try {
    const rawPath = customPath || (req.url || '/').split('?')[0];
    const query = decodeURIComponent(rawPath.replace('/api/verify/', '')).trim();
    if (!query) {
      return sendJson(res, 400, { success: false, message: 'Verification id required' });
    }

    try {
      const p = getPool();
      const [rows] = await p.query(
        `SELECT student_id, register_number, name, college, degree, department, grad_year,
                course, domain, project, start_date, end_date, internship_duration,
                attendance, total_working_days, present_days, holiday_calendar,
                status, internship_status, mentor, cert_id, offer_no,
                attendance_cert_id, issue_date, created_at, cert_hold, tools, area
         FROM students
         WHERE student_id = ? OR cert_id = ? OR offer_no = ? OR attendance_cert_id = ? OR register_number = ?
         ORDER BY id ASC LIMIT 1`,
        [query, query, query, query, query]
      );

      if (Array.isArray(rows) && rows.length > 0) {
        const r = rows[0];
        let parsedTools = ['React', 'Node.js', 'Express', 'MongoDB'];
        let parsedArea = ['Full Stack', 'Web Development'];
        try {
          if (r.tools) parsedTools = typeof r.tools === 'string' ? JSON.parse(r.tools) : r.tools;
        } catch {}
        try {
          if (r.area) parsedArea = typeof r.area === 'string' ? JSON.parse(r.area) : r.area;
        } catch {}

        const workCalc = resolveStudentWorkingDays({
          startDate: r.start_date,
          endDate: r.end_date,
          duration: r.internship_duration,
          collegeName: r.college,
          attendancePct: r.attendance,
          totalWorkingDays: r.total_working_days,
          presentDays: r.present_days,
          holidayCalendar: r.holiday_calendar,
        });
        const resolvedEndDate = r.end_date || workCalc.endDate || r.issue_date || null;
        const resolvedTotalWorkingDays = workCalc.totalWorkingDays || r.total_working_days || null;
        const resolvedPresentDays = workCalc.totalWorkingDays > 0 ? workCalc.presentDays : (r.present_days ?? null);
        const resolvedAttendancePct = workCalc.attendancePct;

        return sendJson(res, 200, {
          success: true,
          verified: true,
          source: 'mysql',
          student: {
            id: r.student_id,
            studentId: r.student_id,
            registerNumber: r.register_number || null,
            name: r.name,
            college: r.college,
            degree: r.degree,
            department: r.department || null,
            gradYear: r.grad_year,
            course: r.course || r.domain,
            domain: r.domain || r.course,
            project: r.project || null,
            startDate: r.start_date || '2026-10-25',
            endDate: resolvedEndDate || '2027-01-25',
            duration: r.internship_duration || '3 Months',
            attendance: resolvedAttendancePct,
            totalWorkingDays: resolvedTotalWorkingDays,
            presentDays: resolvedPresentDays,
            holidayCalendar: workCalc.calendarType,
            customWorkingDays: workCalc.isCustom,
            holidayCalendarLabel: workCalc.calendarLabel,
            status: r.status,
            internshipStatus: r.internship_status || 'Active Industrial Track',
            mentor: r.mentor || 'Karthik Ramanathan (AI & Web Lead)',
            certId: r.cert_id,
            offerNo: r.offer_no,
            attendanceCertId: r.attendance_cert_id,
            joiningDate: r.start_date,
            completionDate: resolvedEndDate || r.issue_date,
            issueDate: r.issue_date || '2026-10-25',
            registeredAt: r.created_at,
            certHold: !!r.cert_hold,
            tools: parsedTools,
            area: parsedArea
          },
          certificate: {
            certId: r.cert_id,
            studentName: r.name,
            college: r.college,
            degree: r.degree,
            department: r.department || null,
            domain: r.domain || r.course,
            startDate: r.start_date || '2026-10-25',
            endDate: resolvedEndDate || '2027-01-25',
            issueDate: r.issue_date || '2026-10-25',
            duration: r.internship_duration || '3 Months',
            attendance: resolvedAttendancePct,
            totalWorkingDays: resolvedTotalWorkingDays,
            presentDays: resolvedPresentDays,
            holidayCalendar: workCalc.calendarType,
            customWorkingDays: workCalc.isCustom,
            holidayCalendarLabel: workCalc.calendarLabel,
            grade: 'A+',
            certHold: !!r.cert_hold,
            verifyUrl: `https://atideto.in/verify?id=${encodeURIComponent(r.cert_id || r.student_id)}`
          }
        });
      }

      // Check certificate record fallback
      const [certs] = await p.query(
        `SELECT * FROM certificates WHERE cert_id = ? LIMIT 1`,
        [query]
      );
      if (Array.isArray(certs) && certs.length > 0) {
        const c = certs[0];
        const certCalc = resolveStudentWorkingDays({
          startDate: c.start_date || c.issue_date,
          endDate: c.end_date || null,
          duration: c.duration,
          collegeName: c.college,
          attendancePct: 100,
          totalWorkingDays: c.total_working_days,
          presentDays: c.present_days,
          holidayCalendar: c.holiday_calendar,
        });
        return sendJson(res, 200, {
          success: true,
          verified: true,
          source: 'mysql-cert',
          student: {
            id: c.cert_id,
            studentId: c.cert_id,
            name: c.student_name,
            college: c.college,
            degree: c.degree,
            domain: c.domain,
            startDate: c.start_date || certCalc.startDate || c.issue_date,
            endDate: c.end_date || certCalc.endDate || c.issue_date,
            duration: c.duration,
            attendance: certCalc.attendancePct,
            totalWorkingDays: certCalc.totalWorkingDays || c.total_working_days || null,
            presentDays: certCalc.totalWorkingDays > 0 ? certCalc.presentDays : (c.present_days ?? null),
            holidayCalendar: certCalc.calendarType,
            customWorkingDays: certCalc.isCustom,
            certId: c.cert_id
          },
          certificate: {
            certId: c.cert_id,
            studentName: c.student_name,
            college: c.college,
            degree: c.degree,
            domain: c.domain,
            startDate: c.start_date || certCalc.startDate || c.issue_date,
            endDate: c.end_date || certCalc.endDate || c.issue_date,
            issueDate: c.issue_date,
            duration: c.duration,
            totalWorkingDays: certCalc.totalWorkingDays || c.total_working_days || null,
            presentDays: certCalc.totalWorkingDays > 0 ? certCalc.presentDays : (c.present_days ?? null),
            holidayCalendar: certCalc.calendarType,
            customWorkingDays: certCalc.isCustom,
            grade: c.grade,
            verifyUrl: c.verify_url
          }
        });
      }
    } catch (dbErr) {
      console.warn('[SERVER] DB query during verify fallback:', dbErr.message);
    }

    return sendJson(res, 404, { success: false, verified: false, message: `No record found for "${query}"` });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// REGISTRATIONS CRUD
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function handleRegistrationsGet(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const [rows] = await p.query('SELECT * FROM registrations ORDER BY id DESC');
    return sendJson(res, 200, { success: true, registrations: rows });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleRegistrationsPost(req, res) {
  try {
    const d = await parseBody(req);
    const regId = d.regId || generateUniqueId('REG');
    const studentId = d.studentId || generateUniqueId('STD');
    const qrId = d.qrId ? String(d.qrId).trim() : null;
    const cleanEmail = (d.email || '').toLowerCase().trim();
    const cleanName = (d.studentName || d.name || d.fullName || '').trim();
    if (!cleanName || !cleanEmail) {
      return sendJson(res, 400, { success: false, error: 'Name and email are required.' });
    }

    const p = getPool();
    const hasAuthHeader = Boolean(req.headers && (req.headers.authorization || req.headers.Authorization));
    const callerAuth = hasAuthHeader
      ? await authenticateWithDb(req, p, { requireAdmin: true })
      : { ok: false };
    const isAdminCaller = Boolean(callerAuth && callerAuth.ok);

    // Security check: inspect existing user account before mutating any records
    const [existingUsers] = await p.query(
      'SELECT id, uid, name, email, role, password, provider FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1',
      [cleanEmail]
    );
    const existingUser = Array.isArray(existingUsers) && existingUsers.length > 0 ? existingUsers[0] : null;
    if (existingUser) {
      const existingRole = String(existingUser.role || '').toLowerCase();
      if (existingRole !== 'student') {
        return sendJson(res, 409, {
          success: false,
          error: 'An internal company account already exists for this email. Student registration cannot use company accounts.'
        });
      }
      if (!isAdminCaller && (existingUser.password || String(existingUser.provider || '').toLowerCase() === 'google')) {
        return sendJson(res, 409, {
          success: false,
          error: 'An activated student account already exists for this email. Please sign in to the Student Portal.'
        });
      }
    }

    let authoritativeCampaign = null;
    if (qrId) {
      const [campRows] = await p.query(`SELECT * FROM qr_campaigns WHERE id = ? LIMIT 1`, [qrId]);
      if (Array.isArray(campRows) && campRows.length > 0) {
        authoritativeCampaign = campRows[0];
        if (!authoritativeCampaign.active) {
          return sendJson(res, 410, {
            success: false,
            error: 'This QR registration link is paused or closed.'
          });
        }
      }
      const [dupSub] = await p.query(
        `SELECT id FROM qr_submissions WHERE qr_id = ? AND LOWER(TRIM(email)) = ? LIMIT 1`,
        [qrId, cleanEmail]
      );
      if (Array.isArray(dupSub) && dupSub.length > 0) {
        return sendJson(res, 409, {
          success: false,
          error: 'An application with this email has already been submitted for this QR campaign.'
        });
      }
    }

    // Preserve exact submitted values so ERP, offer letters, and certificates stay consistent
    const normDomain = String(d.domain || d.courseInterest || d.course_interest || d.course || '').trim();
    const normCol = authoritativeCampaign
      ? String(d.college || authoritativeCampaign.college_name || '').trim()
      : String(d.college || '').trim();
    const academicBatch = String(d.academicBatch || d.batch || '').trim();
    const batchYearMatch = academicBatch.match(/\b(20\d{2})\b/);
    const derivedGradYear = batchYearMatch ? batchYearMatch[1] : '';
    const gradYearVal = String(d.gradYear || '').trim() || derivedGradYear || '2027';

    // Security & Financial Rule: when qr_campaigns row exists, use ONLY authoritative campaign amount_paise.
    // Never accept client-supplied feePaid or negative amounts.
    let assignedFeePaise = null;
    if (authoritativeCampaign) {
      assignedFeePaise =
        authoritativeCampaign.amount_paise !== null && authoritativeCampaign.amount_paise !== undefined
          ? Number(authoritativeCampaign.amount_paise)
          : null;
    } else if (d.amount !== undefined && d.amount !== null && String(d.amount).trim() !== '') {
      assignedFeePaise = parseOptionalRupeesToPaise(d.amount);
    }

    const feePaidVal = '₹0';
    const feeTotalVal =
      assignedFeePaise !== null ? formatPaiseToInr(assignedFeePaise) : 'To Be Decided by Admin';
    const paymentStatusVal = derivePaymentStatus({
      assignedFeePaise,
      paidAmountPaise: 0,
      feeWaived: false
    });

    const startDateVal = d.startDate || (authoritativeCampaign && authoritativeCampaign.start_date) || '2026-10-25';
    const endDateVal = d.endDate || (authoritativeCampaign && authoritativeCampaign.end_date) || '2027-01-25';
    const issueDateVal = d.issueDate || endDateVal || startDateVal || '2026-10-25';
    const durationVal = d.duration || d.internshipDuration || (authoritativeCampaign && authoritativeCampaign.duration) || '3 Months';
    const attendanceVal = d.attendance !== undefined ? Number(d.attendance) : (d.attendancePct !== undefined ? Number(d.attendancePct) : 100);

    // Check duplicate email against existing students before writing registrations/students
    const [existingStu] = await p.query(
      `SELECT student_id FROM students WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
      [cleanEmail]
    );
    const hasExistingStudent = Array.isArray(existingStu) && existingStu.length > 0;
    if (hasExistingStudent && !isAdminCaller && !authoritativeCampaign) {
      return sendJson(res, 409, {
        success: false,
        error: 'A registration with this email already exists. Contact administration if you need to update your details.'
      });
    }

    // 1. Insert into registrations
    await p.query(
      `INSERT INTO registrations (
        reg_id, student_name, email, phone, college, degree,
        grad_year, course_interest, domain, mode, step_status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        regId,
        cleanName,
        cleanEmail,
        d.phone || '',
        normCol,
        d.degree || 'B.Tech Information Technology',
        gradYearVal,
        normDomain,
        normDomain,
        d.mode || 'Industrial Hybrid',
        d.stepStatus || d.step_status || 'Submitted (Step 4/4)',
        d.notes || (qrId ? `Registered via QR campaign ${qrId}` : 'Enrolled from public website')
      ]
    );

    // 2. Automatically create student record preserving existing paid/assigned fees on duplicate
    const certId = d.certId || generateUniqueId('ATD-INT-2026');
    const offerNo = d.offerNo || generateUniqueId('ATD-OFL-2026');
    const attendanceCertId = d.attendanceCertId || generateUniqueId('ATD-ATT-2026');
    const enrolledDateVal = formatIstDate();

    const resolvedStudentId = hasExistingStudent ? existingStu[0].student_id : studentId;
    const resolvedBatchVal =
      academicBatch ||
      (authoritativeCampaign && authoritativeCampaign.label) ||
      normCol ||
      'Unassigned Batch';

    const regWorkCalc = calculateWorkingDays({
      startDate: startDateVal,
      endDate: endDateVal,
      duration: durationVal,
      collegeName: normCol,
      attendancePct: Number.isFinite(attendanceVal) ? attendanceVal : 100,
    });

    if (!hasExistingStudent) {
      await p.query(
        `INSERT INTO students (
          student_id, register_number, name, email, phone, college, degree, department,
          grad_year, academic_batch, gender, course, domain, mode, start_date, end_date, batch,
          qr_campaign_id, status, internship_status, internship_duration, mentor, attendance,
          total_working_days, present_days, holiday_calendar, score,
          enrolled_date, fee_paid, fee_total, assigned_fee_paise, paid_amount_paise,
          legacy_opening_paid_paise, fee_waived, fee_version, fee_backfilled, payment_status,
          cert_id, offer_no, attendance_cert_id, issue_date, cert_generated, sent_to_administration, tools, area
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          resolvedStudentId,
          d.registerNo || d.registerNumber || null,
          cleanName,
          cleanEmail,
          d.phone || '',
          normCol,
          d.degree || 'B.Tech Information Technology',
          d.department || null,
          gradYearVal,
          academicBatch || null,
          d.gender || null,
          normDomain,
          normDomain,
          d.mode || 'Industrial Hybrid',
          startDateVal,
          endDateVal,
          resolvedBatchVal,
          qrId,
          'Registered',
          'Registered Industrial Track',
          durationVal,
          'Karthik Ramanathan (AI & Web Lead)',
          Number.isFinite(attendanceVal) ? attendanceVal : 100,
          regWorkCalc.hasValidRange ? regWorkCalc.totalWorkingDays : null,
          regWorkCalc.hasValidRange ? regWorkCalc.presentDays : null,
          regWorkCalc.calendarType,
          95,
          enrolledDateVal,
          feePaidVal,
          feeTotalVal,
          assignedFeePaise,
          paymentStatusVal,
          certId,
          offerNo,
          attendanceCertId,
          issueDateVal,
          0,
          1,
          JSON.stringify(['React', 'Node.js', 'Express', 'MongoDB']),
          JSON.stringify(['Full Stack', 'Web Development'])
        ]
      );
    } else if (isAdminCaller) {
      // Only authenticated admin/staff requests may update an existing student profile via registrations
      await p.query(
        `UPDATE students
         SET name = ?, phone = COALESCE(NULLIF(?, ''), phone), college = ?,
             degree = COALESCE(NULLIF(?, ''), degree), department = COALESCE(NULLIF(?, ''), department),
             register_number = COALESCE(NULLIF(?, ''), register_number),
             academic_batch = COALESCE(NULLIF(?, ''), academic_batch),
             batch = COALESCE(NULLIF(?, ''), batch),
             course = ?, domain = ?, start_date = ?, end_date = ?,
             internship_duration = ?, issue_date = ?,
             total_working_days = ?, present_days = ?, holiday_calendar = ?,
             qr_campaign_id = COALESCE(qr_campaign_id, ?),
             assigned_fee_paise = CASE WHEN assigned_fee_paise IS NULL AND fee_waived = 0 THEN ? ELSE assigned_fee_paise END,
             fee_total = CASE WHEN assigned_fee_paise IS NULL AND fee_waived = 0 AND ? IS NOT NULL THEN ? ELSE fee_total END
         WHERE student_id = ?`,
        [
          cleanName,
          d.phone || '',
          normCol,
          d.degree || '',
          d.department || '',
          d.registerNo || d.registerNumber || '',
          academicBatch || '',
          academicBatch || (authoritativeCampaign && authoritativeCampaign.label) || '',
          normDomain,
          normDomain,
          startDateVal,
          endDateVal,
          durationVal,
          issueDateVal,
          regWorkCalc.hasValidRange ? regWorkCalc.totalWorkingDays : null,
          regWorkCalc.hasValidRange ? regWorkCalc.presentDays : null,
          regWorkCalc.calendarType,
          qrId,
          assignedFeePaise,
          assignedFeePaise,
          assignedFeePaise !== null ? formatPaiseToInr(assignedFeePaise) : null,
          resolvedStudentId
        ]
      );
    }

    // 3. Record linked QR submission if campaign exists in MySQL
    if (qrId && authoritativeCampaign) {
      const subId = d.submissionId || generateUniqueId('QRSUB');
      await p.query(
        `INSERT INTO qr_submissions (
          id, qr_id, full_name, gender, email, country_code, phone, college_name,
          degree, department, register_no, academic_batch, domain, mode, start_date, end_date,
          duration, attendance_pct, amount_paise, student_id, imported, offer_no, submitted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          subId,
          qrId,
          cleanName,
          d.gender || null,
          cleanEmail,
          d.countryCode || '+91',
          d.phone || '',
          normCol,
          d.degree || null,
          d.department || null,
          d.registerNo || d.registerNumber || null,
          academicBatch || null,
          normDomain,
          d.mode || 'Industrial Hybrid',
          startDateVal,
          endDateVal,
          durationVal,
          Number.isFinite(attendanceVal) ? attendanceVal : 100,
          assignedFeePaise,
          resolvedStudentId,
          offerNo,
          new Date().toISOString()
        ]
      );
      await p.query(
        `UPDATE qr_campaigns SET submission_count = submission_count + 1 WHERE id = ?`,
        [qrId]
      );
    }

    // 4. Create unactivated student user row WITHOUT issuing session tokens from public registration
    let userRecord = null;
    if (existingUser) {
      userRecord = {
        id: existingUser.id,
        uid: existingUser.uid,
        name: existingUser.name,
        email: existingUser.email,
        role: 'student'
      };
    } else {
      const uid = resolvedStudentId;
      await p.query(
        'INSERT INTO users (uid, name, email, password, role, provider) VALUES (?, ?, ?, NULL, ?, ?)',
        [uid, cleanName, cleanEmail, 'student', 'sql']
      );
      userRecord = { uid, name: cleanName, email: cleanEmail, role: 'student', provider: 'sql' };
    }

    // Best-effort fee mirror to Firebase RTDB when a campaign fee is assigned or updated
    if (resolvedStudentId && (assignedFeePaise !== null || isAdminCaller)) {
      const [feeRows] = await p.query(
        `SELECT student_id, email, fee_total, fee_paid, assigned_fee_paise,
                paid_amount_paise, legacy_opening_paid_paise, fee_waived, fee_version, payment_status
         FROM students WHERE student_id = ? LIMIT 1`,
        [resolvedStudentId]
      );
      if (Array.isArray(feeRows) && feeRows.length > 0) {
        await syncStudentsFeesToRtdb(feeRows);
      }
    }

    return sendJson(res, 200, {
      success: true,
      regId,
      studentId: resolvedStudentId,
      assignedFeePaise,
      paymentStatus: paymentStatusVal,
      message: 'Registration and student record created successfully',
      user: userRecord
    });
  } catch (err) {
    console.error('[SERVER] Registration insert error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleRegistrationsPut(req, res, regId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const setClauses = [];
    const params = [];

    if (d.studentName !== undefined || d.student_name !== undefined) {
      setClauses.push('student_name = ?');
      params.push(d.studentName || d.student_name);
    }
    if (d.stepStatus !== undefined || d.step_status !== undefined) {
      setClauses.push('step_status = ?');
      params.push(d.stepStatus || d.step_status);
    }
    if (d.notes !== undefined) { setClauses.push('notes = ?'); params.push(d.notes); }
    if (d.mode !== undefined) { setClauses.push('mode = ?'); params.push(d.mode); }

    if (setClauses.length === 0) {
      return sendJson(res, 200, { success: true, message: 'No fields to update' });
    }

    params.push(regId, regId);
    await p.query(`UPDATE registrations SET ${setClauses.join(', ')} WHERE reg_id = ? OR CAST(id AS CHAR) = ?`, params);

    const statusVal = d.stepStatus || d.step_status;
    if (statusVal && statusVal.toLowerCase().includes('approv')) {
      await p.query('UPDATE students SET status = ? WHERE student_id = ? OR CAST(id AS CHAR) = ?', ['Active', regId, regId]);
    }

    return sendJson(res, 200, { success: true, regId, message: 'Registration updated successfully' });
  } catch (err) {
    console.error('[SERVER] Registration update error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleRegistrationsDelete(req, res, regId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    await p.query('DELETE FROM registrations WHERE reg_id = ? OR CAST(id AS CHAR) = ?', [regId, regId]);
    return sendJson(res, 200, { success: true, regId, message: 'Registration deleted successfully' });
  } catch (err) {
    console.error('[SERVER] Registration delete error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// STUDENTS CRUD (Authenticated & Role-Scoped; Ledger Protected)
// ─────────────────────────────────────────────────────────────────────────────
async function handleStudentsGet(req, res) {
  const auth = authenticateUser(req);
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const p = getPool();
    const staffCtx = await resolveStaffContext(p, auth.user.email);
    if (staffCtx.found && !staffCtx.active) {
      return sendJson(res, 403, { success: false, error: 'Account is inactive or disabled.' });
    }
    const isPrivileged = isAdminIdentity(auth.user.email, auth.user.role) || staffCtx.found;
    if (isPrivileged) {
      const [rows] = await p.query('SELECT * FROM students ORDER BY id ASC');
      return sendJson(res, 200, { success: true, students: rows });
    }
    // Students can only view their own record
    const [rows] = await p.query(
      'SELECT * FROM students WHERE LOWER(TRIM(email)) = ? OR student_id = ? ORDER BY id ASC',
      [auth.user.email, auth.user.uid]
    );
    return sendJson(res, 200, { success: true, students: rows });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleStudentsPost(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const studentId = d.studentId || d.id || generateUniqueId('STD');
    const normDomain = String(d.domain || d.course || '').trim();
    const normCol = String(d.college || '').trim();
    const certId = d.certId || generateUniqueId('ATD-INT-2026');
    const offerNo = d.offerNo || generateUniqueId('ATD-OFL-2026');
    const attendanceCertId = d.attendanceCertId || generateUniqueId('ATD-ATT-2026');

    const initialAssignedPaise =
      d.assignedFeePaise !== undefined && d.assignedFeePaise !== null
        ? Number(d.assignedFeePaise)
        : parseOptionalRupeesToPaise(d.feeTotal);
    const feeTotalLabel =
      initialAssignedPaise === null ? 'To Be Decided by Admin' : formatPaiseToInr(initialAssignedPaise);
    const initialPaymentStatus = derivePaymentStatus({
      assignedFeePaise: initialAssignedPaise,
      paidAmountPaise: 0,
      feeWaived: Boolean(d.feeWaived),
    });

    const startDateInput = d.startDate || '2026-10-25';
    const durationInput = d.duration || d.internshipDuration || '3 Months';
    const attendanceInput = d.attendance !== undefined ? Number(d.attendance) : 100;
    const workCalc = resolveStudentWorkingDays({
      startDate: startDateInput,
      endDate: d.endDate || null,
      duration: durationInput,
      collegeName: normCol,
      attendancePct: attendanceInput,
      totalWorkingDays: d.totalWorkingDays,
      presentDays: d.presentDays,
      holidayCalendar: d.holidayCalendar,
      customWorkingDays: d.customWorkingDays,
    });
    const endDateInput = d.endDate || (workCalc.hasValidRange ? workCalc.endDate : null);

    // Note: ON DUPLICATE KEY UPDATE intentionally leaves assigned_fee_paise, paid_amount_paise,
    // fee_paid, fee_total, payment_status, fee_waived untouched so sync/profile updates
    // NEVER clobber recorded transactions!
    await p.query(
      `INSERT INTO students (
        student_id, register_number, name, email, phone, college, degree, department,
        grad_year, academic_batch, gender, course, domain, mode, start_date, end_date,
        batch, qr_campaign_id, status, internship_status, internship_duration, mentor,
        attendance, total_working_days, present_days, holiday_calendar, score, enrolled_date, fee_paid, fee_total, assigned_fee_paise,
        paid_amount_paise, legacy_opening_paid_paise, fee_waived, fee_version, fee_backfilled,
        payment_status, cert_id, offer_no, attendance_cert_id, issue_date, cert_generated,
        sent_to_administration, tools, area, cert_hold
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '₹0', ?, ?, 0, 0, ?, 1, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        register_number=COALESCE(VALUES(register_number), register_number),
        name=VALUES(name), email=VALUES(email), phone=VALUES(phone),
        college=VALUES(college), degree=VALUES(degree), department=COALESCE(VALUES(department), department),
        grad_year=VALUES(grad_year), academic_batch=COALESCE(VALUES(academic_batch), academic_batch),
        gender=COALESCE(VALUES(gender), gender), course=VALUES(course), domain=VALUES(domain),
        mode=COALESCE(VALUES(mode), mode), start_date=VALUES(start_date), end_date=VALUES(end_date),
        status=VALUES(status), internship_status=VALUES(internship_status),
        internship_duration=VALUES(internship_duration), mentor=VALUES(mentor),
        attendance=VALUES(attendance),
        total_working_days=VALUES(total_working_days),
        present_days=VALUES(present_days),
        holiday_calendar=VALUES(holiday_calendar),
        score=VALUES(score),
        cert_id=VALUES(cert_id), offer_no=VALUES(offer_no),
        attendance_cert_id=VALUES(attendance_cert_id), issue_date=VALUES(issue_date),
        cert_generated=VALUES(cert_generated), sent_to_administration=VALUES(sent_to_administration),
        tools=VALUES(tools), area=VALUES(area), cert_hold=VALUES(cert_hold)`,
      [
        studentId,
        d.registerNumber || d.registerNo || null,
        d.name || '',
        (d.email || '').toLowerCase().trim(),
        d.phone || '',
        normCol,
        d.degree || 'B.Tech Information Technology',
        d.department || null,
        d.gradYear || '2027',
        d.academicBatch || null,
        d.gender || null,
        normDomain,
        normDomain,
        d.mode || 'Industrial Hybrid',
        startDateInput,
        endDateInput,
        d.batch || '2026-MEC',
        d.qrCampaignId || null,
        d.status || 'Active',
        d.internshipStatus || 'Active Industrial Track',
        durationInput,
        d.mentor || 'Karthik Ramanathan (AI & Web Lead)',
        attendanceInput,
        workCalc.totalWorkingDays > 0 ? workCalc.totalWorkingDays : null,
        workCalc.totalWorkingDays > 0 ? workCalc.presentDays : null,
        workCalc.calendarType,
        d.score !== undefined ? Number(d.score) : 95,
        d.enrolledDate || formatIstDate(),
        feeTotalLabel,
        initialAssignedPaise,
        d.feeWaived ? 1 : 0,
        initialPaymentStatus,
        certId,
        offerNo,
        attendanceCertId,
        d.issueDate || endDateInput || startDateInput || '2026-10-25',
        d.certGenerated ? 1 : 0,
        d.sentToAdministration !== undefined ? (d.sentToAdministration ? 1 : 0) : 1,
        JSON.stringify(d.tools || ['React', 'Node.js', 'Express', 'MongoDB']),
        JSON.stringify(d.area || ['Full Stack', 'Web Development']),
        d.certHold ? 1 : 0
      ]
    );

    const cleanEmail = (d.email || '').toLowerCase().trim();
    if (cleanEmail) {
      const [u] = await p.query('SELECT id FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1', [cleanEmail]);
      if (!Array.isArray(u) || u.length === 0) {
        await p.query(
          'INSERT INTO users (uid, name, email, password, role, provider) VALUES (?, ?, ?, NULL, ?, ?)',
          [studentId, d.name || 'Student', cleanEmail, 'student', 'sql']
        );
      }
    }

    return sendJson(res, 200, { success: true, studentId, message: 'Student saved to database' });
  } catch (err) {
    console.error('[SERVER] Student insert error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

function buildStudentUpdateClauses(d) {
  const setClauses = [];
  const params = [];

  if (d.name !== undefined) { setClauses.push('name = ?'); params.push(d.name); }
  if (d.registerNumber !== undefined || d.registerNo !== undefined) {
    setClauses.push('register_number = ?');
    params.push(d.registerNumber !== undefined ? d.registerNumber : d.registerNo);
  }
  if (d.email !== undefined) { setClauses.push('email = ?'); params.push(String(d.email).toLowerCase().trim()); }
  if (d.phone !== undefined) { setClauses.push('phone = ?'); params.push(d.phone); }
  if (d.college !== undefined) { setClauses.push('college = ?'); params.push(String(d.college).trim()); }
  if (d.degree !== undefined) { setClauses.push('degree = ?'); params.push(d.degree); }
  if (d.department !== undefined) { setClauses.push('department = ?'); params.push(d.department); }
  if (d.gradYear !== undefined) { setClauses.push('grad_year = ?'); params.push(d.gradYear); }
  if (d.academicBatch !== undefined) { setClauses.push('academic_batch = ?'); params.push(d.academicBatch); }
  if (d.gender !== undefined) { setClauses.push('gender = ?'); params.push(d.gender); }
  if (d.mode !== undefined) { setClauses.push('mode = ?'); params.push(d.mode); }
  if (d.batch !== undefined) { setClauses.push('batch = ?'); params.push(d.batch); }
  if (d.course !== undefined || d.domain !== undefined) {
    const dom = String(d.domain || d.course || '').trim();
    setClauses.push('course = ?', 'domain = ?');
    params.push(dom, dom);
  }
  if (d.project !== undefined || d.projectTitle !== undefined) {
    const proj = String(d.project !== undefined ? d.project : d.projectTitle || '').trim();
    setClauses.push('project = ?');
    params.push(proj || null);
  }
  if (d.projectCompletionStatus !== undefined) {
    setClauses.push('project_completion_status = ?');
    params.push(d.projectCompletionStatus);
  }
  if (d.projectCompletionDate !== undefined) {
    setClauses.push('project_completion_date = ?');
    params.push(d.projectCompletionDate);
  }
  if (d.startDate !== undefined) { setClauses.push('start_date = ?'); params.push(d.startDate); }
  if (d.endDate !== undefined) { setClauses.push('end_date = ?'); params.push(d.endDate); }
  if (d.certHold !== undefined) { setClauses.push('cert_hold = ?'); params.push(d.certHold ? 1 : 0); }
  if (d.status !== undefined) { setClauses.push('status = ?'); params.push(d.status); }
  if (d.internshipStatus !== undefined) { setClauses.push('internship_status = ?'); params.push(d.internshipStatus); }
  if (d.duration !== undefined || d.internshipDuration !== undefined) {
    setClauses.push('internship_duration = ?');
    params.push(d.duration || d.internshipDuration);
  }
  if (d.mentor !== undefined) { setClauses.push('mentor = ?'); params.push(d.mentor); }
  if (d.attendance !== undefined) { setClauses.push('attendance = ?'); params.push(Number(d.attendance) || 0); }
  const isCustomExplicit =
    d.customWorkingDays === true || String(d.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM';
  const clearsCustomExplicit = d.customWorkingDays === false;

  if (!clearsCustomExplicit) {
    if (d.totalWorkingDays !== undefined && Number(d.totalWorkingDays) > 0) {
      setClauses.push('total_working_days = ?');
      params.push(Math.max(1, Math.round(Number(d.totalWorkingDays))));
    }
    if (d.presentDays !== undefined && Number(d.presentDays) >= 0) {
      const safeTotal =
        d.totalWorkingDays !== undefined && Number(d.totalWorkingDays) > 0
          ? Math.max(1, Math.round(Number(d.totalWorkingDays)))
          : null;
      const clampedPresent =
        safeTotal !== null
          ? Math.min(safeTotal, Math.max(0, Math.round(Number(d.presentDays))))
          : Math.max(0, Math.round(Number(d.presentDays)));
      setClauses.push('present_days = ?');
      params.push(clampedPresent);
    }
  }
  if (isCustomExplicit) {
    setClauses.push('holiday_calendar = ?');
    params.push('CUSTOM');
  } else if (d.holidayCalendar !== undefined && d.holidayCalendar) {
    setClauses.push('holiday_calendar = ?');
    params.push(String(d.holidayCalendar).slice(0, 50));
  }
  if (d.score !== undefined) { setClauses.push('score = ?'); params.push(Number(d.score) || 0); }
  // Intentionally ignore direct non-transactional overwrites of fee_paid / fee_total / payment_status:
  // financial state must be modified exclusively through /api/finance/* transactional endpoints.
  if (d.certId !== undefined) { setClauses.push('cert_id = ?'); params.push(d.certId); }
  if (d.offerNo !== undefined) { setClauses.push('offer_no = ?'); params.push(d.offerNo); }
  if (d.attendanceCertId !== undefined) { setClauses.push('attendance_cert_id = ?'); params.push(d.attendanceCertId); }
  if (d.issueDate !== undefined) { setClauses.push('issue_date = ?'); params.push(d.issueDate); }
  if (d.certGenerated !== undefined) { setClauses.push('cert_generated = ?'); params.push(d.certGenerated ? 1 : 0); }
  if (d.sentToAdministration !== undefined) { setClauses.push('sent_to_administration = ?'); params.push(d.sentToAdministration ? 1 : 0); }
  if (d.tools !== undefined) { setClauses.push('tools = ?'); params.push(JSON.stringify(d.tools)); }
  if (d.area !== undefined) { setClauses.push('area = ?'); params.push(JSON.stringify(d.area)); }

  return { setClauses, params };
}

async function handleStudentsPut(req, res, studentId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const { setClauses, params } = buildStudentUpdateClauses(d);

    if (setClauses.length === 0) {
      return sendJson(res, 200, { success: true, message: 'No fields to update' });
    }

    params.push(studentId, studentId);
    await p.query(
      `UPDATE students SET ${setClauses.join(', ')} WHERE student_id = ? OR CAST(id AS CHAR) = ?`,
      params
    );

    const scheduleChanged =
      d.startDate !== undefined ||
      d.endDate !== undefined ||
      d.college !== undefined ||
      d.duration !== undefined ||
      d.internshipDuration !== undefined ||
      d.attendance !== undefined ||
      d.customWorkingDays === false;
    const isSettingCustom =
      d.customWorkingDays === true || String(d.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM';
    if (d.customWorkingDays === false) {
      await recomputeStudentsWorkingDays(p, [studentId], { force: true });
    } else if (scheduleChanged && !isSettingCustom && d.totalWorkingDays === undefined && d.presentDays === undefined) {
      await recomputeStudentsWorkingDays(p, [studentId]);
    }

    return sendJson(res, 200, { success: true, studentId, message: 'Student updated successfully' });
  } catch (err) {
    console.error('[SERVER] Student update error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleStudentsBulkPut(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const ids = Array.isArray(d.studentIds)
      ? d.studentIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    if (ids.length === 0) {
      return sendJson(res, 400, { success: false, error: 'studentIds array is required' });
    }

    const { setClauses, params } = buildStudentUpdateClauses(d.updates || {});
    if (setClauses.length === 0) {
      return sendJson(res, 200, { success: true, updatedCount: 0, message: 'No SQL fields to update' });
    }

    const placeholders = ids.map(() => '?').join(', ');
    await p.query(
      `UPDATE students SET ${setClauses.join(', ')} WHERE student_id IN (${placeholders}) OR CAST(id AS CHAR) IN (${placeholders})`,
      [...params, ...ids, ...ids]
    );

    const bulkUpdates = d.updates || {};
    const bulkScheduleChanged =
      bulkUpdates.startDate !== undefined ||
      bulkUpdates.endDate !== undefined ||
      bulkUpdates.college !== undefined ||
      bulkUpdates.duration !== undefined ||
      bulkUpdates.internshipDuration !== undefined ||
      bulkUpdates.attendance !== undefined ||
      bulkUpdates.customWorkingDays === false;
    const isBulkSettingCustom =
      bulkUpdates.customWorkingDays === true ||
      String(bulkUpdates.holidayCalendar || '').toUpperCase().trim() === 'CUSTOM';
    if (bulkUpdates.customWorkingDays === false) {
      await recomputeStudentsWorkingDays(p, ids, { force: true });
    } else if (
      bulkScheduleChanged &&
      !isBulkSettingCustom &&
      bulkUpdates.totalWorkingDays === undefined &&
      bulkUpdates.presentDays === undefined
    ) {
      await recomputeStudentsWorkingDays(p, ids);
    }

    return sendJson(res, 200, {
      success: true,
      updatedCount: ids.length,
      message: `Updated ${ids.length} students`
    });
  } catch (err) {
    console.error('[SERVER] Student bulk update error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleStudentsDelete(req, res, studentId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    await p.query('DELETE FROM students WHERE student_id = ? OR CAST(id AS CHAR) = ?', [studentId, studentId]);
    await p.query('DELETE FROM registrations WHERE reg_id = ? OR CAST(id AS CHAR) = ?', [studentId, studentId]);
    return sendJson(res, 200, { success: true, studentId, message: 'Student deleted successfully' });
  } catch (err) {
    console.error('[SERVER] Student delete error:', err);
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// STAFF CRUD
// â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
async function handleStaffGet(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const [rows] = await p.query('SELECT * FROM staff ORDER BY id ASC');
    return sendJson(res, 200, { success: true, staff: rows });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleStaffPost(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const empId = d.emp_id || d.empId || generateUniqueId('EMP');
    const statusStr = String(d.status || 'Active').trim();
    const isRevokedStatus = ['inactive', 'disabled', 'suspended', 'removed'].includes(statusStr.toLowerCase());
    const isActiveVal = d.is_active !== undefined ? (d.is_active ? 1 : 0) : d.isActive !== undefined ? (d.isActive ? 1 : 0) : (isRevokedStatus ? 0 : 1);
    const financeRole = ['admin', 'member', 'viewer'].includes(d.finance_role || d.financeRole)
      ? d.finance_role || d.financeRole
      : 'admin';

    await p.query(
      `INSERT INTO staff (
        emp_id, name, email, phone, role, department, status, is_active, finance_role, assigned_students,
        account_holder, account_no, ifsc_code, branch, upi_link, scanner_image,
        instagram, facebook, linkedin, portfolio, other_socials
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        empId,
        d.name || '',
        (d.email || '').toLowerCase().trim(),
        d.phone || '',
        d.role || 'Team Member',
        d.department || 'Software Engineering',
        statusStr,
        isActiveVal,
        financeRole,
        Number(d.assigned_students || d.assignedStudents) || 10,
        d.account_holder || d.accountHolder || '',
        d.account_no || d.accountNo || '',
        d.ifsc_code || d.ifscCode || '',
        d.branch || '',
        d.upi_link || d.upiLink || '',
        d.scanner_image || d.scannerImage || '',
        d.instagram || '',
        d.facebook || '',
        d.linkedin || '',
        d.portfolio || '',
        JSON.stringify(d.other_socials || d.otherSocials || [])
      ]
    );
    return sendJson(res, 200, { success: true, empId, message: 'Staff member created successfully' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleStaffPut(req, res, empId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const setClauses = [];
    const params = [];

    if (d.name !== undefined) { setClauses.push('name = ?'); params.push(d.name); }
    if (d.email !== undefined) { setClauses.push('email = ?'); params.push(d.email.toLowerCase().trim()); }
    if (d.phone !== undefined) { setClauses.push('phone = ?'); params.push(d.phone); }
    if (d.role !== undefined) { setClauses.push('role = ?'); params.push(d.role); }
    if (d.department !== undefined) { setClauses.push('department = ?'); params.push(d.department); }
    if (d.status !== undefined) {
      setClauses.push('status = ?');
      params.push(d.status);
      if (d.is_active === undefined && d.isActive === undefined) {
        const rev = ['inactive', 'disabled', 'suspended', 'removed'].includes(String(d.status).toLowerCase().trim());
        setClauses.push('is_active = ?');
        params.push(rev ? 0 : 1);
      }
    }
    if (d.is_active !== undefined || d.isActive !== undefined) {
      const val = d.is_active !== undefined ? d.is_active : d.isActive;
      setClauses.push('is_active = ?');
      params.push(val ? 1 : 0);
    }
    if (d.finance_role !== undefined || d.financeRole !== undefined) {
      const roleVal = d.finance_role ?? d.financeRole;
      if (['admin', 'member', 'viewer'].includes(roleVal)) {
        setClauses.push('finance_role = ?');
        params.push(roleVal);
      }
    }
    if (d.assigned_students !== undefined || d.assignedStudents !== undefined) {
      setClauses.push('assigned_students = ?');
      params.push(Number(d.assigned_students ?? d.assignedStudents) || 0);
    }
    if (d.account_holder !== undefined || d.accountHolder !== undefined) {
      setClauses.push('account_holder = ?');
      params.push(d.account_holder ?? d.accountHolder);
    }
    if (d.account_no !== undefined || d.accountNo !== undefined) {
      setClauses.push('account_no = ?');
      params.push(d.account_no ?? d.accountNo);
    }
    if (d.ifsc_code !== undefined || d.ifscCode !== undefined) {
      setClauses.push('ifsc_code = ?');
      params.push(d.ifsc_code ?? d.ifscCode);
    }
    if (d.branch !== undefined) { setClauses.push('branch = ?'); params.push(d.branch); }
    if (d.upi_link !== undefined || d.upiLink !== undefined) {
      setClauses.push('upi_link = ?');
      params.push(d.upi_link ?? d.upiLink);
    }
    if (d.scanner_image !== undefined || d.scannerImage !== undefined) {
      setClauses.push('scanner_image = ?');
      params.push(d.scanner_image ?? d.scannerImage);
    }
    if (d.instagram !== undefined) { setClauses.push('instagram = ?'); params.push(d.instagram); }
    if (d.facebook !== undefined) { setClauses.push('facebook = ?'); params.push(d.facebook); }
    if (d.linkedin !== undefined) { setClauses.push('linkedin = ?'); params.push(d.linkedin); }
    if (d.portfolio !== undefined) { setClauses.push('portfolio = ?'); params.push(d.portfolio); }
    if (d.other_socials !== undefined || d.otherSocials !== undefined) {
      setClauses.push('other_socials = ?');
      params.push(JSON.stringify(d.other_socials ?? d.otherSocials));
    }

    if (setClauses.length === 0) return sendJson(res, 200, { success: true });

    params.push(empId, empId);
    await p.query(`UPDATE staff SET ${setClauses.join(', ')} WHERE emp_id = ? OR CAST(id AS CHAR) = ?`, params);
    return sendJson(res, 200, { success: true, empId, message: 'Staff member updated successfully' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleStaffDelete(req, res, empId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    await p.query('DELETE FROM staff WHERE emp_id = ? OR CAST(id AS CHAR) = ?', [empId, empId]);
    return sendJson(res, 200, { success: true, empId, message: 'Staff member deleted' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CLIENTS CRUD
// ─────────────────────────────────────────────────────────────────────────────
async function handleClientsGet(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const [rows] = await p.query('SELECT * FROM clients ORDER BY id ASC');
    return sendJson(res, 200, { success: true, clients: rows });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleClientsPost(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const clientId = d.clientId || d.client_id || generateUniqueId('CLT');
    const contractVal = d.contractValue || d.contract_value || '₹0';
    const quotePaise =
      d.quotationAmountPaise !== undefined && d.quotationAmountPaise !== null
        ? Number(d.quotationAmountPaise)
        : parseOptionalRupeesToPaise(contractVal) ?? 0;

    await p.query(
      `INSERT INTO clients (
        client_id, name, industry, contact_person, email, phone, project,
        mou_status, active_projects, contract_value, quotation_amount_paise, pipeline_status, tools, area
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        clientId,
        d.name || '',
        d.industry || 'Enterprise Software',
        d.contactPerson || d.contact_person || '',
        d.email || '',
        d.phone || '',
        d.project || null,
        d.mouStatus || d.mou_status || 'Under Discussion',
        Number(d.activeProjects || d.active_projects) || 1,
        contractVal,
        quotePaise,
        d.pipelineStatus || d.pipeline_status || 'Lead',
        JSON.stringify(d.tools || []),
        JSON.stringify(d.area || [])
      ]
    );
    return sendJson(res, 200, { success: true, clientId, message: 'Client created' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleClientsPut(req, res, clientId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const setClauses = [];
    const params = [];

    if (d.name !== undefined) { setClauses.push('name = ?'); params.push(d.name); }
    if (d.industry !== undefined) { setClauses.push('industry = ?'); params.push(d.industry); }
    if (d.contactPerson !== undefined || d.contact_person !== undefined) {
      setClauses.push('contact_person = ?');
      params.push(d.contactPerson ?? d.contact_person);
    }
    if (d.email !== undefined) { setClauses.push('email = ?'); params.push(d.email); }
    if (d.phone !== undefined) { setClauses.push('phone = ?'); params.push(d.phone); }
    if (d.project !== undefined) { setClauses.push('project = ?'); params.push(d.project); }
    if (d.mouStatus !== undefined || d.mou_status !== undefined) {
      setClauses.push('mou_status = ?');
      params.push(d.mouStatus ?? d.mou_status);
    }
    if (d.activeProjects !== undefined || d.active_projects !== undefined) {
      setClauses.push('active_projects = ?');
      params.push(Number(d.activeProjects ?? d.active_projects) || 0);
    }
    if (d.contractValue !== undefined || d.contract_value !== undefined) {
      const val = d.contractValue ?? d.contract_value;
      setClauses.push('contract_value = ?');
      params.push(val);
      const qPaise = parseOptionalRupeesToPaise(val);
      if (qPaise !== null) {
        setClauses.push('quotation_amount_paise = ?');
        params.push(qPaise);
      }
    }
    if (d.pipelineStatus !== undefined || d.pipeline_status !== undefined) {
      setClauses.push('pipeline_status = ?');
      params.push(d.pipelineStatus ?? d.pipeline_status);
    }

    if (setClauses.length === 0) return sendJson(res, 200, { success: true });

    params.push(clientId, clientId);
    await p.query(`UPDATE clients SET ${setClauses.join(', ')} WHERE client_id = ? OR CAST(id AS CHAR) = ?`, params);
    return sendJson(res, 200, { success: true, clientId, message: 'Client updated' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleClientsDelete(req, res, clientId) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    await p.query('DELETE FROM clients WHERE client_id = ? OR CAST(id AS CHAR) = ?', [clientId, clientId]);
    return sendJson(res, 200, { success: true, clientId, message: 'Client deleted' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PAYMENTS CRUD (Authenticated; Backed by Authoritative payment_transactions Ledger)
// ─────────────────────────────────────────────────────────────────────────────
async function handlePaymentsGet(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: false, requireActiveStaff: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  if (auth.user.role === 'student' && !auth.user.memberId) {
    return sendJson(res, 403, { success: false, error: 'Student accounts cannot list company payments.' });
  }
  try {
    const [rows] = await p.query(
      `SELECT pt.*, s.course AS student_course
       FROM payment_transactions pt
       LEFT JOIN students s ON s.student_id COLLATE utf8mb4_unicode_ci = pt.student_id COLLATE utf8mb4_unicode_ci
       WHERE pt.reconciliation_status != 'reversal_pair'
       ORDER BY pt.payment_date DESC, pt.id DESC`
    );
    const payments = rows.map((r) => ({
      txn_id: r.txn_id,
      txnId: r.txn_id,
      student_id: r.student_id || null,
      studentId: r.student_id || null,
      client_id: r.client_id || null,
      clientId: r.client_id || null,
      student_name: r.payer_name || '',
      payerName: r.payer_name || '',
      sourceType: r.source_type,
      entryType: r.entry_type,
      amount: formatPaiseToInr(r.amount_paise || 0),
      amountPaise: Number(r.amount_paise || 0),
      method: r.method || 'UPI',
      status:
        r.entry_type === 'refund'
          ? 'Refund'
          : r.status === 'reversed'
          ? 'Reversed'
          : r.status === 'confirmed'
          ? 'Success'
          : r.status === 'pending'
          ? 'Pending'
          : r.status,
      rawStatus: r.status,
      reversesTxnId: r.reverses_txn_id || null,
      course: r.student_course || (r.source_type === 'client_service' ? 'Client Service' : 'Internship Track'),
      date: r.payment_date,
      recordedByName: r.recorded_by_name || '',
      reconciliationStatus: r.reconciliation_status,
      notes: r.notes || '',
    }));
    return sendJson(res, 200, { success: true, payments });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handlePaymentsPost(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: false, requireActiveStaff: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  if (auth.user.role === 'student' && !auth.user.memberId) {
    return sendJson(res, 403, { success: false, error: 'Student accounts cannot record company payments.' });
  }
  try {
    const d = await parseBody(req);
    const ip = (req.headers && req.headers['x-forwarded-for']) || '';
    if (d.studentId || d.student_id) {
      const result = await financeRepo.recordStudentPayment(p, d, auth.user, ip);
      return sendJson(res, result.idempotentReplay ? 200 : 201, {
        success: true,
        txnId: result.transaction.txnId,
        message: 'Payment recorded transactionally',
        ...result,
      });
    }
    const result = await financeRepo.recordServiceRevenue(p, d, auth.user, ip);
    return sendJson(res, result.idempotentReplay ? 200 : 201, {
      success: true,
      txnId: result.transaction.txnId,
      message: 'Service revenue recorded',
      ...result,
    });
  } catch (err) {
    const status = err && err.status ? Number(err.status) : 500;
    return sendJson(res, status, { success: false, error: err.message, code: err.code || 'PAYMENT_ERROR' });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CERTIFICATES CRUD
// ─────────────────────────────────────────────────────────────────────────────
async function handleCertificatesGet(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const [rows] = await p.query('SELECT * FROM certificates ORDER BY id DESC');
    return sendJson(res, 200, { success: true, certificates: rows });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

async function handleCertificatesPost(req, res) {
  const p = getPool();
  const auth = await authenticateWithDb(req, p, { requireAdmin: true });
  if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
  try {
    const d = await parseBody(req);
    const certId = d.certId || d.cert_id || generateUniqueId('ATD-INT-2026');
    const collegeVal = String(d.college || '').trim();
    const issueDateVal = d.issueDate || d.issue_date || '2026-10-25';
    const durationVal = d.duration || '3 Months';
    const certCalc = calculateWorkingDays({
      startDate: d.startDate || d.start_date || issueDateVal,
      endDate: d.endDate || d.end_date || null,
      duration: durationVal,
      collegeName: collegeVal,
      attendancePct: d.attendance !== undefined ? Number(d.attendance) : 100,
    });
    await p.query(
      `INSERT INTO certificates (cert_id, student_name, college, degree, domain, issue_date, start_date, end_date, duration, total_working_days, present_days, holiday_calendar, grade, verify_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         student_name=VALUES(student_name),
         college=VALUES(college),
         domain=VALUES(domain),
         issue_date=VALUES(issue_date),
         start_date=VALUES(start_date),
         end_date=VALUES(end_date),
         duration=VALUES(duration),
         total_working_days=VALUES(total_working_days),
         present_days=VALUES(present_days),
         holiday_calendar=VALUES(holiday_calendar)`,
      [
        certId,
        d.studentName || d.student_name || '',
        collegeVal,
        d.degree || 'B.Tech Information Technology',
        String(d.domain || '').trim(),
        issueDateVal,
        certCalc.hasValidRange ? certCalc.startDate : (d.startDate || d.start_date || null),
        certCalc.hasValidRange ? certCalc.endDate : (d.endDate || d.end_date || null),
        durationVal,
        certCalc.hasValidRange ? certCalc.totalWorkingDays : null,
        certCalc.hasValidRange ? certCalc.presentDays : null,
        certCalc.calendarType,
        d.grade || 'A+',
        d.verifyUrl || d.verify_url || `https://atideto.in/verify/${certId}`
      ]
    );
    return sendJson(res, 200, { success: true, certId, message: 'Certificate saved' });
  } catch (err) {
    return sendJson(res, 500, { success: false, error: err.message });
  }
}

// Disabled Arbitrary SQL Execution Handler (Security Hardening Phase 1)
async function handleQueryPost(req, res) {
  return sendJson(res, 403, {
    success: false,
    error: 'Direct arbitrary SQL execution (/api/database/query) is disabled for security. Use /api/database/overview or finance API endpoints.'
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// UNIFIED ROUTER DISPATCHER
// ─────────────────────────────────────────────────────────────────────────────
async function appHandler(req, res) {
  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = parsedUrl.pathname;
  const method = req.method;
  res._acceptsGzip = /\bgzip\b/i.test(String(req.headers?.['accept-encoding'] || ''));

  // Handle CORS pre-flight
  if (method === 'OPTIONS') {
    setCorsHeaders(res);
    if (res.writeHead) res.writeHead(204);
    else res.statusCode = 204;
    res.end();
    return;
  }

  // Health check
  if (pathname === '/api/health' && method === 'GET') {
    return handleHealth(req, res);
  }

  // Database status & safe table inspector
  if (pathname === '/api/database/status' && method === 'GET') {
    return await handleDbStatus(req, res);
  }
  if (pathname === '/api/database/overview' && method === 'GET') {
    return await handleDatabaseOverview(req, res, parsedUrl);
  }
  if (pathname === '/api/database/query' && method === 'POST') {
    return await handleQueryPost(req, res);
  }

  // Authentication endpoints
  if (pathname === '/api/auth/login' && method === 'POST') {
    return await handleLogin(req, res);
  }
  if (pathname === '/api/auth/register' && method === 'POST') {
    return await handleRegister(req, res);
  }
  if ((pathname === '/api/auth/firebase-session' || pathname === '/api/auth/google') && method === 'POST') {
    return await handleFirebaseSession(req, res);
  }
  if (pathname === '/api/auth/activate-account' && method === 'POST') {
    return await handleActivateAccount(req, res);
  }
  if (pathname === '/api/auth/verify-2fa' && method === 'POST') {
    return await handleVerify2fa(req, res);
  }
  if (pathname === '/api/auth/send-2fa-email' && method === 'POST') {
    return await handleSend2faEmail(req, res);
  }
  if (pathname === '/api/auth/send-otp' && method === 'POST') {
    return await handleSendOtp(req, res);
  }
  if (pathname === '/api/auth/verify-otp' && method === 'POST') {
    return await handleVerifyOtp(req, res);
  }
  if (pathname === '/api/auth/reset-password' && method === 'POST') {
    return await handleResetPassword(req, res);
  }

  // Verification endpoint (Public, PII-minimized)
  if (pathname.startsWith('/api/verify/') && method === 'GET') {
    return await handleVerify(req, res, pathname);
  }

  // Transactional Company Finance & Accounting API
  if (pathname.startsWith('/api/finance')) {
    return await handleFinanceRoutes(req, res, getPool(), { sendJson, parseBody });
  }

  // Persistent QR Intake Campaigns API
  if (pathname.startsWith('/api/qr-campaigns')) {
    return await handleQrRoutes(req, res, pathname, method, { sendJson, parseBody, getPool });
  }

  // Non-destructive Cloud RTDB -> MySQL pull endpoint + authoritative MySQL -> RTDB fee mirror (Admin only)
  if (pathname === '/api/sync/cloud-pull' && method === 'POST') {
    const p = getPool();
    const auth = await authenticateWithDb(req, p, { requireAdmin: true });
    if (!auth.ok) return sendJson(res, auth.status, { success: false, error: auth.error });
    const result = await syncCloudToMysql(p, { force: true });
    const feeSync = result.success === false ? null : await syncAllMysqlFeesToRtdb(p, { skipConflicts: true });
    return sendJson(res, result.success === false ? 500 : 200, { ...result, feeSync });
  }

  if (pathname.startsWith('/api/mail')) {
    return await handleMailRoutes(req, res, parsedUrl, method, { sendJson, parseBody, getPool });
  }

  // Clean REST sub-router for resource collections
  // e.g. /api/students, /api/students/:id, /api/registrations/:id, etc.
  const pathParts = pathname.replace(/^\/api\//, '').split('/');
  const resource = pathParts[0];
  const resourceId = pathParts[1] ? decodeURIComponent(pathParts[1]) : null;

  // STUDENTS
  if (resource === 'students') {
    if (!resourceId && method === 'GET') return await handleStudentsGet(req, res);
    if (!resourceId && method === 'POST') return await handleStudentsPost(req, res);
    if (resourceId === 'bulk' && (method === 'PUT' || method === 'POST')) return await handleStudentsBulkPut(req, res);
    if (resourceId && (method === 'PUT' || method === 'POST')) return await handleStudentsPut(req, res, resourceId);
    if (resourceId && method === 'DELETE') return await handleStudentsDelete(req, res, resourceId);
  }

  // REGISTRATIONS
  if (resource === 'registrations') {
    if (!resourceId && method === 'GET') return await handleRegistrationsGet(req, res);
    if (!resourceId && method === 'POST') return await handleRegistrationsPost(req, res);
    if (resourceId && (method === 'PUT' || method === 'POST')) return await handleRegistrationsPut(req, res, resourceId);
    if (resourceId && method === 'DELETE') return await handleRegistrationsDelete(req, res, resourceId);
  }

  // STAFF
  if (resource === 'staff') {
    if (!resourceId && method === 'GET') return await handleStaffGet(req, res);
    if (!resourceId && method === 'POST') return await handleStaffPost(req, res);
    if (resourceId && (method === 'PUT' || method === 'POST')) return await handleStaffPut(req, res, resourceId);
    if (resourceId && method === 'DELETE') return await handleStaffDelete(req, res, resourceId);
  }

  // CLIENTS
  if (resource === 'clients') {
    if (!resourceId && method === 'GET') return await handleClientsGet(req, res);
    if (!resourceId && method === 'POST') return await handleClientsPost(req, res);
    if (resourceId && (method === 'PUT' || method === 'POST')) return await handleClientsPut(req, res, resourceId);
    if (resourceId && method === 'DELETE') return await handleClientsDelete(req, res, resourceId);
  }

  // PAYMENTS
  if (resource === 'payments') {
    if (method === 'GET') return await handlePaymentsGet(req, res);
    if (method === 'POST') return await handlePaymentsPost(req, res);
  }

  // CERTIFICATES
  if (resource === 'certificates') {
    if (method === 'GET') return await handleCertificatesGet(req, res);
    if (method === 'POST') return await handleCertificatesPost(req, res);
  }

  // 404 Route Not Found
  sendJson(res, 404, { error: 'Route not found or method unsupported', pathname, method });
}

// Create server instance
const server = http.createServer(appHandler);

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`[API-SERVER] Atideto Enterprise API running securely on http://localhost:${PORT}`);
  });
  startMailWorker(getPool());
  if (
    process.env.NODE_ENV !== 'test' &&
    process.env.DISABLE_CLOUD_SYNC !== '1' &&
    process.env.VERCEL !== '1'
  ) {
    setTimeout(() => {
      void syncCloudToMysql(getPool())
        .then((res) => {
          if (res?.summary) {
            console.log('[CLOUD-SYNC] Initial RTDB -> MySQL sync:', JSON.stringify(res.summary));
          }
        })
        .catch(() => {});
    }, 1000);
  }
}

module.exports = appHandler;
module.exports.appHandler = appHandler;
module.exports.server = server;
module.exports.closePool = async () => {
  if (pool) {
    await pool.end();
    pool = null;
  }
};

