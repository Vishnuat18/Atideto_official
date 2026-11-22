const crypto = require('crypto');

const AUTH_SECRET =
  process.env.JWT_SECRET ||
  process.env.AUTH_TOKEN_SECRET ||
  process.env.ADMIN_TOTP_SECRET ||
  'atideto-security-key-2026';

const AUTH_TOKEN_TTL_SECONDS = Number(process.env.AUTH_TOKEN_TTL_SECONDS) || 8 * 60 * 60;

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
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left || ''));
  const b = Buffer.from(String(right || ''));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function signTokenPayload(payload, options = {}) {
  const secret = options.secret || AUTH_SECRET;
  const ttlSeconds = Number(options.ttlSeconds) || AUTH_TOKEN_TTL_SECONDS;
  const now = Math.floor(Date.now() / 1000);
  const body = {
    ...payload,
    iat: now,
    exp: Number(payload.exp) || now + ttlSeconds
  };
  const encoded = base64UrlEncode(JSON.stringify(body));
  return `${encoded}.${signValue(encoded, secret)}`;
}

function verifyTokenPayload(token, options = {}) {
  const secret = options.secret || AUTH_SECRET;
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [encoded, signature] = token.split('.');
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
      role: (user && user.role) || 'student'
    },
    { ttlSeconds: AUTH_TOKEN_TTL_SECONDS }
  );
}

function getBearerToken(req) {
  const header = req && req.headers ? req.headers.authorization || req.headers.Authorization : '';
  if (!header || typeof header !== 'string') return '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function authenticateAdmin(req) {
  const token = getBearerToken(req);
  if (!token) {
    return { ok: false, status: 401, error: 'Administrator session token is required.' };
  }
  const payload = verifyTokenPayload(token);
  if (!payload || payload.typ !== 'auth') {
    return { ok: false, status: 401, error: 'Administrator session is invalid or expired. Please sign in again.' };
  }
  if (!isAdminIdentity(payload.email, payload.role)) {
    return { ok: false, status: 403, error: 'This account is not authorized to manage emails.' };
  }
  return {
    ok: true,
    user: {
      uid: payload.uid || '',
      email: String(payload.email || '').toLowerCase(),
      name: payload.name || '',
      role: payload.role || 'admin'
    }
  };
}

function authenticateWorker(req) {
  const workerSecret = String(process.env.MAIL_WORKER_SECRET || '').trim();
  if (workerSecret) {
    const headerSecret = String(req.headers['x-mail-worker-secret'] || '').trim();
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
  signAuthToken,
  signTokenPayload,
  verifyTokenPayload,
  isAdminIdentity,
  getBearerToken,
  authenticateAdmin,
  authenticateWorker,
  safeEqual
};
