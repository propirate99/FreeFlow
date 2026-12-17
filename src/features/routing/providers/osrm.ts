import { haversineDistanceMeters } from '../../../core/geo';
import type { LatLng, RouteCandidate, RouteOption } from '../../../core/types';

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

export async function fetchOsrmRoutes(
  origin: LatLng,
  destination: LatLng,
): Promise<RouteOption[]> {
  const baseUrl =
    import.meta.env.VITE_OSRM_BASE_URL ?? 'https://router.project-osrm.org';
  // OSRM requires longitude first: {lng},{lat};{lng},{lat}
  const url = `${baseUrl}/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?alternatives=3&overview=full&geometries=geojson`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`OSRM routing request failed (${response.status})`);
  }

  const data = (await response.json()) as OsrmApiResponse;
  if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
    throw new Error(data.message ?? 'No drivable route found.');
  }

  return data.routes.map((route, index) => ({
    id: `osrm-${index}-${Date.now()}`,
    distance: route.distance,
    duration: route.duration,
    summary: route.legs?.[0]?.summary,
    geometry: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
  }));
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
