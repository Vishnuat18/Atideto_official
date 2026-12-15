const AUTH_TOKEN_KEY = 'atideto_auth_token';

export interface AuthTokenPayload {
  typ?: string;
  uid?: string;
  email?: string;
  name?: string;
  role?: string;
  memberId?: string | null;
  financeRole?: string | null;
  iat?: number;
  exp?: number;
}

export function isSignedAuthToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]+\.[A-Fa-f0-9]{64}$/.test(token);
}

export function parseAuthTokenPayload(token?: string | null): AuthTokenPayload | null {
  if (!isSignedAuthToken(token)) return null;
  try {
    const [encoded] = token.split('.');
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const decoded = decodeURIComponent(
      Array.prototype.map
        .call(atob(padded), (ch: string) => '%' + ('00' + ch.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const parsed = JSON.parse(decoded);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function isTokenExpired(token?: string | null): boolean {
  const payload = parseAuthTokenPayload(token);
  if (!payload || !payload.exp) return true;
  return Date.now() >= Number(payload.exp) * 1000;
}

export function storeAuthToken(token?: string | null): boolean {
  try {
    if (isSignedAuthToken(token) && !isTokenExpired(token)) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      return true;
    }
  } catch {
    /* localStorage may be unavailable */
  }
  return false;
}

export function hasAuthToken(): boolean {
  return Boolean(getAuthToken());
}

export function getAuthToken(): string {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY) || '';
    if (!isSignedAuthToken(token) || isTokenExpired(token)) {
      if (token) localStorage.removeItem(AUTH_TOKEN_KEY);
      return '';
    }
    return token;
  } catch {
    return '';
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getAuthToken();
  return {
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {})
  };
}

export { AUTH_TOKEN_KEY };
