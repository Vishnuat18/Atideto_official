import { Toaster } from '@/components/ui/toaster';
import { Toaster as Sonner } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { Suspense, useEffect } from 'react';
import { motion } from 'framer-motion';
import { HelmetProvider } from 'react-helmet-async';

import BackToTop from '@/components/features/BackToTop';
import ScrollToTop from '@/components/layout/ScrollToTop';
import LogoLoader from '@/components/ui/LogoLoader';
import { ThemeProvider } from '@/context/ThemeContext';
import ErrorBoundary from '@/components/layout/ErrorBoundary';
import RouteSeoInjector from '@/components/seo/RouteSeoInjector';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import { initIdlePreload } from '@/utils/preload';
import { lazyWithRetry } from '@/utils/lazyWithRetry';

const Navigation = lazyWithRetry(() => import('@/components/layout/Navigation'));
const PreFooterCTA = lazyWithRetry(() => import('@/components/layout/PreFooterCTA'));
const Footer = lazyWithRetry(() => import('@/components/layout/Footer'));
const FloatingLetsTalk = lazyWithRetry(() => import('@/components/layout/FloatingLetsTalk'));
const CookieBanner = lazyWithRetry(() => import('@/components/layout/CookieBanner'));

const Index = lazyWithRetry(() => import('./pages/Index'));
const Services = lazyWithRetry(() => import('./pages/Services'));
const ServiceDetail = lazyWithRetry(() => import('./pages/ServiceDetail'));
const Courses = lazyWithRetry(() => import('./pages/Courses'));
const CourseDetail = lazyWithRetry(() => import('./pages/CourseDetail'));
const InternshipDetail = lazyWithRetry(() => import('./pages/InternshipDetail'));
const Academy = lazyWithRetry(() => import('./pages/Academy'));
const About = lazyWithRetry(() => import('./pages/About'));
const ClientConnect = lazyWithRetry(() => import('./pages/ClientConnect'));
const Login = lazyWithRetry(() => import('./pages/Login'));
const RequirementGathering = lazyWithRetry(() => import('./pages/RequirementGathering'));
const NotFound = lazyWithRetry(() => import('./pages/NotFound'));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Profile = lazyWithRetry(() => import('./pages/Profile'));
const BotPage = lazyWithRetry(() => import('./pages/BotPage'));
const Careers = lazyWithRetry(() => import('./pages/Careers'));
const PrivacyPolicy = lazyWithRetry(() => import('./pages/PrivacyPolicy'));
const TermsAndConditions = lazyWithRetry(() => import('./pages/TermsAndConditions'));
const StudentVerify = lazyWithRetry(() => import('./pages/StudentVerify'));
const QrRegistration = lazyWithRetry(() => import('./pages/QrRegistration'));
const CompanyFinanceWorkspace = lazyWithRetry(() => import('./features/company-finance/CompanyFinanceRouter'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Fast, non-blocking page transition (0.15s instant fade without freezing wait cycles)
const PageWrapper = ({ children, isOverlay = false }: { children: React.ReactNode; isOverlay?: boolean }) => {
  useEffect(() => {
    // When the actual page content mounts, guarantee scroll is reset to top
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;

    const timer = setTimeout(() => {
      document.documentElement.style.scrollBehavior = '';
    }, 100);

    // Global Scroll Reveal IntersectionObserver
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('revealed');
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );

    const observeElements = () => {
      const elements = document.querySelectorAll('.reveal, .reveal-scale, .reveal-left, .reveal-right');
      elements.forEach((el) => {
        observer.observe(el);
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight - 30) {
          el.classList.add('revealed');
        }
      });
    };

    const animTimer = setTimeout(observeElements, 60);

    return () => {
      clearTimeout(timer);
      clearTimeout(animTimer);
      observer.disconnect();
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className={isOverlay ? "relative z-[200] w-full min-h-screen" : "relative z-0 w-full min-h-screen overflow-x-hidden"}
    >
      {children}
    </motion.div>
  );
};

const AnimatedRoutes = () => {
  const location = useLocation();
  return (
    <Routes location={location} key={location.pathname}>
      <Route path="/" element={<PageWrapper><Index /></PageWrapper>} />
      <Route path="/services" element={<PageWrapper><Services /></PageWrapper>} />
      <Route path="/services/:serviceId" element={<PageWrapper><ServiceDetail /></PageWrapper>} />
      <Route path="/courses" element={<PageWrapper><Courses /></PageWrapper>} />
      <Route path="/courses/:courseId" element={<PageWrapper><CourseDetail /></PageWrapper>} />
      <Route path="/internships/:internshipId" element={<PageWrapper><InternshipDetail /></PageWrapper>} />
      <Route path="/internships" element={<PageWrapper><Academy defaultTab="internships" /></PageWrapper>} />
      <Route path="/upskill/:internshipId" element={<PageWrapper><InternshipDetail /></PageWrapper>} />
      <Route path="/upskill" element={<PageWrapper><Academy defaultTab="internships" /></PageWrapper>} />
      <Route path="/academy" element={<PageWrapper><Academy /></PageWrapper>} />
      <Route path="/about" element={<PageWrapper><About /></PageWrapper>} />
      <Route path="/careers" element={<PageWrapper><Careers /></PageWrapper>} />
      <Route path="/client-connect" element={<PageWrapper><ClientConnect /></PageWrapper>} />
      <Route path="/login" element={<PageWrapper isOverlay><Login /></PageWrapper>} />
      <Route path="/bot" element={<PageWrapper><BotPage /></PageWrapper>} />
      <Route path="/ai-assistant" element={<PageWrapper><BotPage /></PageWrapper>} />
      <Route path="/requirement-gathering" element={<PageWrapper><RequirementGathering /></PageWrapper>} />
      <Route path="/privacy-policy" element={<PageWrapper><PrivacyPolicy /></PageWrapper>} />
      <Route path="/terms-and-conditions" element={<PageWrapper><TermsAndConditions /></PageWrapper>} />
      <Route path="/dashboard" element={<ProtectedRoute><PageWrapper><Dashboard /></PageWrapper></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><PageWrapper><Dashboard forcedMode="admin" /></PageWrapper></ProtectedRoute>} />
      <Route path="/admin-erp" element={<ProtectedRoute requiredRole="admin"><PageWrapper><Dashboard forcedMode="admin" /></PageWrapper></ProtectedRoute>} />
      <Route path="/finance/*" element={<ProtectedRoute requiredRole="finance"><PageWrapper><CompanyFinanceWorkspace /></PageWrapper></ProtectedRoute>} />
      <Route path="/join/:qrId" element={<PageWrapper><QrRegistration /></PageWrapper>} />
      <Route path="/join" element={<PageWrapper><QrRegistration /></PageWrapper>} />
      <Route path="/studentverify" element={<PageWrapper><StudentVerify /></PageWrapper>} />
      <Route path="/studentverify/:id" element={<PageWrapper><StudentVerify /></PageWrapper>} />
      <Route path="/verify" element={<PageWrapper><StudentVerify /></PageWrapper>} />
      <Route path="/verify/:id" element={<PageWrapper><StudentVerify /></PageWrapper>} />
      <Route path="/profile" element={<ProtectedRoute><PageWrapper><Profile /></PageWrapper></ProtectedRoute>} />
      <Route path="*" element={<PageWrapper><NotFound /></PageWrapper>} />
    </Routes>
  );
};

const AppShell = () => {
  const location = useLocation();
  const path = location.pathname;
  const isIsolatedPortal =
    path === '/login' ||
    path === '/dashboard' ||
    path.startsWith('/admin') ||
    path.startsWith('/finance') ||
    path.startsWith('/join') ||
    path === '/profile';

  return (
    <>
      <ScrollToTop />
      <RouteSeoInjector />
      {!isIsolatedPortal && (
        <Suspense fallback={null}>
          <Navigation />
        </Suspense>
      )}
      {!isIsolatedPortal && <BackToTop />}
      {!isIsolatedPortal && (
        <Suspense fallback={null}>
          <FloatingLetsTalk />
        </Suspense>
      )}

      {/* Suspense boundary for page routes */}
      <Suspense fallback={<LogoLoader size="fullscreen" />}>
        <AnimatedRoutes />
        {!isIsolatedPortal && (
          <>
            <PreFooterCTA />
            <Footer />
          </>
        )}
      </Suspense>

      {!isIsolatedPortal && (
        <Suspense fallback={null}>
          <CookieBanner />
        </Suspense>
      )}
    </>
  );
};

const App = () => {
  useEffect(() => {
    // Disable browser scroll restoration immediately on mount
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);

    // Automatically prefetch primary pages in idle time for zero-latency clicks
    initIdlePreload();

    // Remove protected finance cache immediately whenever session signs out or switches
    const clearFinanceCacheOnAuthChange = () => {
      queryClient.removeQueries({ queryKey: ['finance'] });
    };
    window.addEventListener('atideto_auth_change', clearFinanceCacheOnAuthChange);
    return () => {
      window.removeEventListener('atideto_auth_change', clearFinanceCacheOnAuthChange);
    };
  }, []);

  return (
    <HelmetProvider>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <ErrorBoundary>
              <BrowserRouter>
                <AppShell />
              </BrowserRouter>
            </ErrorBoundary>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </HelmetProvider>
  );
};

export default App;
