const crypto = require('crypto');

const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = { data: null, expiresAt: 0 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function isHashedPassword(storedHash) {
  return typeof storedHash === 'string' && storedHash.startsWith('scrypt$');
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !password) return false;
  const raw = String(storedHash);
  if (raw.startsWith('scrypt$')) {
    const parts = raw.split('$');
    if (parts.length !== 3) return false;
    const [, salt, hex] = parts;
    try {
      const candidate = crypto.scryptSync(String(password), salt, 64);
      const expected = Buffer.from(hex, 'hex');
      if (candidate.length !== expected.length) return false;
      return crypto.timingSafeEqual(candidate, expected);
    } catch {
      return false;
    }
  }
  const a = Buffer.from(String(password), 'utf8');
  const b = Buffer.from(raw, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function base64UrlToBuffer(value) {
  const normalized = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

async function fetchGooglePublicCerts() {
  if (cachedCerts.data && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.data;
  }
  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status}).`);
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
  const json = await res.json();
  cachedCerts = { data: json, expiresAt: Date.now() + maxAgeMs };
  return json;
}

/**
 * Verifies a Firebase Authentication ID token (RS256) against Google's official X509 certificates.
 * Validates algorithm, signature, issuer, audience (project ID), expiry, and subject.
 */
async function verifyFirebaseIdToken(idToken, expectedProjectId) {
  const projectId =
    expectedProjectId ||
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    'nitha-8f9f4';

  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8'));
  } catch {
    throw new Error('Unreadable Firebase ID token payload.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase token signing algorithm.');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Firebase signing key ID not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(certPem, base64UrlToBuffer(sigB64));
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || Number(payload.exp) <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (payload.iat && Number(payload.iat) > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp is invalid.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Firebase ID token project audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Firebase ID token missing subject claim.');
  }

  return {
    uid: payload.sub,
    email: String(payload.email || '').toLowerCase().trim(),
    emailVerified: Boolean(payload.email_verified),
    name: payload.name || '',
    picture: payload.picture || null,
    provider: (payload.firebase && payload.firebase.sign_in_provider) || 'firebase',
  };
}

module.exports = {
  hashPassword,
  isHashedPassword,
  verifyPassword,
  verifyFirebaseIdToken,
};
