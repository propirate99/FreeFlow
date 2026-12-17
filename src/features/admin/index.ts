import { registerFeature } from '@core/registry';
import { Dashboard } from './Dashboard';

export function registerAdminFeature() {
  registerFeature({
    id: 'admin',
    label: 'Admin',
    icon: '🏛️',
    order: 70,
    route: '/admin',
    Panel: Dashboard,
  });
}

export { Dashboard };
export { ClusterMap } from './ClusterMap';
export { ReportTable } from './ReportTable';
export { AssignDropdown } from './AssignDropdown';
export { Metrics } from './Metrics';
export { useAdminReports } from './useAdminReports';
