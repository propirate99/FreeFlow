import { getCategoryMeta } from '../../config/categories';
import type { Report } from '../../core/types';

export interface NearbyAlert {
  report: Report;
  distanceMeters: number;
}

interface AlertBannerProps {
  alert: NearbyAlert | null;
  hasActiveRoute: boolean;
  onReroute: () => void;
  onDismiss: () => void;
}

export function AlertBanner({
  alert,
  hasActiveRoute,
  onReroute,
  onDismiss,
}: AlertBannerProps) {
  if (!alert) return null;

  const meta = getCategoryMeta(alert.report.category);
  const distanceLabel =
    alert.distanceMeters < 1000
      ? `${Math.round(alert.distanceMeters)} m away`
      : `${(alert.distanceMeters / 1000).toFixed(1)} km away`;

  return (
    <div
      role="alert"
      className="glass-surface-elevated mx-auto mt-2 flex w-full items-center justify-between gap-3 rounded-2xl border-rose-300/80 px-3.5 py-2.5 shadow-xl"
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
            {alert.report.ai_description ?? 'Reported just now near your location'}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {hasActiveRoute ? (
          <button
            type="button"
            onClick={onReroute}
            className="spring-press rounded-full bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-sm"
          >
            Reroute
          </button>
        ) : null}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="glass-control flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-slate-700"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
