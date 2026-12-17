export const FEATURE_FLAGS = {
  // Fine-grained capability flags preserved for existing integrations
  enableCameraOnlyReport: true,
  enableRealtimeMap: true,
  enableRouting: true,
  enableEmergencyMode: true,
  enableNearbyAlerts: true,
  enableShopOffers: true,
  enableCleanRouteTag: true,
  enableAdminDashboard: true,
  useMockAIOnError: true,

  // Feature-module registry toggles
  report: true,
  map: true,
  routing: true,
  alerts: true,
  ads: true,
  cleanliness: true,
  admin: true,
  example: true,
} as const;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;
