const AUTH_TOKEN_KEY = 'atideto_auth_token';

export function isSignedAuthToken(token: unknown): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]+\.[A-Fa-f0-9]{64}$/.test(token);
}

export function storeAuthToken(token?: string | null): boolean {
  try {
    if (isSignedAuthToken(token)) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
      return true;
    }
  } catch {
    /* localStorage may be unavailable */
  }
  return false;
}

export function hasAuthToken(): boolean {
  return isSignedAuthToken(getAuthToken());
}

export function getAuthToken(): string {
  try {
    const token = localStorage.getItem(AUTH_TOKEN_KEY) || '';
    return isSignedAuthToken(token) ? token : '';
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
