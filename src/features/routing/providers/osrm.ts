import type { LatLng, RouteCandidate } from "@core/types";

export interface RoutingProvider {
  getAlternatives(origin: LatLng, destination: LatLng): Promise<RouteCandidate[]>;
}

let lastOsrmRequestAt = 0;

function savedDemoRoutes(origin: LatLng, destination: LatLng): RouteCandidate[] {
  const midLat = (origin.lat + destination.lat) / 2;
  const midLng = (origin.lng + destination.lng) / 2;

  return [
    {
      id: "saved-direct",
      summary: "Direct route (demo fallback)",
      durationSec: 420,
      distanceMeters: 2400,
      coordinates: [origin, { lat: midLat, lng: midLng }, destination],
    },
    {
      id: "saved-detour",
      summary: "Bypass avenue (demo fallback)",
      durationSec: 480,
      distanceMeters: 2900,
      coordinates: [
        origin,
        { lat: midLat + 0.004, lng: midLng + 0.004 },
        destination,
      ],
    },
  ];
}

export class OsrmRoutingProvider implements RoutingProvider {
  async getAlternatives(origin: LatLng, destination: LatLng): Promise<RouteCandidate[]> {
    const baseUrl =
      import.meta.env.VITE_OSRM_BASE_URL ?? "https://router.project-osrm.org";

    // Throttle public OSRM server to ~1 req/sec
    const waitMs = Math.max(0, 1050 - (Date.now() - lastOsrmRequestAt));
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
    lastOsrmRequestAt = Date.now();

    try {
      const coords = `${origin.lng},${origin.lat};${destination.lng},${destination.lat}`;
      const url = `${baseUrl}/route/v1/driving/${coords}?alternatives=3&overview=full&geometries=geojson`;
      const res = await fetch(url);
      if (!res.ok) return savedDemoRoutes(origin, destination);

      const data = (await res.json()) as {
        routes?: Array<{
          duration: number;
          distance: number;
          geometry?: { coordinates: [number, number][] };
          legs?: Array<{ summary?: string }>;
        }>;
      };

      const routes = data.routes ?? [];
      if (routes.length === 0) return savedDemoRoutes(origin, destination);

      return routes.slice(0, 3).map((r, index) => ({
        id: `osrm-${index + 1}`,
        summary: r.legs?.[0]?.summary || `Route Option ${index + 1}`,
        durationSec: r.duration,
        distanceMeters: r.distance,
        coordinates: (r.geometry?.coordinates ?? []).map(([lng, lat]) => ({
          lat,
          lng,
        })),
      }));
    } catch {
      return savedDemoRoutes(origin, destination);
    }
  }
}
