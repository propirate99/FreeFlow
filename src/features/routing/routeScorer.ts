import { PRIORITY_CONFIG } from '@config/priority';
import { getCategoryMeta } from '../../config/categories';
import {
  distanceToPolylineMeters,
  minDistanceToPolyline,
  pointToPolylineDistanceMeters,
} from '../../core/geo';
import { isReportVerifiedActive } from '../../core/reportStatus';
import { reportWeight } from './reportWeight';
import type {
  CivicReport,
  LatLng,
  Report,
  RouteCandidate,
  RouteOption,
  RoutingMode,
  ScoredRoute,
  ScoredRouteCandidate,
  ScoredTupleRoute,
  TupleRouteOption,
} from '../../core/types';

export type { RoutingMode };

const BLOCKAGE_RADIUS_METERS = 50;
const BASE_PENALTY_PER_SEVERITY_S = 60;
const EMERGENCY_MULTIPLIER = 3;

export interface ScoreRoutesOptions {
  emergencyMode?: boolean;
  proximityMeters?: number;
}

interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function getBoundingBox(
  coords: readonly (LatLng | readonly [number, number])[],
  bufferMeters: number,
): BoundingBox | null {
  if (coords.length === 0) return null;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (let i = 0; i < coords.length; i += 1) {
    const pt = coords[i];
    const lat = Array.isArray(pt) ? pt[0] : (pt as LatLng).lat;
    const lng = Array.isArray(pt) ? pt[1] : (pt as LatLng).lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  const midLatRad = ((minLat + maxLat) / 2) * (Math.PI / 180);
  const latPad = bufferMeters / 111_320;
  const lngPad = bufferMeters / (111_320 * Math.max(0.1, Math.cos(midLatRad)));

  return {
    minLat: minLat - latPad,
    maxLat: maxLat + latPad,
    minLng: minLng - lngPad,
    maxLng: maxLng + lngPad,
  };
}

function isInBox(report: Pick<Report, 'lat' | 'lng'>, box: BoundingBox): boolean {
  return (
    report.lat >= box.minLat &&
    report.lat <= box.maxLat &&
    report.lng >= box.minLng &&
    report.lng <= box.maxLng
  );
}

function applyFastestSavings<
  T extends { duration: number; cost: number; blockageCount: number },
>(evaluated: T[]): (T & { isBlocked: boolean; timeSavedVsFastest: number; isBest: boolean })[] {
  let fastestBlockedCost: number | null = null;
  let fastestBlockedDuration = Infinity;

  for (const r of evaluated) {
    if (r.blockageCount > 0 && r.duration < fastestBlockedDuration) {
      fastestBlockedDuration = r.duration;
      fastestBlockedCost = r.cost;
    }
  }

  const enriched = evaluated.map((r) => ({
    ...r,
    isBlocked: r.blockageCount > 0,
    timeSavedVsFastest:
      fastestBlockedCost !== null ? Math.max(0, fastestBlockedCost - r.cost) : 0,
    isBest: false,
  }));

  enriched.sort((a, b) => a.cost - b.cost || a.duration - b.duration);

  if (enriched.length > 0) {
    enriched[0] = { ...enriched[0], isBest: true };
  }

  return enriched;
}

export function scoreRoutes(
  routes: readonly TupleRouteOption[],
  reports: readonly Pick<Report, 'id' | 'lat' | 'lng' | 'severity' | 'status'>[],
  mode?: RoutingMode,
): ScoredTupleRoute[];
export function scoreRoutes(
  routes: readonly RouteOption[],
  reports: readonly Report[],
  mode?: RoutingMode,
): ScoredRoute[];
export function scoreRoutes(
  candidates: RouteCandidate[],
  reports: CivicReport[],
  options?: ScoreRoutesOptions,
): ScoredRouteCandidate[];
export function scoreRoutes(
  routesOrCandidates:
    | readonly TupleRouteOption[]
    | readonly RouteOption[]
    | RouteCandidate[],
  reports:
    | readonly Pick<Report, 'id' | 'lat' | 'lng' | 'severity' | 'status'>[]
    | readonly Report[]
    | CivicReport[],
  modeOrOptions?: RoutingMode | ScoreRoutesOptions,
): ScoredTupleRoute[] | ScoredRoute[] | ScoredRouteCandidate[] {
  const isGeometryList =
    routesOrCandidates.length > 0
      ? 'geometry' in routesOrCandidates[0]
      : typeof modeOrOptions === 'string';

  if (isGeometryList) {
    const mode: RoutingMode = typeof modeOrOptions === 'string' ? modeOrOptions : 'normal';
    const emergencyMultiplier = mode === 'emergency' ? EMERGENCY_MULTIPLIER : 1;
    const first = routesOrCandidates[0] as RouteOption | TupleRouteOption | undefined;
    const isTupleGeometry = Boolean(
      first && first.geometry.length > 0 && Array.isArray(first.geometry[0]),
    );

    if (isTupleGeometry) {
      const tupleRoutes = routesOrCandidates as readonly TupleRouteOption[];
      const tupleReports = (
        reports as readonly Pick<
          Report,
          'id' | 'lat' | 'lng' | 'severity' | 'status' | 'ai_status' | 'is_real'
        >[]
      ).filter(isReportVerifiedActive);

      const evaluated = tupleRoutes.map((route) => {
        const box = getBoundingBox(route.geometry, BLOCKAGE_RADIUS_METERS * 2);
        const blockedReports: string[] = [];
        let penalty = 0;

        if (box) {
          for (let i = 0; i < tupleReports.length; i += 1) {
            const report = tupleReports[i];
            if (!isInBox(report, box)) continue;
            const dist = minDistanceToPolyline(
              { lat: report.lat, lng: report.lng },
              route.geometry,
            );
            if (dist <= BLOCKAGE_RADIUS_METERS) {
              blockedReports.push(report.id);
              penalty += report.severity * BASE_PENALTY_PER_SEVERITY_S * emergencyMultiplier;
            }
          }
        }

        return {
          ...route,
          blockageCount: blockedReports.length,
          blockingReportIds: blockedReports,
          blockedReports,
          penalty,
          cost: route.duration + penalty,
        };
      });

      return applyFastestSavings(evaluated);
    }

    const routes = routesOrCandidates as readonly RouteOption[];
    const typedReports = (reports as readonly Report[]).filter(
      isReportVerifiedActive,
    );

    const evaluated = routes.map((route) => {
      const box = getBoundingBox(route.geometry, BLOCKAGE_RADIUS_METERS * 2);
      const blockingReports: Report[] = [];
      let cleanlinessCount = 0;

      if (box) {
        for (const report of typedReports) {
          if (!isInBox(report, box)) continue;
          const dist = pointToPolylineDistanceMeters(
            { lat: report.lat, lng: report.lng },
            route.geometry,
          );
          if (dist <= BLOCKAGE_RADIUS_METERS) {
            if (report.type === 'cleanliness') {
              cleanlinessCount += 1;
            }
            if (report.type === 'blockage' || report.road_blocked === true) {
              blockingReports.push(report);
            }
          }
        }
      }

      const weighted = blockingReports
        .map((report) => {
          const weight = reportWeight(report);
          const hasTrustMetadata =
            report.lanes_blocked !== undefined ||
            report.confidence !== undefined ||
            report.verified !== undefined ||
            report.deny_count !== undefined;
          return {
            report,
            weight,
            effectiveScale: hasTrustMetadata ? weight : 1,
          };
        })
        .filter((entry) => entry.weight > 0.15);

      const severityWeight = weighted.reduce((sum, entry) => {
        const catWeight = getCategoryMeta(entry.report.category).weight;
        return (
          sum +
          catWeight * Math.max(1, entry.report.severity) * 45 * entry.effectiveScale
        );
      }, 0);

      const blockageCount = weighted.length;
      const penalty = blockageCount > 0 ? severityWeight * emergencyMultiplier : 0;
      const ids = weighted.map((entry) => entry.report.id);

      return {
        ...route,
        blockageCount,
        cleanlinessCount,
        blockingReportIds: ids,
        blockedReports: ids,
        penalty,
        cost: route.duration + penalty,
      };
    });

    return applyFastestSavings(evaluated);
  }

  const candidates = routesOrCandidates as RouteCandidate[];
  const civicReports = reports as CivicReport[];
  const opts: ScoreRoutesOptions =
    typeof modeOrOptions === 'object' && modeOrOptions !== null ? modeOrOptions : {};
  const emergencyMode = opts.emergencyMode ?? false;
  const proximityMeters =
    opts.proximityMeters ?? PRIORITY_CONFIG.routeBlockageProximityMeters;
  const activeReports = civicReports.filter(
    (r) => r.is_real && r.status !== 'resolved' && r.status !== 'rejected',
  );

  const scored: ScoredRouteCandidate[] = candidates.map((candidate) => {
    let blockagesHit = 0;
    let cleanlinessHit = 0;
    let penaltySec = 0;

    for (const report of activeReports) {
      const dist = distanceToPolylineMeters(
        { lat: report.lat, lng: report.lng },
        candidate.coordinates,
      );
      if (dist <= proximityMeters) {
        if (report.type === 'blockage') {
          blockagesHit += 1;
          const multiplier = emergencyMode
            ? PRIORITY_CONFIG.emergencyBlockageMultiplier
            : 1;
          penaltySec +=
            report.severity *
            PRIORITY_CONFIG.standardDelayPerSeveritySec *
            multiplier;
        } else {
          cleanlinessHit += 1;
        }
      }
    }

    return {
      ...candidate,
      blockagesHit,
      cleanlinessHit,
      penaltySec: Math.round(penaltySec),
      totalCostSec: Math.round(candidate.durationSec + penaltySec),
      isRecommended: false,
      isCleanerRoute: blockagesHit === 0 && cleanlinessHit === 0,
    };
  });

  if (scored.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < scored.length; i += 1) {
      if (scored[i].totalCostSec < scored[bestIdx].totalCostSec) {
        bestIdx = i;
      }
    }
    scored[bestIdx].isRecommended = true;
  }

  return scored;
}

