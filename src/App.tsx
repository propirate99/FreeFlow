import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { AppShell } from './components/AppShell';
import { CommandBarModal } from './components/CommandBarModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlassCardSkeleton } from './components/GlassSkeleton';
import { RequireAdminAuth, RequireUserAuth } from './components/ProtectedRoute';
import { SplashScreen } from './components/SplashScreen';
import { AppProvider, useApp } from './core/AppContext';
import { bootstrapFeatures } from './core/bootstrapFeatures';
import { getFeatures } from './core/registry';
import { useAdminReports } from './features/admin/useAdminReports';
import { LiveMapScreen } from './features/map/LiveMapScreen';
import { PrivacyConsentModal } from './features/privacy/PrivacyConsentModal';

const HomeDashboard = lazy(() =>
  import('./features/home/HomeDashboard').then((m) => ({ default: m.HomeDashboard })),
);
const ReportScreen = lazy(() =>
  import('./features/report/ReportScreen').then((m) => ({ default: m.ReportScreen })),
);
const Dashboard = lazy(() =>
  import('./features/admin/Dashboard').then((m) => ({ default: m.Dashboard })),
);
const BusinessPortalScreen = lazy(() =>
  import('./features/shops/BusinessPortalScreen').then((m) => ({
    default: m.BusinessPortalScreen,
  })),
);
const ActivityScreen = lazy(() =>
  import('./features/activity/ActivityScreen').then((m) => ({
    default: m.ActivityScreen,
  })),
);
const SettingsScreen = lazy(() =>
  import('./features/settings/SettingsScreen').then((m) => ({
    default: m.SettingsScreen,
  })),
);
const LoginScreen = lazy(() =>
  import('./features/auth/LoginScreen').then((m) => ({ default: m.LoginScreen })),
);
const PrivacyPage = lazy(() =>
  import('./features/privacy/PrivacyPage').then((m) => ({ default: m.PrivacyPage })),
);

bootstrapFeatures();

function RouteLoadingFallback() {
  return (
    <div className="p-4 pt-6">
      <GlassCardSkeleton count={3} />
    </div>
  );
}

function AppRoutes() {
  const { reports } = useAdminReports();
  const { user } = useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const dynamicRoutes = getFeatures().flatMap((feature) => feature.routes);

  // Bridge hash-style paths (#/login, #/admin, #/report) onto BrowserRouter cleanly
  useEffect(() => {
    if (location.hash.startsWith('#/')) {
      navigate(location.hash.slice(1), { replace: true });
    }
  }, [location.hash, navigate]);

  // Restore locked route destination (e.g. /report) after PKCE OAuth lands at root
  useEffect(() => {
    if (!user || location.pathname === '/login') return;
    try {
      const nextTarget = sessionStorage.getItem('freeflow_auth_next');
      if (nextTarget && nextTarget.startsWith('/') && !nextTarget.startsWith('//') && nextTarget !== '/login') {
        sessionStorage.removeItem('freeflow_auth_next');
        if (nextTarget !== `${location.pathname}${location.search}`) {
          navigate(nextTarget, { replace: true });
        }
      }
    } catch {
      // Ignore storage error
    }
  }, [user, location.pathname, location.search, navigate]);

  return (
    <AppShell>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          {/* Public without login: Live Map & Nearby Notifications */}
          <Route path="/" element={<LiveMapScreen />} />
          <Route path="/map" element={<LiveMapScreen />} />
          <Route path="/routes" element={<LiveMapScreen />} />
          <Route path="/freeflow" element={<LiveMapScreen />} />
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/privacy" element={<PrivacyPage />} />

          {/* Locked until real database user login */}
          <Route
            path="/report"
            element={
              <RequireUserAuth>
                <ReportScreen />
              </RequireUserAuth>
            }
          />
          <Route
            path="/freeflow/report"
            element={
              <RequireUserAuth>
                <ReportScreen />
              </RequireUserAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireUserAuth>
                <SettingsScreen />
              </RequireUserAuth>
            }
          />
          <Route
            path="/home"
            element={
              <RequireUserAuth>
                <HomeDashboard />
              </RequireUserAuth>
            }
          />
          <Route
            path="/user"
            element={
              <RequireUserAuth>
                <HomeDashboard />
              </RequireUserAuth>
            }
          />
          <Route
            path="/offers"
            element={
              <RequireUserAuth>
                <BusinessPortalScreen />
              </RequireUserAuth>
            }
          />
          <Route
            path="/activity"
            element={
              <RequireUserAuth>
                <ActivityScreen />
              </RequireUserAuth>
            }
          />

          {/* Timed Admin Demo ONLY (30-minute session) */}
          <Route
            path="/admin"
            element={
              <RequireAdminAuth>
                <Dashboard />
              </RequireAdminAuth>
            }
          />
          <Route
            path="/freeflow/admin"
            element={
              <RequireAdminAuth>
                <Dashboard />
              </RequireAdminAuth>
            }
          />

          {dynamicRoutes.map((routeDef) => (
            <Route key={routeDef.path} path={routeDef.path} element={routeDef.element} />
          ))}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <PrivacyConsentModal />
      <CommandBarModal reports={reports} />
    </AppShell>
  );
}

export function App() {
  const envBase =
    import.meta.env.BASE_URL === '/'
      ? '/'
      : import.meta.env.BASE_URL.replace(/\/+$/, '');
  const routerBasename =
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/FreeFlow') &&
    envBase === '/'
      ? '/FreeFlow'
      : envBase;

  return (
    <ErrorBoundary>
      <SplashScreen />
      <BrowserRouter basename={routerBasename}>
        <AppProvider>
          <AppRoutes />
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
