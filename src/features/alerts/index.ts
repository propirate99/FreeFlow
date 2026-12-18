import { registerFeature } from '@core/registry';
import { AlertBanner, type NearbyAlert, type NearbyAlertItem } from './AlertBanner';
import {
  pushSystemNotificationBar,
  requestNotificationBarPermission,
} from './systemNotification';
import { getOrCreateAnonymousUserId, useLocationSharing } from './useLocationSharing';
import { useNearbyAlerts } from './useNearbyAlerts';

import {
  ensureWebPushSubscribed,
  isIosSafariNotInstalled,
  saveWatchedRoute,
} from './webPush';

export function registerAlertsFeature() {
  registerFeature({
    id: 'alerts',
    label: 'Alerts',
    icon: '🔔',
    order: 40,
    routes: [],
  });
}

export {
  AlertBanner,
  ensureWebPushSubscribed,
  getOrCreateAnonymousUserId,
  isIosSafariNotInstalled,
  pushSystemNotificationBar,
  requestNotificationBarPermission,
  saveWatchedRoute,
  useLocationSharing,
  useNearbyAlerts,
};
export type { NearbyAlert, NearbyAlertItem };
