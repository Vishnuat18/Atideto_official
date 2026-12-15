import { useState, useEffect } from 'react';
import { clearAuthToken, hasAuthToken, parseAuthTokenPayload, getAuthToken, storeAuthToken } from '@/lib/authToken';

export interface User {
  uid: string;
  name: string;
  email: string | null;
  role: string;
  memberId?: string | null;
  financeRole?: string | null;
  provider?: string;
}

export function checkIsAdmin(email?: string | null, explicitRole?: string | null): boolean {
  const roleLower = String(explicitRole || '').toLowerCase();
  if (roleLower === 'admin' || roleLower === 'staff') return true;
  const clean = (email || '').toLowerCase().trim();
  if (!clean) return false;
  if (clean.endsWith('@atideto.in')) return true;
  return false;
}

function normalizeUserRecord(raw: any): User | null {
  if (!raw || typeof raw !== 'object') return null;
  const tokenPayload = parseAuthTokenPayload(getAuthToken());
  const email = String(tokenPayload?.email || raw.email || '').toLowerCase().trim();
  const explicitRole = String(tokenPayload?.role || raw.role || 'student').toLowerCase().trim();
  const isPrivileged = explicitRole === 'admin' || explicitRole === 'staff' || checkIsAdmin(email, explicitRole);

  return {
    uid: String(tokenPayload?.uid || raw.uid || 'usr-student'),
    name: String(tokenPayload?.name || raw.name || (email ? email.split('@')[0] : 'User')),
    email: email || (typeof raw.email === 'string' ? raw.email : null),
    role: explicitRole === 'staff' ? 'staff' : isPrivileged ? 'admin' : 'student',
    memberId: tokenPayload?.memberId ?? raw.memberId ?? null,
    financeRole: tokenPayload?.financeRole ?? raw.financeRole ?? null,
    provider: typeof raw.provider === 'string' ? raw.provider : 'sql'
  };
}

function readVerifiedStoredUser(): User | null {
  try {
    if (!hasAuthToken()) {
      return null;
    }
    const saved = localStorage.getItem('atideto_sql_user');
    if (saved) {
      const parsed = JSON.parse(saved);
      const normalized = normalizeUserRecord(parsed);
      if (normalized) return normalized;
    }
    const payload = parseAuthTokenPayload(getAuthToken());
    if (payload && payload.email) {
      return normalizeUserRecord(payload);
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(() => readVerifiedStoredUser());
  const [loading, setLoading] = useState<boolean>(() => !readVerifiedStoredUser() && false);

  useEffect(() => {
    let cancelled = false;
    let firebaseUnsubscribe: (() => void) | null = null;

    const handleStorageChange = () => {
      const savedUser = readVerifiedStoredUser();
      setUser(savedUser);
      setLoading(false);
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('atideto_auth_change', handleStorageChange);

    const stored = readVerifiedStoredUser();
    const shouldExchangeFirebase = !stored && typeof window !== 'undefined';

    if (shouldExchangeFirebase) {
      Promise.all([import('@/lib/firebase'), import('firebase/auth')])
        .then(([{ auth }, { onAuthStateChanged }]) => {
          if (cancelled) return;
          firebaseUnsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            if (cancelled) return;
            if (!firebaseUser) {
              setUser(readVerifiedStoredUser());
              setLoading(false);
              return;
            }
            // Only bridge Firebase session if we don't already have a valid server token
            if (!hasAuthToken()) {
              try {
                const idToken = await firebaseUser.getIdToken();
                const res = await fetch('/api/auth/firebase-session', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ idToken })
                });
                const data = await res.json();
                if (data?.success && data?.token && !data.requires2fa) {
                  storeAuthToken(data.token);
                  const norm = normalizeUserRecord(data.user);
                  if (norm) {
                    localStorage.setItem('atideto_sql_user', JSON.stringify(norm));
                    setUser(norm);
                  }
                }
              } catch {
                /* keep unauthenticated until explicit login */
              }
            } else {
              setUser(readVerifiedStoredUser());
            }
            setLoading(false);
          });
        })
        .catch(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('atideto_auth_change', handleStorageChange);
      if (firebaseUnsubscribe) firebaseUnsubscribe();
    };
  }, []);

  const logout = async () => {
    clearAuthToken();
    try {
      localStorage.removeItem('atideto_sql_user');
      localStorage.removeItem('atideto_dashboard_mode');
    } catch {
      /* ignore */
    }
    try {
      const [{ auth }, { signOut: firebaseSignOut }] = await Promise.all([
        import('@/lib/firebase'),
        import('firebase/auth')
      ]);
      await firebaseSignOut(auth);
    } catch {
      /* ignore */
    }
    setUser(null);
    window.dispatchEvent(new Event('atideto_auth_change'));
  };

  return { user, loading, logout };
}
