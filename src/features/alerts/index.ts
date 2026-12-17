import { registerFeature } from '@core/registry';
import { AlertBanner, type NearbyAlert, type NearbyAlertItem } from './AlertBanner';
import { getOrCreateAnonymousUserId, useLocationSharing } from './useLocationSharing';
import { useNearbyAlerts } from './useNearbyAlerts';

export function registerAlertsFeature() {
  registerFeature({
    id: 'alerts',
    label: 'Alerts',
    icon: '🔔',
    order: 40,
    routes: [],
  });
}

export { AlertBanner, getOrCreateAnonymousUserId, useLocationSharing, useNearbyAlerts };
export type { NearbyAlert, NearbyAlertItem };
