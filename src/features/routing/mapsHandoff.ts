import type { LatLng } from '../../core/types';

export type GoogleTravelMode = 'driving' | 'two-wheeler';
export type MapsPlatform = 'apple' | 'google';

export function detectPreferredMapsPlatform(userAgent?: string): MapsPlatform {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  if (/iPhone|iPad|iPod|Macintosh/i.test(ua)) {
    return 'apple';
  }
  return 'google';
}

export function isAppleDevice(userAgent?: string): boolean {
  return detectPreferredMapsPlatform(userAgent) === 'apple';
}

export function sampleWaypoints(
  geometry: readonly LatLng[],
  maxWaypoints = 3,
): LatLng[] {
  if (geometry.length <= 2 || maxWaypoints <= 0) return [];
  const interior = geometry.slice(1, -1);
  if (interior.length <= maxWaypoints) return [...interior];

  const sampled: LatLng[] = [];
  for (let i = 1; i <= maxWaypoints; i += 1) {
    const idx = Math.floor((i * interior.length) / (maxWaypoints + 1));
    sampled.push(interior[idx]);
  }
  return sampled;
}

export function buildGoogleMapsUrl(
  origin: LatLng,
  destination: LatLng,
  geometry: readonly LatLng[],
  travelMode: GoogleTravelMode = 'driving',
): string {
  const waypoints = sampleWaypoints(geometry, 3)
    .map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join('|');

  const params = new URLSearchParams({
    api: '1',
    origin: `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`,
    destination: `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`,
    travelmode: travelMode,
    dir_action: 'navigate',
  });
  if (waypoints) {
    params.set('waypoints', waypoints);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function buildAppleMapsUrl(
  origin: LatLng,
  destination: LatLng,
  geometry: readonly LatLng[],
): string {
  const waypoints = sampleWaypoints(geometry, 3);
  const stops = [...waypoints, destination]
    .map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join('+to:');

  return `https://maps.apple.com/?saddr=${origin.lat.toFixed(5)},${origin.lng.toFixed(
    5,
  )}&daddr=${stops}&dirflg=d`;
}
