export const PRIORITY_CONFIG = {
  clusterRadiusMeters: 100,
  clusterWindowHours: 2,
  maxGpsAccuracyMeters: 100,
  alertRadiusMeters: 1000,
  routeBlockageProximityMeters: 50,
  hospitalMultiplier: 1.5,
  defaultRoadFactor: 1.0,
  emergencyBlockageMultiplier: 3.0,
  standardDelayPerSeveritySec: 90,
  slaHoursBySeverity: {
    1: 48,
    2: 24,
    3: 12,
    4: 4,
    5: 1,
  } as Record<number, number>,
} as const;

export interface PriorityInput {
  severity: number;
  clusterCount: number;
  roadFactor?: number;
  nearHospital?: boolean;
}

/**
 * Computes report priority:
 * priority = severity * (1 + cluster_count) * road_factor * (1.5 if near hospital)
 */
export function computePriorityScore({
  severity,
  clusterCount,
  roadFactor = PRIORITY_CONFIG.defaultRoadFactor,
  nearHospital = false,
}: PriorityInput): number {
  const safeSeverity = Math.max(1, Math.min(5, severity));
  const safeCluster = Math.max(0, clusterCount);
  const hospitalFactor = nearHospital ? PRIORITY_CONFIG.hospitalMultiplier : 1;
  return Number(
    (safeSeverity * (1 + safeCluster) * roadFactor * hospitalFactor).toFixed(2),
  );
}

export const SLA_HOURS: Record<number, number> = {
  5: 2,
  4: 6,
  3: 12,
  2: 24,
  1: 48,
};

export function getSlaHours(severity: number): number {
  return SLA_HOURS[severity] ?? 48;
}
