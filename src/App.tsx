import { AuthProvider } from '@core/auth';
import { LiveMapScreen } from '@features/map';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { CommandBarModal } from './components/CommandBarModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SplashScreen } from './components/SplashScreen';
import { AppProvider, useApp } from './core/AppContext';
import { bootstrapFeatures } from './core/bootstrapFeatures';
import { getFeatures } from './core/registry';
import type { AccountRole } from './core/types';
import { ActivityScreen } from './features/activity/ActivityScreen';
import { Dashboard } from './features/admin';
import { useAdminReports } from './features/admin/useAdminReports';
import { LoginScreen } from './features/auth/LoginScreen';
import { HomeDashboard } from './features/home/HomeDashboard';
import { ReportScreen } from './features/report';
import { SettingsScreen } from './features/settings/SettingsScreen';
import { BusinessPortalScreen } from './features/shops';

bootstrapFeatures();

function RootEntry() {
  const { isAuthenticated, user } = useApp();
  if (!isAuthenticated) {
    return <LoginScreen />;
  }
  return <Navigate to={user.role === 'admin' ? '/admin' : '/user'} replace />;
}

function RequireAuth({
  children,
  allowedRole,
}: {
  children: ReactNode;
  allowedRole?: AccountRole;
}) {
  const { isAuthenticated, user } = useApp();
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  if (allowedRole && user.role !== allowedRole) {
    return <Navigate to={user.role === 'admin' ? '/admin' : '/user'} replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  const { isAuthenticated } = useApp();
  const { reports } = useAdminReports();
  const dynamicRoutes = getFeatures().flatMap((feature) => feature.routes);

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<RootEntry />} />
        <Route path="/login" element={<LoginScreen />} />
        <Route
          path="/user"
          element={
            <RequireAuth>
              <HomeDashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/map"
          element={
            <RequireAuth>
              <LiveMapScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/routes"
          element={
            <RequireAuth>
              <LiveMapScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/report"
          element={
            <RequireAuth>
              <ReportScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth allowedRole="admin">
              <Dashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/freeflow"
          element={
            <RequireAuth>
              <LiveMapScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/freeflow/report"
          element={
            <RequireAuth>
              <ReportScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/freeflow/admin"
          element={
            <RequireAuth allowedRole="admin">
              <Dashboard />
            </RequireAuth>
          }
        />
        <Route
          path="/activity"
          element={
            <RequireAuth>
              <ActivityScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/offers"
          element={
            <RequireAuth>
              <BusinessPortalScreen />
            </RequireAuth>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireAuth>
              <SettingsScreen />
            </RequireAuth>
          }
        />
        {dynamicRoutes.map((routeDef) => (
          <Route
            key={routeDef.path}
            path={routeDef.path}
            element={<RequireAuth>{routeDef.element}</RequireAuth>}
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {isAuthenticated ? <CommandBarModal reports={reports} /> : null}
    </AppShell>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <SplashScreen />
      <BrowserRouter>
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
