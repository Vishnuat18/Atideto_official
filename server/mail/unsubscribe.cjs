const { signTokenPayload, verifyTokenPayload } = require('../authTokens.cjs');

function unsubscribeSecret() {
  return process.env.MAIL_UNSUBSCRIBE_SECRET || process.env.JWT_SECRET || process.env.AUTH_TOKEN_SECRET || 'atideto-security-key-2026';
}

function signUnsubscribeToken(email, campaignId) {
  return signTokenPayload(
    {
      typ: 'unsubscribe',
      email: String(email || '').toLowerCase().trim(),
      campaignId: campaignId == null ? null : Number(campaignId)
    },
    {
      secret: unsubscribeSecret(),
      ttlSeconds: 60 * 60 * 24 * 365
    }
  );
}

function verifyUnsubscribeToken(token) {
  const payload = verifyTokenPayload(token, { secret: unsubscribeSecret() });
  if (!payload || payload.typ !== 'unsubscribe' || !payload.email) return null;
  return payload;
}

function buildUnsubscribeUrl(email, campaignId) {
  const base = String(process.env.MAIL_APP_URL || process.env.APP_BASE_URL || 'https://www.atideto.in').replace(/\/+$/, '');
  const token = signUnsubscribeToken(email, campaignId);
  return `${base}/api/mail/unsubscribe?token=${encodeURIComponent(token)}`;
}

module.exports = {
  signUnsubscribeToken,
  verifyUnsubscribeToken,
  buildUnsubscribeUrl
};
