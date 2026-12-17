import type { LatLng } from './types';

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);

  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_METERS * c;
}

/**
 * Shortest distance in meters from a point to a line segment [start, end]
 * using a local tangent-plane projection around the point's latitude.
 */
export function pointToSegmentDistanceMeters(
  point: LatLng,
  start: LatLng,
  end: LatLng,
): number {
  const cosLat = Math.cos(toRadians(point.lat));
  const metersPerDegLat = 111_320;
  const metersPerDegLng = 111_320 * cosLat;

  const px = (point.lng - start.lng) * metersPerDegLng;
  const py = (point.lat - start.lat) * metersPerDegLat;

  const vx = (end.lng - start.lng) * metersPerDegLng;
  const vy = (end.lat - start.lat) * metersPerDegLat;

  const segLenSq = vx * vx + vy * vy;
  if (segLenSq === 0) {
    return Math.hypot(px, py);
  }

  const t = Math.max(0, Math.min(1, (px * vx + py * vy) / segLenSq));
  const projX = t * vx;
  const projY = t * vy;

  return Math.hypot(px - projX, py - projY);
}

export function pointToPolylineDistanceMeters(
  point: LatLng,
  polyline: readonly LatLng[],
): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) {
    return haversineDistanceMeters(point, polyline[0]);
  }

  let minDist = Infinity;
  for (let i = 0; i < polyline.length - 1; i += 1) {
    const dist = pointToSegmentDistanceMeters(point, polyline[i], polyline[i + 1]);
    if (dist < minDist) {
      minDist = dist;
    }
  }
  return minDist;
}

function toLatLngPoint(coord: LatLng | readonly [number, number]): LatLng {
  return Array.isArray(coord)
    ? { lat: coord[0], lng: coord[1] }
    : (coord as LatLng);
}

/**
 * Minimum distance in metres from point p to a polyline of either
 * LatLng objects or [lat, lng] coordinate tuples.
 */
export function minDistanceToPolyline(
  point: LatLng,
  coords: readonly (LatLng | readonly [number, number])[],
): number {
  if (coords.length === 0) return Infinity;
  if (coords.length === 1) {
    return haversineDistanceMeters(point, toLatLngPoint(coords[0]));
  }

  let minDist = Infinity;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const a = toLatLngPoint(coords[i]);
    const b = toLatLngPoint(coords[i + 1]);
    const dist = pointToSegmentDistanceMeters(point, a, b);
    if (dist < minDist) {
      minDist = dist;
    }
  }
  return minDist;
}

/** Prompt & legacy helper aliases preserved for all feature modules and tests */
export const haversine = haversineDistanceMeters;
export const distanceToSegment = pointToSegmentDistanceMeters;
export const distanceMeters = haversineDistanceMeters;
export const distancePointToSegmentMeters = pointToSegmentDistanceMeters;
export const distanceToPolylineMeters = pointToPolylineDistanceMeters;

export function bboxFromPoint(
  center: LatLng,
  radiusMeters: number,
): [number, number, number, number] {
  const latDelta = toDegrees(radiusMeters / EARTH_RADIUS_METERS);
  const lngDelta = toDegrees(
    radiusMeters / (EARTH_RADIUS_METERS * Math.max(0.1, Math.cos(toRadians(center.lat)))),
  );
  return [
    center.lng - lngDelta,
    center.lat - latDelta,
    center.lng + lngDelta,
    center.lat + latDelta,
  ];
}

export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLng = toRadians(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function angularDiffDegrees(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

export const computeBearingDegrees = bearingDegrees;

export function isWithinHeadingCone(
  userHeadingDeg: number,
  targetBearingDeg: number,
  toleranceDeg = 60,
): boolean {
  return angularDiffDegrees(userHeadingDeg, targetBearingDeg) <= toleranceDeg;
}
