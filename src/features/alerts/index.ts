import { registerFeature } from '@core/registry';
import { AlertBanner, type NearbyAlert } from './AlertBanner';
import { useNearbyAlerts } from './useNearbyAlerts';

export function registerAlertsFeature() {
  registerFeature({
    id: 'alerts',
    label: 'Alerts',
    icon: '🔔',
    order: 40,
  });
}

export { AlertBanner, useNearbyAlerts };
export type { NearbyAlert };
