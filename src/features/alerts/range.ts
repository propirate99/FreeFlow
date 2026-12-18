export function alertRadiusM(speedMps: number, severity: number): number {
  const look = Math.min(3000, Math.max(500, speedMps * 90));
  return Math.round(severity >= 4 ? look * 1.5 : look);
}

const toRad = (d: number): number => (d * Math.PI) / 180;

export function bearing(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) *
      Math.cos(toRad(b.lat)) *
      Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function isAhead(
  user: { lat: number; lng: number; heading?: number | null },
  rep: { lat: number; lng: number },
  tol = 60,
): boolean {
  if (user.heading == null || Number.isNaN(user.heading)) return true;
  const diff = Math.abs(((bearing(user, rep) - user.heading + 540) % 360) - 180);
  return diff <= tol;
}
