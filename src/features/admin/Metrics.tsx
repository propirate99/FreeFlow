import type { Report } from '../../core/types';
import { isSlaBreached } from './ReportTable';

export function Metrics({ reports }: { reports: Report[] }) {
  const openCount = reports.filter((r) => r.status === 'open').length;
  const activeCount = reports.filter(
    (r) => r.status === 'assigned' || r.status === 'in_progress',
  ).length;
  const resolved = reports.filter((r) => r.status === 'resolved' && r.resolved_at);
  const slaBreaches = reports.filter(isSlaBreached).length;

  const avgMinutes =
    resolved.length === 0
      ? 0
      : Math.round(
          resolved.reduce((acc, r) => {
            const diff =
              new Date(r.resolved_at as string).getTime() -
              new Date(r.created_at).getTime();
            return acc + Math.max(0, diff / 60_000);
          }, 0) / resolved.length,
        );

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="glass-surface rounded-3xl px-4 py-3.5">
        <p className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">Open</p>
        <p className="mt-1 text-2xl font-bold text-rose-700">{openCount}</p>
      </div>
      <div className="glass-surface rounded-3xl px-4 py-3.5">
        <p className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">Active</p>
        <p className="mt-1 text-2xl font-bold text-sky-700">{activeCount}</p>
      </div>
      <div className="glass-surface rounded-3xl px-4 py-3.5">
        <p className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">Avg Clearance</p>
        <p className="mt-1 text-2xl font-bold text-indigo-700">{avgMinutes}m</p>
      </div>
      <div className="glass-surface rounded-3xl px-4 py-3.5">
        <p className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">SLA Breaches</p>
        <p className="mt-1 text-2xl font-bold text-amber-700">{slaBreaches}</p>
      </div>
    </div>
  );
}
