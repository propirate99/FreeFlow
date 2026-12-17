import { FEATURE_FLAGS } from '@config/features';
import { AuthProvider } from '@core/auth';
import { registerAlertsFeature } from '@features/alerts';
import { registerAdsFeature } from '@features/ads';
import { registerCleanlinessFeature } from '@features/cleanliness';
import { LiveMapScreen, registerMapFeature } from '@features/map';
import { registerRoutingFeature } from '@features/routing';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { CommandBarModal } from './components/CommandBarModal';
import { AppProvider } from './core/AppContext';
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

function AppRoutes() {
  const { reports } = useAdminReports();

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<HomeDashboard />} />
        <Route path="/map" element={<LiveMapScreen />} />
        <Route path="/routes" element={<LiveMapScreen />} />
        <Route path="/report" element={<ReportScreen />} />
        <Route path="/admin" element={<Dashboard />} />
        <Route path="/activity" element={<ActivityScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="/login" element={<LoginScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <CommandBarModal reports={reports} />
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
