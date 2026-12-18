import { useMemo, useState } from 'react';
import type { LatLng, Report, RoutingMode, ScoredRoute } from '../../core/types';
import {
  ensureWebPushSubscribed,
  saveWatchedRoute,
} from '../alerts/webPush';
import {
  CleanRouteBadge,
  countWasteSpotsByRoute,
  getCleanestRouteIds,
} from '../cleanliness/CleanRouteTag';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  detectPreferredMapsPlatform,
  type GoogleTravelMode,
} from './mapsHandoff';

interface RouteSummaryProps {
  routes: ScoredRoute[];
  reports?: Report[];
  origin?: LatLng;
  destination?: LatLng | null;
  mode: RoutingMode;
  destinationName: string;
  watchingRoute?: boolean;
  onToggleMode: (nextMode: RoutingMode) => void;
  onWatchRoute?: (route: ScoredRoute) => void;
  onClearRoute: () => void;
}

export function RouteSummary({
  routes,
  reports = [],
  origin,
  destination,
  mode,
  destinationName,
  watchingRoute = false,
  onToggleMode,
  onWatchRoute,
  onClearRoute,
}: RouteSummaryProps) {
  const [travelMode, setTravelMode] = useState<GoogleTravelMode>('driving');
  const preferredPlatform = useMemo(() => detectPreferredMapsPlatform(), []);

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

  const resolvedOrigin = origin ?? bestRoute.geometry[0];
  const resolvedDest =
    destination ?? bestRoute.geometry[bestRoute.geometry.length - 1];
  const googleMapsHref =
    resolvedOrigin && resolvedDest
      ? buildGoogleMapsUrl(
          resolvedOrigin,
          resolvedDest,
          bestRoute.geometry,
          travelMode,
        )
      : null;
  const appleMapsHref =
    resolvedOrigin && resolvedDest
      ? buildAppleMapsUrl(resolvedOrigin, resolvedDest, bestRoute.geometry)
      : null;

  const handleCompanionMapsLaunch = () => {
    if (onWatchRoute) {
      onWatchRoute(bestRoute);
    } else {
      void saveWatchedRoute(bestRoute.geometry);
    }
    void ensureWebPushSubscribed(resolvedOrigin);
  };

  const googleBtn = googleMapsHref ? (
    <a
      key="gmaps"
      href={googleMapsHref}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleCompanionMapsLaunch}
      className={`spring-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
        preferredPlatform === 'google'
          ? 'bg-sky-600 text-white shadow-sm hover:bg-sky-700'
          : 'glass-control text-primary-ink hover:bg-white/65'
      }`}
    >
      <span>🗺️ Open in Google Maps</span>
    </a>
  ) : null;

  const appleBtn = appleMapsHref ? (
    <a
      key="amaps"
      href={appleMapsHref}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleCompanionMapsLaunch}
      className={`spring-press inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
        preferredPlatform === 'apple'
          ? 'bg-slate-900 text-white shadow-sm hover:bg-slate-800'
          : 'glass-control text-primary-ink hover:bg-white/65'
      }`}
    >
      <span>🧭 Open in Apple Maps</span>
    </a>
  ) : null;

  return (
    <section
      aria-label="Route summary"
      className="w-full"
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

        {/* Travel Mode Toggle + Companion Navigation Handoff + Route Watch */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div
            className="glass-control inline-flex items-center rounded-full p-0.5"
            role="group"
            aria-label="Google Maps travel mode"
          >
            {(
              [
                { id: 'driving', label: '🚗 Driving' },
                { id: 'two-wheeler', label: '🛵 2-Wheeler' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTravelMode(opt.id)}
                className={`min-h-[34px] rounded-full px-2.5 text-[11px] font-semibold transition ${
                  travelMode === opt.id
                    ? 'bg-white/90 text-slate-900 shadow-sm'
                    : 'text-secondary-ink hover:text-primary-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preferredPlatform === 'apple' ? (
            <>
              {appleBtn}
              {googleBtn}
            </>
          ) : (
            <>
              {googleBtn}
              {appleBtn}
            </>
          )}

          {onWatchRoute ? (
            <button
              type="button"
              onClick={() => onWatchRoute(bestRoute)}
              className={`spring-press ml-auto min-h-[44px] rounded-full px-3.5 py-2 text-xs font-bold transition ${
                watchingRoute
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'glass-control text-sky-700 hover:bg-white/65'
              }`}
            >
              {watchingRoute ? '👁 Watching Route (2h)' : '👁 Watch my route'}
            </button>
          ) : null}
        </div>
        <p className="text-secondary-ink mt-1.5 text-[10.5px]">
          For background push alerts on iPhone, add FreeFlow to your Home Screen and allow notifications.
        </p>
      </div>
    </section>
  );
}
