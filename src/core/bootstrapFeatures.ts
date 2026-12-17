import { FEATURE_FLAGS } from '../config/features';
import { registerAdminFeature } from '../features/admin';
import { registerAdsFeature } from '../features/ads';
import { registerAlertsFeature } from '../features/alerts';
import { registerCleanlinessFeature } from '../features/cleanliness';
import { registerExampleFeature } from '../features/example';
import { registerMapFeature } from '../features/map';
import { registerReportFeature } from '../features/report';
import { registerRoutingFeature } from '../features/routing';

let bootstrapped = false;

export function bootstrapFeatures(): void {
  if (bootstrapped) return;
  bootstrapped = true;

  if (FEATURE_FLAGS.enableRealtimeMap) registerMapFeature();
  if (FEATURE_FLAGS.enableCameraOnlyReport) registerReportFeature();
  if (FEATURE_FLAGS.enableRouting) registerRoutingFeature();
  if (FEATURE_FLAGS.enableNearbyAlerts) registerAlertsFeature();
  if (FEATURE_FLAGS.enableShopOffers) registerAdsFeature();
  if (FEATURE_FLAGS.enableCleanRouteTag) registerCleanlinessFeature();
  if (FEATURE_FLAGS.enableAdminDashboard) registerAdminFeature();
  if (FEATURE_FLAGS.example) registerExampleFeature();
}
