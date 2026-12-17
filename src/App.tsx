import { FEATURE_FLAGS } from '@config/features';
import { AuthProvider } from '@core/auth';
import { registerAlertsFeature } from '@features/alerts';
import { registerAdsFeature } from '@features/ads';
import { registerCleanlinessFeature } from '@features/cleanliness';
import { LiveMapScreen, registerMapFeature } from '@features/map';
import { registerRoutingFeature } from '@features/routing';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { CommandBarModal } from './components/CommandBarModal';
import { AppProvider, useApp } from './core/AppContext';
import type { AccountRole } from './core/types';
import { ActivityScreen } from './features/activity/ActivityScreen';
import { Dashboard, registerAdminFeature } from './features/admin';
import { useAdminReports } from './features/admin/useAdminReports';
import { LoginScreen } from './features/auth/LoginScreen';
import { HomeDashboard } from './features/home/HomeDashboard';
import { ReportScreen, registerReportFeature } from './features/report';
import { SettingsScreen } from './features/settings/SettingsScreen';

// Register modular features in the registry for compatibility with feature plugins
if (FEATURE_FLAGS.enableRealtimeMap) registerMapFeature();
if (FEATURE_FLAGS.enableCameraOnlyReport) registerReportFeature();
if (FEATURE_FLAGS.enableRouting) registerRoutingFeature();
if (FEATURE_FLAGS.enableNearbyAlerts) registerAlertsFeature();
if (FEATURE_FLAGS.enableShopOffers) registerAdsFeature();
if (FEATURE_FLAGS.enableCleanRouteTag) registerCleanlinessFeature();
if (FEATURE_FLAGS.enableAdminDashboard) registerAdminFeature();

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
          path="/activity"
          element={
            <RequireAuth>
              <ActivityScreen />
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {isAuthenticated ? <CommandBarModal reports={reports} /> : null}
    </AppShell>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppProvider>
          <AppRoutes />
        </AppProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
