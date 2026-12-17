import type { Report, RoutingMode, ScoredRoute } from '../../core/types';
import {
  CleanRouteBadge,
  countWasteSpotsByRoute,
  getCleanestRouteIds,
} from '../cleanliness/CleanRouteTag';

interface RouteSummaryProps {
  routes: ScoredRoute[];
  reports?: Report[];
  mode: RoutingMode;
  destinationName: string;
  onToggleMode: (nextMode: RoutingMode) => void;
  onClearRoute: () => void;
}

export function RouteSummary({
  routes,
  reports = [],
  mode,
  destinationName,
  onToggleMode,
  onClearRoute,
}: RouteSummaryProps) {
  const bestRoute = routes.find((r) => r.isBest) ?? routes[0];
  if (!bestRoute) return null;

  const wasteMap = countWasteSpotsByRoute(routes, reports);
  const cleanestIds = getCleanestRouteIds(wasteMap);
  const bestWasteSpots = wasteMap[bestRoute.id] ?? 0;
  const cleanlinessCount = bestRoute.cleanlinessCount ?? bestWasteSpots;
  const bestIsCleanest = cleanestIds.has(bestRoute.id);

  const etaMinutes = Math.max(1, Math.round(bestRoute.duration / 60));
  const distanceKm = (bestRoute.distance / 1000).toFixed(1);

  const blockedAlternatives = routes.filter(
    (r) => !r.isBest && r.blockageCount > 0,
  );
  const blockagesAvoided = blockedAlternatives.reduce(
    (maxCount, r) => Math.max(maxCount, r.blockageCount),
    0,
  );

  const worstBlockedCost = blockedAlternatives.reduce(
    (maxCost, r) => Math.max(maxCost, r.cost),
    bestRoute.cost,
  );
  const savedMinutes = Math.max(
    0,
    Math.round((worstBlockedCost - bestRoute.cost) / 60),
  );

  return (
    <section
      aria-label="Route summary"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-xl px-3 pb-3"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="glass-surface-elevated rounded-[30px] p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-secondary-ink truncate text-[11px] font-semibold uppercase tracking-wider">
              To {destinationName}
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-primary-ink text-2xl font-bold tracking-tight">
                {etaMinutes} min
              </span>
              <span className="text-secondary-ink text-sm font-medium">
                • {distanceKm} km
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              role="switch"
              aria-checked={mode === 'emergency'}
              onClick={() =>
                onToggleMode(mode === 'emergency' ? 'normal' : 'emergency')
              }
              className={`spring-press rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                mode === 'emergency'
                  ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
                  : 'glass-control text-primary-ink'
              }`}
            >
              {mode === 'emergency' ? '🚨 Emergency ON' : 'Emergency Mode'}
            </button>

            <button
              type="button"
              onClick={onClearRoute}
              aria-label="Clear active route"
              className="glass-control flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-slate-800"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="glass-control mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-emerald-800">
            <span>
              {bestRoute.blockageCount === 0
                ? blockagesAvoided > 0
                  ? `Clear route saves ~${Math.max(1, savedMinutes)} min`
                  : 'Route clear of reported blockages'
                : `Lowest-cost route (${bestRoute.blockageCount} caution zone${
                    bestRoute.blockageCount > 1 ? 's' : ''
                  })`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                cleanlinessCount === 0
                  ? 'bg-emerald-500/15 text-emerald-800'
                  : 'bg-amber-500/15 text-amber-800'
              }`}
            >
              {cleanlinessCount === 0
                ? '✨ Cleaner Route'
                : `🌿 ${cleanlinessCount} cleanliness issue${
                    cleanlinessCount > 1 ? 's' : ''
                  } nearby`}
            </span>
            <CleanRouteBadge
              routeId={bestRoute.id}
              wasteSpots={bestWasteSpots}
              isCleanest={bestIsCleanest}
            />
            <span className="text-secondary-ink font-semibold">
              {blockagesAvoided} blockage{blockagesAvoided === 1 ? '' : 's'} avoided
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
