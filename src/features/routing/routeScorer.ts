import { PRIORITY_CONFIG } from '@config/priority';
import { getCategoryMeta } from '../../config/categories';
import { distanceToPolylineMeters, pointToPolylineDistanceMeters } from '../../core/geo';
import type {
  CivicReport,
  Report,
  RouteCandidate,
  RouteOption,
  RoutingMode,
  ScoredRoute,
  ScoredRouteCandidate,
} from '../../core/types';

const BLOCKAGE_RADIUS_METERS = 50;

export interface ScoreRoutesOptions {
  emergencyMode?: boolean;
  proximityMeters?: number;
}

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
  routesOrCandidates: readonly RouteOption[] | RouteCandidate[],
  reports: readonly Report[] | CivicReport[],
  modeOrOptions?: RoutingMode | ScoreRoutesOptions,
): ScoredRoute[] | ScoredRouteCandidate[] {
  const isRouteOptionList =
    routesOrCandidates.length > 0
      ? 'geometry' in routesOrCandidates[0]
      : typeof modeOrOptions === 'string';

  if (isRouteOptionList) {
    const mode: RoutingMode = typeof modeOrOptions === 'string' ? modeOrOptions : 'normal';
    const routes = routesOrCandidates as readonly RouteOption[];
    const typedReports = reports as readonly Report[];
    const activeReports = typedReports.filter((r) => r.status !== 'resolved');
    const emergencyMultiplier = mode === 'emergency' ? 3 : 1;

    const evaluated = routes.map((route) => {
      const blockingReports: Report[] = [];

      for (const report of activeReports) {
        const dist = pointToPolylineDistanceMeters(
          { lat: report.lat, lng: report.lng },
          route.geometry,
        );
        if (dist <= BLOCKAGE_RADIUS_METERS) {
          blockingReports.push(report);
        }
      }

      const severityWeight = blockingReports.reduce((sum, report) => {
        const catWeight = getCategoryMeta(report.category).weight;
        return sum + catWeight * Math.max(1, report.severity) * 45;
      }, 0);

      const blockageCount = blockingReports.length;
      const cost =
        route.duration +
        (blockageCount > 0 ? severityWeight * emergencyMultiplier : 0);

      return {
        ...route,
        blockageCount,
        blockingReportIds: blockingReports.map((r) => r.id),
        cost,
        isBest: false,
      };
    });

    evaluated.sort((a, b) => a.cost - b.cost);

    if (evaluated.length > 0) {
      evaluated[0] = { ...evaluated[0], isBest: true };
    }

    return evaluated;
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
