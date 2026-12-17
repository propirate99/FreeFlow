import type { LatLng } from "./types";

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Haversine distance in meters between two WGS84 points. */
export function distanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Returns [minLng, minLat, maxLng, maxLat] bounding box around center for radiusMeters. */
export function bboxFromPoint(
  center: LatLng,
  radiusMeters: number,
): [number, number, number, number] {
  const latDelta = toDeg(radiusMeters / EARTH_RADIUS_M);
  const lngDelta = toDeg(
    radiusMeters / (EARTH_RADIUS_M * Math.max(0.1, Math.cos(toRad(center.lat)))),
  );
  return [
    center.lng - lngDelta,
    center.lat - latDelta,
    center.lng + lngDelta,
    center.lat + latDelta,
  ];
}

/** Forward azimuth bearing in degrees [0, 360) from point a to point b. */
export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function angularDiffDegrees(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/** Approximate shortest distance in meters from point p to segment [a, b] using local equirectangular projection. */
export function distancePointToSegmentMeters(p: LatLng, a: LatLng, b: LatLng): number {
  const refLatRad = toRad((a.lat + b.lat) / 2);
  const kx = EARTH_RADIUS_M * Math.cos(refLatRad) * (Math.PI / 180);
  const ky = EARTH_RADIUS_M * (Math.PI / 180);

  const ax = (a.lng - p.lng) * kx;
  const ay = (a.lat - p.lat) * ky;
  const bx = (b.lng - p.lng) * kx;
  const by = (b.lat - p.lat) * ky;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    return Math.hypot(ax, ay);
  }

  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(closestX, closestY);
}

/** Minimum distance in meters from a point to a polyline of coordinates. */
export function distanceToPolylineMeters(point: LatLng, line: LatLng[]): number {
  if (line.length === 0) return Number.POSITIVE_INFINITY;
  if (line.length === 1) return distanceMeters(point, line[0]);

  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < line.length - 1; i += 1) {
    const d = distancePointToSegmentMeters(point, line[i], line[i + 1]);
    if (d < min) min = d;
  }
  return min;
}
