import { useMemo } from 'react';
import { minDistanceToPolyline } from '@core/geo';
import { isReportVerifiedActive } from '@core/reportStatus';
import type { Report, ScoredRoute, ScoredTupleRoute } from '@core/types';

const CLEANLINESS_RADIUS_M = 50;

export type CleanRouteInput = ScoredRoute | ScoredTupleRoute;

/**
 * Pure helper: for each route, counts active 'cleanliness' reports within 50 m.
 * Returns a map of routeId -> wasteSpots.
 */
export function countWasteSpotsByRoute(
  routes: readonly CleanRouteInput[],
  reports: readonly Pick<
    Report,
    'lat' | 'lng' | 'status' | 'type' | 'ai_status' | 'is_real'
  >[],
  radiusM: number = CLEANLINESS_RADIUS_M,
): Record<string, number> {
  const activeCleanliness = reports.filter(
    (r) => isReportVerifiedActive(r) && r.type === 'cleanliness',
  );

  const counts: Record<string, number> = {};

  for (const route of routes) {
    let spots = 0;
    if (route.geometry.length > 0) {
      for (const report of activeCleanliness) {
        const dist = minDistanceToPolyline(
          { lat: report.lat, lng: report.lng },
          route.geometry,
        );
        if (dist <= radiusM) {
          spots += 1;
        }
      }
    }
    counts[route.id] = spots;
  }

  return counts;
}

export function getCleanestRouteIds(wasteMap: Record<string, number>): Set<string> {
  const entries = Object.entries(wasteMap);
  if (entries.length === 0) return new Set();

  let minSpots = Infinity;
  for (const [, count] of entries) {
    if (count < minSpots) minSpots = count;
  }

  return new Set(
    entries.filter(([, count]) => count === minSpots).map(([id]) => id),
  );
}

export interface CleanRouteBadgeProps {
  routeId: string;
  wasteSpots: number;
  isCleanest: boolean;
}

export function CleanRouteBadge({
  routeId,
  wasteSpots,
  isCleanest,
}: CleanRouteBadgeProps) {
  if (isCleanest) {
    return (
      <span
        data-route-id={routeId}
        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
      >
        Cleaner route
      </span>
    );
  }

  return (
    <span
      data-route-id={routeId}
      className="inline-flex items-center rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
    >
      {wasteSpots} {wasteSpots === 1 ? 'waste spot' : 'waste spots'}
    </span>
  );
}

export interface CleanRouteTagProps {
  isClean?: boolean;
  routes?: readonly CleanRouteInput[];
  reports?: readonly Pick<Report, 'lat' | 'lng' | 'status' | 'type'>[];
}

export function CleanRouteTag({
  isClean,
  routes,
  reports,
}: CleanRouteTagProps) {
  const wasteMap = useMemo(
    () => (routes && reports ? countWasteSpotsByRoute(routes, reports) : {}),
    [routes, reports],
  );
  const cleanestIds = useMemo(() => getCleanestRouteIds(wasteMap), [wasteMap]);

  if (routes && reports) {
    if (routes.length === 0) return null;
    return (
      <div className="flex flex-wrap gap-2">
        {routes.map((route) => (
          <div key={route.id} className="flex items-center gap-1.5 text-xs text-secondary-ink">
            <span className="font-medium">{route.id}:</span>
            <CleanRouteBadge
              routeId={route.id}
              wasteSpots={wasteMap[route.id] ?? 0}
              isCleanest={cleanestIds.has(route.id)}
            />
          </div>
        ))}
      </div>
    );
  }

  if (!isClean) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
      ✨ Cleaner Route (Zero active waste hotspots)
    </span>
  );
}

export default CleanRouteTag;
