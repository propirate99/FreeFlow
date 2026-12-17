import type { NearbyAlert } from "./useNearbyAlerts";

export function AlertBanner({ alerts }: { alerts: NearbyAlert[] }) {
  if (alerts.length === 0) return null;

  const top = alerts[0];
  return (
    <div className="ff-alert-banner" role="alert">
      <strong>⚠️ {top.title}</strong> — {top.message}
    </div>
  );
}
