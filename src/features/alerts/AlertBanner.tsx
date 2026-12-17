import { getCategoryMeta } from '../../config/categories';
import { eventBus } from '../../core/eventBus';
import type { LatLng } from '../../core/types';
import type { NearbyAlert, NearbyAlertItem } from './useNearbyAlerts';

export type { NearbyAlert, NearbyAlertItem };

interface AlertBannerProps {
  alert?: NearbyAlert | null;
  alerts?: NearbyAlertItem[];
  userPosition?: LatLng | null;
  hasActiveRoute?: boolean;
  onReroute?: (alert?: NearbyAlertItem) => void;
  onDismiss: (id?: string) => void;
}

export function AlertBanner({
  alert,
  alerts = [],
  userPosition = null,
  hasActiveRoute = false,
  onReroute,
  onDismiss,
}: AlertBannerProps) {
  const normalizedList: NearbyAlertItem[] =
    alerts.length > 0
      ? alerts
      : alert
        ? [
            {
              id: alert.report.id,
              category: alert.report.category,
              severity: alert.report.severity,
              distance: alert.distanceMeters,
              lat: alert.report.lat,
              lng: alert.report.lng,
              ai_description: alert.report.ai_description,
              aheadMatch: false,
            },
          ]
        : [];

  if (normalizedList.length === 0) return null;

  const handleReroute = (item: NearbyAlertItem) => {
    if (userPosition) {
      const meta = getCategoryMeta(item.category);
      eventBus.emit('route:started', {
        origin: userPosition,
        dest: { lat: item.lat, lng: item.lng },
        label: meta.label,
      });
    }
    onReroute?.(item);
    onDismiss(item.id);
  };

  return (
    <div
      className="mx-auto mt-2 flex w-full flex-col gap-2"
      aria-live="polite"
    >
      {normalizedList.map((item) => {
        const meta = getCategoryMeta(item.category);
        const roundedMeters = Math.max(10, Math.round(item.distance / 10) * 10);
        const distanceLabel =
          item.distance < 1000
            ? item.aheadMatch
              ? `~${roundedMeters} m ahead`
              : `${Math.round(item.distance)} m away`
            : `${(item.distance / 1000).toFixed(1)} km away`;

        return (
          <div
            key={item.id}
            role="alert"
            className="glass-surface-elevated pointer-events-auto flex w-full items-center justify-between gap-3 rounded-2xl border-rose-300/80 px-3.5 py-2.5 shadow-xl"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm text-white"
                style={{ backgroundColor: meta.color }}
              >
                {meta.emoji}
              </span>
              <div className="min-w-0">
                <p className="text-primary-ink truncate text-xs font-bold">
                  New {meta.label} • {distanceLabel}
                </p>
                <p className="text-secondary-ink truncate text-[11px]">
                  {item.ai_description ?? `Severity ${item.severity}/5 reported nearby`}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {hasActiveRoute || alerts.length > 0 ? (
                <button
                  type="button"
                  onClick={() => handleReroute(item)}
                  className="spring-press rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm"
                >
                  Reroute
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label="Dismiss alert"
                className="glass-control flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-slate-700"
              >
                ✕
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
