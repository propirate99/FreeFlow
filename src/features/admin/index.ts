import { lazy } from 'react';
import { registerFeature } from '@core/registry';

const LazyDashboard = lazy(() =>
  import('./Dashboard').then((m) => ({ default: m.Dashboard })),
);

export function registerAdminFeature() {
  registerFeature({
    id: 'admin',
    label: 'Admin',
    icon: '🏛️',
    order: 70,
    route: '/admin',
    Panel: LazyDashboard,
  });
}

export { ClusterMap } from './ClusterMap';
export { ReportTable } from './ReportTable';
export { AssignDropdown } from './AssignDropdown';
export { Metrics } from './Metrics';
export { useAdminReports } from './useAdminReports';
