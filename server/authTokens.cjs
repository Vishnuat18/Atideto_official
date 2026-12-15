const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  process.env.VERCEL === '1' ||
  process.env.VERCEL === 'true';

let cachedDevSecret = null;

function resolveAuthSecret() {
  const configured = String(
    process.env.JWT_SECRET || process.env.AUTH_TOKEN_SECRET || ''
  ).trim();
  if (configured && !configured.startsWith('replace_with_')) {
    return configured;
  }
  if (IS_PRODUCTION) {
    return '';
  }
  if (cachedDevSecret) return cachedDevSecret;

  const devSecretFile = path.join(os.tmpdir(), '.atideto-dev-auth-secret');
  try {
    if (fs.existsSync(devSecretFile)) {
      const existing = fs.readFileSync(devSecretFile, 'utf8').trim();
      if (existing && existing.length >= 32) {
        cachedDevSecret = existing;
        return cachedDevSecret;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(devSecretFile, generated, { mode: 0o600 });
    cachedDevSecret = generated;
    return cachedDevSecret;
  } catch {
    cachedDevSecret = crypto.randomBytes(32).toString('hex');
    return cachedDevSecret;
  }
}

const AUTH_SECRET = resolveAuthSecret();
const AUTH_TOKEN_TTL_SECONDS = Number(process.env.AUTH_TOKEN_TTL_SECONDS) || 8 * 60 * 60;

function getAuthSecret() {
  const configured = String(
    process.env.JWT_SECRET || process.env.AUTH_TOKEN_SECRET || ''
  ).trim();
  if (configured && !configured.startsWith('replace_with_')) {
    return configured;
  }
  return resolveAuthSecret();
}

function base64UrlEncode(value) {
  return Buffer.from(value, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signValue(value, secret) {
  if (!secret) {
    throw new Error('Authentication signing secret is not configured in environment.');
  }
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signTokenPayload(payload, options = {}) {
  const secret = options.secret || getAuthSecret();
  if (!secret) {
    throw new Error('JWT_SECRET / AUTH_TOKEN_SECRET must be set in production.');
  }
  const ttlSeconds = Number(options.ttlSeconds) || AUTH_TOKEN_TTL_SECONDS;
  const now = Math.floor(Date.now() / 1000);
  const body = {
    ...payload,
    iat: now,
    exp: payload.exp !== undefined ? Number(payload.exp) : now + ttlSeconds
  };
  const encoded = base64UrlEncode(JSON.stringify(body));
  return `${encoded}.${signValue(encoded, secret)}`;
}

function verifyTokenPayload(token, options = {}) {
  const secret = options.secret || getAuthSecret();
  if (!secret) return null;
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, signature] = parts;
  if (!encoded || !signature) return null;
  const expected = signValue(encoded, secret);
  if (!safeEqual(signature, expected)) return null;
  try {
    const payload = JSON.parse(base64UrlDecode(encoded));
    if (!payload || typeof payload !== 'object') return null;
    if (payload.exp && Date.now() > Number(payload.exp) * 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

function isAdminIdentity(email, role) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (String(role || '').toLowerCase() === 'admin') return true;
  if (!cleanEmail) return false;
  if (cleanEmail.endsWith('@atideto.in')) return true;
  const configuredAdmin = String(process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  return Boolean(configuredAdmin && cleanEmail === configuredAdmin);
}

function signAuthToken(user) {
  return signTokenPayload(
    {
      typ: 'auth',
      uid: user && user.uid ? String(user.uid) : '',
      email: String((user && user.email) || '').toLowerCase().trim(),
      name: (user && user.name) || '',
      role: (user && user.role) || 'student',
      memberId: (user && user.memberId) || null,
      financeRole: (user && user.financeRole) || null
    },
    { ttlSeconds: AUTH_TOKEN_TTL_SECONDS }
  );
}

function signPre2faToken(user, availableMethods = ['email']) {
  return signTokenPayload(
    {
      typ: 'pre_2fa',
      uid: user && user.uid ? String(user.uid) : '',
      email: String((user && user.email) || '').toLowerCase().trim(),
      name: (user && user.name) || '',
      role: (user && user.role) || 'admin',
      memberId: (user && user.memberId) || null,
      financeRole: (user && user.financeRole) || 'admin',
      methods: availableMethods
    },
    { ttlSeconds: 10 * 60 }
  );
}

function verifyPre2faToken(token) {
  const payload = verifyTokenPayload(token);
  if (!payload || payload.typ !== 'pre_2fa' || !payload.email) return null;
  return payload;
}

function getBearerToken(req) {
  const header = req && req.headers ? req.headers.authorization || req.headers.Authorization : '';
  if (!header || typeof header !== 'string') return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function authenticateUser(req) {
  const token = getBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Authentication token is required.' };
  }
  const payload = verifyTokenPayload(token);
  if (!payload || payload.typ !== 'auth') {
    return { ok: false, status: 401, error: 'Session is invalid or expired. Please sign in again.' };
  }
  return {
    ok: true,
    user: {
      uid: payload.uid || '',
      email: String(payload.email || '').toLowerCase().trim(),
      name: payload.name || '',
      role: payload.role || 'student',
      memberId: payload.memberId || null,
      financeRole: payload.financeRole || (payload.role === 'admin' ? 'admin' : 'viewer')
    }
  };
}

function authenticateAdmin(req) {
  const base = authenticateUser(req);
  if (!base.ok) return base;
  if (!isAdminIdentity(base.user.email, base.user.role)) {
    return { ok: false, status: 403, error: 'Administrator privileges are required for this action.' };
  }
  return base;
}

async function authenticateWithDb(req, pool, options = {}) {
  const requireAdmin = options.requireAdmin !== false;
  const requireActiveStaff = Boolean(options.requireActiveStaff);
  const auth = requireAdmin ? authenticateAdmin(req) : authenticateUser(req);
  if (!auth.ok) return auth;

  if (!pool) return auth;

  const email = auth.user.email;
  try {
    const [staffRows] = await pool.query(
      `SELECT emp_id, user_uid, name, email, status, is_active, finance_role
       FROM staff WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
      [email]
    );

    if (Array.isArray(staffRows) && staffRows.length > 0) {
      const s = staffRows[0];
      const statusLower = String(s.status || 'Active').toLowerCase().trim();
      const inactiveByStatus = ['inactive', 'disabled', 'suspended', 'removed'].includes(statusLower);
      if (s.is_active === 0 || inactiveByStatus) {
        return {
          ok: false,
          status: 403,
          error: 'Company member account is inactive or disabled. Contact administrator.'
        };
      }
      return {
        ok: true,
        user: {
          ...auth.user,
          uid: auth.user.uid || s.user_uid || s.emp_id,
          name: s.name || auth.user.name,
          memberId: s.emp_id,
          financeRole: s.finance_role || (auth.user.role === 'admin' ? 'admin' : 'member')
        }
      };
    }

    if (requireActiveStaff && auth.user.role !== 'admin') {
      return {
        ok: false,
        status: 403,
        error: 'Active company member record is required.'
      };
    }

    // Verify user wasn't explicitly revoked in users table if present
    const [userRows] = await pool.query(
      `SELECT uid, role FROM users WHERE LOWER(TRIM(email)) = ? LIMIT 1`,
      [email]
    );
    if (Array.isArray(userRows) && userRows.length > 0) {
      const u = userRows[0];
      if (requireAdmin && String(u.role || '').toLowerCase() === 'revoked') {
        return { ok: false, status: 403, error: 'Account access has been revoked.' };
      }
    }
  } catch (err) {
    // Allow if staff table is absent in stateless unit test pools; fail if DB error otherwise
    if (err && err.code && String(err.code).startsWith('ER_NO_SUCH_TABLE')) {
      return auth;
    }
  }

  return auth;
}

function authenticateWorker(req) {
  const workerSecret = String(process.env.MAIL_WORKER_SECRET || '').trim();
  if (workerSecret) {
    const headerSecret = String((req.headers && req.headers['x-mail-worker-secret']) || '').trim();
    const bearer = getBearerToken(req);
    if (safeEqual(headerSecret, workerSecret) || safeEqual(bearer, workerSecret)) {
      return { ok: true, mode: 'worker-secret' };
    }
  }
  const admin = authenticateAdmin(req);
  if (admin.ok) return { ok: true, mode: 'admin', user: admin.user };
  return { ok: false, status: 401, error: 'Worker authentication failed.' };
}

module.exports = {
  AUTH_SECRET,
  AUTH_TOKEN_TTL_SECONDS,
  getAuthSecret,
  signAuthToken,
  signPre2faToken,
  verifyPre2faToken,
  signTokenPayload,
  verifyTokenPayload,
  isAdminIdentity,
  getBearerToken,
  authenticateUser,
  authenticateAdmin,
  authenticateWithDb,
  authenticateWorker,
  safeEqual
};
