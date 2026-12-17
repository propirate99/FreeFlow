import { haversineDistanceMeters } from '../../../core/geo';
import type {
  LatLng,
  RouteCandidate,
  RouteOption,
  TupleRouteOption,
} from '../../../core/types';

export type OsrmErrorCode =
  | 'HTTP_ERROR'
  | 'NO_ROUTES'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE';

export class OsrmRoutingError extends Error {
  readonly code: OsrmErrorCode;
  readonly status?: number;

  constructor(code: OsrmErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'OsrmRoutingError';
    this.code = code;
    this.status = status;
  }
}

interface OsrmGeometry {
  type: 'LineString';
  coordinates: [number, number][]; // [lng, lat]
}

interface OsrmRouteRaw {
  distance: number;
  duration: number;
  geometry: OsrmGeometry;
  legs?: { summary?: string }[];
}

interface OsrmApiResponse {
  code: string;
  routes?: OsrmRouteRaw[];
  message?: string;
}

interface CacheEntry {
  routes: RouteOption[];
  expiresAt: number;
}

const CACHE_TTL_MS = 60_000;
const MIN_REQUEST_INTERVAL_MS = 1_000;

const routeCache = new Map<string, CacheEntry>();
let lastNetworkRequestAt = 0;
let throttleChain: Promise<void> = Promise.resolve();

function buildCacheKey(origin: LatLng, dest: LatLng): string {
  return `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}->${dest.lat.toFixed(5)},${dest.lng.toFixed(5)}`;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function scheduleThrottled<T>(task: () => Promise<T>): Promise<T> {
  const previous = throttleChain;
  let release!: () => void;
  throttleChain = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;
  try {
    const elapsed = Date.now() - lastNetworkRequestAt;
    if (elapsed < MIN_REQUEST_INTERVAL_MS) {
      await wait(MIN_REQUEST_INTERVAL_MS - elapsed);
    }
    lastNetworkRequestAt = Date.now();
    return await task();
  } finally {
    release();
  }
}

export async function fetchOsrmRoutes(
  origin: LatLng,
  destination: LatLng,
): Promise<RouteOption[]> {
  const key = buildCacheKey(origin, destination);
  const now = Date.now();
  const cached = routeCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.routes;
  }

  const baseUrl =
    import.meta.env.VITE_OSRM_BASE_URL ?? 'https://router.project-osrm.org';
  // OSRM requires longitude first: {lng},{lat};{lng},{lat}
  const url = `${baseUrl}/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?alternatives=3&overview=full&geometries=geojson&steps=false`;

  const routes = await scheduleThrottled(async (): Promise<RouteOption[]> => {
    let response: Response;
    try {
      response = await fetch(url);
    } catch (err) {
      throw new OsrmRoutingError(
        'NETWORK_ERROR',
        err instanceof Error ? err.message : 'Network error calling OSRM',
      );
    }

    if (!response.ok) {
      throw new OsrmRoutingError(
        'HTTP_ERROR',
        `OSRM routing request failed (${response.status})`,
        response.status,
      );
    }

    let data: OsrmApiResponse;
    try {
      data = (await response.json()) as OsrmApiResponse;
    } catch {
      throw new OsrmRoutingError('INVALID_RESPONSE', 'OSRM returned invalid JSON.');
    }

    if (data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
      throw new OsrmRoutingError('NO_ROUTES', data.message ?? 'No drivable route found.');
    }

    const parsed: RouteOption[] = data.routes
      .filter((r) => Array.isArray(r.geometry?.coordinates) && r.geometry.coordinates.length > 0)
      .map((route, index) => ({
        id: `osrm-${index}-${Date.now()}`,
        distance: Number(route.distance ?? 0),
        duration: Number(route.duration ?? 0),
        summary: route.legs?.[0]?.summary,
        geometry: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
      }));

    if (parsed.length === 0) {
      throw new OsrmRoutingError('NO_ROUTES', 'OSRM returned empty geometries.');
    }

    return parsed;
  });

  routeCache.set(key, {
    routes,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return routes;
}

/**
 * Fetches driving routes + alternatives returning [lat, lng][] tuple geometries,
 * sharing the 60 s cache and 1 req/s rate throttle.
 */
export async function fetchRoutes(
  origin: LatLng,
  dest: LatLng,
): Promise<TupleRouteOption[]> {
  const routes = await fetchOsrmRoutes(origin, dest);
  return routes.map((r, index) => ({
    id: `osrm-route-${index}`,
    geometry: r.geometry.map((pt): [number, number] => [pt.lat, pt.lng]),
    duration: r.duration,
    distance: r.distance,
    summary: r.summary,
  }));
}

export function buildDemoFallbackRoutes(
  origin: LatLng,
  dest: LatLng,
): TupleRouteOption[] {
  return buildCachedDemoRoutes(origin, dest).map((r) => ({
    id: r.id,
    geometry: r.geometry.map((pt): [number, number] => [pt.lat, pt.lng]),
    duration: r.duration,
    distance: r.distance,
    summary: r.summary,
  }));
}

export function clearOsrmCache(): void {
  routeCache.clear();
}

/**
 * Deterministic cached demo routes used when OSRM is unreachable and no previous
 * route exists yet.
 */
export function buildCachedDemoRoutes(
  origin: LatLng,
  destination: LatLng,
): RouteOption[] {
  const directDist = Math.max(400, haversineDistanceMeters(origin, destination));
  const midLat = (origin.lat + destination.lat) / 2;
  const midLng = (origin.lng + destination.lng) / 2;

  const detourOffsetLat = 0.0045;
  const detourOffsetLng = -0.0045;

  const directRoute: RouteOption = {
    id: 'cached-demo-direct',
    distance: directDist * 1.15,
    duration: (directDist * 1.15) / 8.5,
    summary: 'Cached Direct Corridor',
    geometry: [
      origin,
      { lat: midLat, lng: midLng },
      destination,
    ],
  };

  const bypassRoute: RouteOption = {
    id: 'cached-demo-bypass',
    distance: directDist * 1.32,
    duration: (directDist * 1.32) / 9.2,
    summary: 'Cached Bypass Avenue',
    geometry: [
      origin,
      { lat: midLat + detourOffsetLat, lng: midLng + detourOffsetLng },
      destination,
    ],
  };

  return [directRoute, bypassRoute];
}

export interface RoutingProvider {
  getAlternatives(origin: LatLng, destination: LatLng): Promise<RouteCandidate[]>;
}

export class OsrmRoutingProvider implements RoutingProvider {
  async getAlternatives(origin: LatLng, destination: LatLng): Promise<RouteCandidate[]> {
    try {
      const options = await fetchOsrmRoutes(origin, destination);
      return options.map((opt) => ({
        id: opt.id,
        summary: opt.summary,
        durationSec: opt.duration,
        distanceMeters: opt.distance,
        coordinates: opt.geometry,
      }));
    } catch {
      return buildCachedDemoRoutes(origin, destination).map((opt) => ({
        id: opt.id,
        summary: opt.summary,
        durationSec: opt.duration,
        distanceMeters: opt.distance,
        coordinates: opt.geometry,
      }));
    }
  }
}
