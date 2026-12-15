import React, { useState, useEffect, Suspense } from 'react';
import { useAuth, checkIsAdmin } from '@/hooks/useAuth';
import { hasAuthToken, parseAuthTokenPayload, getAuthToken } from '@/lib/authToken';
import SEO from '@/components/seo/SEO';
import LogoLoader from '@/components/ui/LogoLoader';
import { useLocation, useSearchParams, Navigate } from 'react-router-dom';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

const StudentBlackWhiteDashboard = lazyWithRetry(() => import('@/components/dashboard/StudentBlackWhiteDashboard'));
const AdminErpDashboard = lazyWithRetry(() => import('@/components/dashboard/AdminErpDashboard'));

interface DashboardProps {
  forcedMode?: 'student' | 'admin';
}

export default function Dashboard({ forcedMode }: DashboardProps) {
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const root = document.documentElement;
    const applyResponsiveLayout = () => {
      if (window.innerWidth >= 1024) {
        root.classList.add('dashboard-80-view');
      } else {
        root.classList.remove('dashboard-80-view');
      }
    };

    applyResponsiveLayout();
    window.addEventListener('resize', applyResponsiveLayout);
    document.body.style.backgroundColor = '#F8FAFC';
    try { localStorage.removeItem('atideto_dashboard_zoom'); } catch { /* ignore */ }

    return () => {
      window.removeEventListener('resize', applyResponsiveLayout);
      root.classList.remove('dashboard-80-view');
      root.style.zoom = '';
      document.body.style.backgroundColor = '';
    };
  }, []);

  const tokenValid = hasAuthToken();
  const tokenPayload = tokenValid ? parseAuthTokenPayload(getAuthToken()) : null;

  const effectiveUser =
    user ||
    (tokenPayload
      ? {
          uid: tokenPayload.uid || 'usr-student',
          name: tokenPayload.name || tokenPayload.email || 'User',
          email: tokenPayload.email || null,
          role: tokenPayload.role || 'student',
          memberId: tokenPayload.memberId ?? null,
          financeRole: tokenPayload.financeRole ?? null,
        }
      : null);

  const isPrivilegedAdmin = Boolean(
    effectiveUser &&
      tokenValid &&
      (checkIsAdmin(tokenPayload?.email || effectiveUser.email, tokenPayload?.role || effectiveUser.role) ||
        effectiveUser.role === 'staff')
  );

  const [viewMode, setViewMode] = useState<'student' | 'admin'>(() => {
    if (forcedMode === 'admin' || location.pathname.startsWith('/admin')) {
      return isPrivilegedAdmin ? 'admin' : 'student';
    }
    if (forcedMode === 'student') return 'student';
    const queryMode = searchParams.get('mode') || searchParams.get('view');
    if (queryMode === 'admin' && isPrivilegedAdmin) return 'admin';
    if (queryMode === 'student') return 'student';
    return isPrivilegedAdmin ? 'admin' : 'student';
  });

  useEffect(() => {
    if ((forcedMode === 'admin' || location.pathname.startsWith('/admin')) && isPrivilegedAdmin) {
      setViewMode('admin');
    } else if (forcedMode === 'student' || !isPrivilegedAdmin) {
      setViewMode('student');
    }
  }, [forcedMode, location.pathname, isPrivilegedAdmin]);

  const effectiveMode = viewMode === 'admin' && isPrivilegedAdmin ? 'admin' : 'student';

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [effectiveMode, location.pathname]);

  if (!effectiveUser || !tokenValid) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if ((forcedMode === 'admin' || location.pathname.startsWith('/admin')) && !isPrivilegedAdmin) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div
      data-slot="dashboard"
      className={`w-full max-w-full overflow-x-hidden touch-pan-y bg-[#F8FAFC] flex flex-col antialiased ${
        effectiveMode === 'admin' ? 'h-[100dvh] overflow-hidden' : 'min-h-screen'
      }`}
    >
      {effectiveMode === 'admin' ? (
        <>
          <SEO
            title="Atideto Technologies ERP • Admin Management Suite"
            description="Enterprise resource planning, students directory, certificates, and registrations for Atideto Technologies."
            noindex={true}
          />
          <Suspense fallback={<LogoLoader size="fullscreen" />}>
            <AdminErpDashboard user={effectiveUser} />
          </Suspense>
        </>
      ) : (
        <>
          <SEO
            title="Student Learning Dashboard | Atideto"
            description="Track your course lectures, video modules, weekly learning statistics, and verified internships."
            noindex={true}
          />
          <Suspense fallback={<LogoLoader size="fullscreen" />}>
            <StudentBlackWhiteDashboard user={effectiveUser} />
          </Suspense>
        </>
      )}
    </div>
  );
}
