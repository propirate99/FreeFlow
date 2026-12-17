export const FEATURE_FLAGS = {
  enableCameraOnlyReport: true,
  enableRealtimeMap: true,
  enableRouting: true,
  enableEmergencyMode: true,
  enableNearbyAlerts: true,
  enableShopOffers: true,
  enableCleanRouteTag: true,
  enableAdminDashboard: true,
  useMockAIOnError: true,
} as const;

export type FeatureFlagKey = keyof typeof FEATURE_FLAGS;
