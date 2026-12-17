import { PRIORITY_CONFIG } from "@config/priority";
import { distanceToPolylineMeters } from "@core/geo";
import type { CivicReport, RouteCandidate, ScoredRoute } from "@core/types";

export interface ScoreRoutesOptions {
  emergencyMode?: boolean;
  proximityMeters?: number;
}

/**
 * Evaluates OSRM route alternatives against active road blockages and cleanliness hotspots.
 * Lower totalCostSec wins; emergencyMode increases blockage avoidance penalty.
 */
export function scoreRoutes(
  candidates: RouteCandidate[],
  reports: CivicReport[],
  options: ScoreRoutesOptions = {},
): ScoredRoute[] {
  const emergencyMode = options.emergencyMode ?? false;
  const proximityMeters =
    options.proximityMeters ?? PRIORITY_CONFIG.routeBlockageProximityMeters;
  const activeReports = reports.filter(
    (r) => r.is_real && r.status !== "resolved" && r.status !== "rejected",
  );

  const scored: ScoredRoute[] = candidates.map((candidate) => {
    let blockagesHit = 0;
    let cleanlinessHit = 0;
    let penaltySec = 0;

    for (const report of activeReports) {
      const dist = distanceToPolylineMeters(
        { lat: report.lat, lng: report.lng },
        candidate.coordinates,
      );
      if (dist <= proximityMeters) {
        if (report.type === "blockage") {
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
