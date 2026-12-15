import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, checkIsAdmin } from '@/hooks/useAuth';
import { hasAuthToken, parseAuthTokenPayload, getAuthToken } from '@/lib/authToken';
import LogoLoader from '@/components/ui/LogoLoader';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: 'admin' | 'student' | 'finance';
}

export default function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  const tokenValid = hasAuthToken();
  const tokenPayload = tokenValid ? parseAuthTokenPayload(getAuthToken()) : null;

  let effectiveUser = user;
  if (!effectiveUser && tokenPayload) {
    effectiveUser = {
      uid: tokenPayload.uid || 'usr-student',
      name: tokenPayload.name || tokenPayload.email || 'User',
      email: tokenPayload.email || null,
      role: tokenPayload.role || 'student',
      memberId: tokenPayload.memberId ?? null,
      financeRole: tokenPayload.financeRole ?? null,
    };
  }

  if (loading && !effectiveUser) {
    return <LogoLoader size="fullscreen" />;
  }

  if (!effectiveUser || !tokenValid) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredRole === 'admin' || requiredRole === 'finance') {
    const tokenRole = String(tokenPayload?.role || effectiveUser.role || '').toLowerCase();
    const isAuthorizedStaffOrAdmin =
      tokenRole === 'admin' ||
      tokenRole === 'staff' ||
      checkIsAdmin(tokenPayload?.email || effectiveUser.email, tokenRole);

    if (!isAuthorizedStaffOrAdmin) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  if (requiredRole === 'student') {
    const roleLower = String(effectiveUser.role || '').toLowerCase();
    const isAuthorized =
      roleLower === 'student' ||
      roleLower === 'staff' ||
      roleLower === 'admin' ||
      checkIsAdmin(effectiveUser.email, roleLower);

    if (!isAuthorized) {
      return <Navigate to="/login" state={{ from: location }} replace />;
    }
  }

  return <>{children}</>;
}
