import { lazy, Suspense, type ReactNode } from 'react';
import { AuthProvider } from '@core/auth';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { CommandBarModal } from './components/CommandBarModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlassCardSkeleton } from './components/GlassSkeleton';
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

function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAuthenticated, user } = useApp();
  if (!isAuthenticated || user.role !== 'admin') {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  const { reports } = useAdminReports();
  const dynamicRoutes = getFeatures().flatMap((feature) => feature.routes);

  return (
    <AppShell>
      <Suspense fallback={<RouteLoadingFallback />}>
        <Routes>
          <Route path="/" element={<LiveMapScreen />} />
          <Route path="/map" element={<LiveMapScreen />} />
          <Route path="/routes" element={<LiveMapScreen />} />
          <Route path="/freeflow" element={<LiveMapScreen />} />
          <Route path="/home" element={<HomeDashboard />} />
          <Route path="/user" element={<HomeDashboard />} />
          <Route path="/report" element={<ReportScreen />} />
          <Route path="/freeflow/report" element={<ReportScreen />} />
          <Route
            path="/admin"
            element={
              <RequireAdmin>
                <Dashboard />
              </RequireAdmin>
            }
          />
          <Route
            path="/freeflow/admin"
            element={
              <RequireAdmin>
                <Dashboard />
              </RequireAdmin>
            }
          />
          <Route path="/offers" element={<BusinessPortalScreen />} />
          <Route path="/activity" element={<ActivityScreen />} />
          <Route path="/settings" element={<SettingsScreen />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/login" element={<LoginScreen />} />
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
        <AuthProvider>
          <AppProvider>
            <AppRoutes />
          </AppProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