export function pickBest<T extends ScoredRoute | ScoredTupleRoute>(
  scored: readonly T[],
): T | null {
  return scored.length > 0 ? scored[0] : null;
}

export function pickEmergency(
  routes: readonly TupleRouteOption[],
  reports: readonly Pick<Report, 'id' | 'lat' | 'lng' | 'severity' | 'status'>[],
): ScoredTupleRoute | null;
export function pickEmergency(
  routes: readonly RouteOption[],
  reports: readonly Report[],
): ScoredRoute | null;
export function pickEmergency(
  routes: readonly TupleRouteOption[] | readonly RouteOption[],
  reports:
    | readonly Pick<Report, 'id' | 'lat' | 'lng' | 'severity' | 'status'>[]
    | readonly Report[],
): ScoredTupleRoute | ScoredRoute | null {
  const first = routes[0];
  if (first && first.geometry.length > 0 && Array.isArray(first.geometry[0])) {
    return pickBest(
      scoreRoutes(
        routes as readonly TupleRouteOption[],
        reports as readonly Pick<Report, 'id' | 'lat' | 'lng' | 'severity' | 'status'>[],
        'emergency',
      ),
    );
  }
  return pickBest(scoreRoutes(routes as readonly RouteOption[], reports as readonly Report[], 'emergency'));
}
