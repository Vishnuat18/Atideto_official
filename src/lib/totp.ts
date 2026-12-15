/**
 * Client-side 2FA Display Utilities Only.
 * Note: TOTP secrets, backup codes, and passcode verification live strictly on the server
 * via /api/auth/send-2fa-email and /api/auth/verify-2fa.
 */

export function getTotpRemainingSeconds(): number {
  return 30 - (Math.floor(Date.now() / 1000) % 30);
}

export async function sendServerEmail2FaPasscode(
  pre2faToken: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  const res = await fetch('/api/auth/send-2fa-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pre2faToken })
  });
  return res.json();
}

export async function verifyServer2FaCode(params: {
  pre2faToken: string;
  method: 'totp' | 'email';
  code: string;
}): Promise<{ success: boolean; user?: any; token?: string; error?: string }> {
  const res = await fetch('/api/auth/verify-2fa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  return res.json();
}
