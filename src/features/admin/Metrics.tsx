import { useMemo } from 'react';
import { getSlaHours } from '@config/priority';
import { isReportVerifiedDispatchable } from '../../core/reportStatus';
import type { Report } from '@core/types';

export interface DepartmentStat {
  department: string;
  count: number;
}

export interface ComputedMetrics {
  total: number;
  openCount: number;
  assignedCount: number;
  resolvedCount: number;
  slaBreaches: number;
  last24hCount: number;
  avgClearanceMs: number | null;
  avgClearanceFormatted: string;
  byDepartment: DepartmentStat[];
}

export function formatDurationMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '—';
  const totalMinutes = Math.round(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

export function computeMetrics(
  reports: readonly Report[],
  nowMs: number = Date.now(),
): ComputedMetrics {
  let openCount = 0;
  let assignedCount = 0;
  let resolvedCount = 0;
  let slaBreaches = 0;
  let last24hCount = 0;

  let clearanceSumMs = 0;
  let clearanceSamples = 0;

  const deptCounts = new Map<string, number>();
  const dayAgoMs = nowMs - 24 * 3_600_000;
  const verifiedReports = reports.filter(isReportVerifiedDispatchable);

  for (const r of verifiedReports) {
    if (r.status === 'open') openCount += 1;
    else if (r.status === 'assigned' || r.status === 'in_progress') assignedCount += 1;
    else if (r.status === 'resolved') resolvedCount += 1;

    const createdMs = Date.parse(r.created_at);
    if (Number.isFinite(createdMs)) {
      if (createdMs >= dayAgoMs) {
        last24hCount += 1;
      }

      if (r.status === 'open' || r.status === 'assigned' || r.status === 'in_progress') {
        const slaMs = getSlaHours(r.severity) * 3_600_000;
        if (nowMs - createdMs > slaMs) {
          slaBreaches += 1;
        }
      }

      if (r.status === 'resolved' && r.resolved_at) {
        const resolvedMs = Date.parse(r.resolved_at);
        if (Number.isFinite(resolvedMs) && resolvedMs >= createdMs) {
          clearanceSumMs += resolvedMs - createdMs;
          clearanceSamples += 1;
        }
      }
    }

    const dept = r.department?.trim() || 'Unassigned';
    deptCounts.set(dept, (deptCounts.get(dept) ?? 0) + 1);
  }

  const avgClearanceMs =
    clearanceSamples > 0 ? clearanceSumMs / clearanceSamples : null;

  const byDepartment: DepartmentStat[] = Array.from(deptCounts.entries())
    .map(([department, count]) => ({ department, count }))
    .sort((a, b) => b.count - a.count || a.department.localeCompare(b.department));

  return {
    total: verifiedReports.length,
    openCount,
    assignedCount,
    resolvedCount,
    slaBreaches,
    last24hCount,
    avgClearanceMs,
    avgClearanceFormatted: formatDurationMs(avgClearanceMs),
    byDepartment,
  };
}

export interface MetricsProps {
  reports: readonly Report[];
}

export function Metrics({ reports }: MetricsProps) {
  const stats = useMemo(() => computeMetrics(reports), [reports]);
  const maxDeptCount = stats.byDepartment[0]?.count ?? 1;

  if (reports.length === 0) {
    return (
      <div className="glass-surface rounded-3xl p-5 text-center text-sm text-secondary-ink">
        No civic reports yet. Metrics will appear once reports are submitted.
      </div>
    );
  }

  return (
    <section className="glass-surface space-y-4 rounded-[24px] p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-primary-ink text-xs font-semibold uppercase tracking-wider">
          Operations & Department Metrics
        </h2>
        <span className="glass-control text-secondary-ink rounded-full px-3 py-1 text-xs font-semibold">
          {stats.last24hCount} in last 24h
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="glass-control rounded-2xl p-3.5">
          <div className="text-secondary-ink text-xs font-medium">Avg Clearance</div>
          <div className="mt-1 text-xl font-bold text-indigo-700 tabular-nums">
            {stats.avgClearanceFormatted}
          </div>
        </div>

        <div className="glass-control rounded-2xl p-3.5">
          <div className="text-xs font-medium text-amber-800">SLA Breaches</div>
          <div className="mt-1 text-xl font-bold text-amber-700 tabular-nums">
            {stats.slaBreaches}
          </div>
        </div>

        <div className="glass-control col-span-2 rounded-2xl p-3.5 sm:col-span-1">
          <div className="text-secondary-ink text-xs font-medium">Open / Assigned / Resolved</div>
          <div className="text-primary-ink mt-1 text-xl font-bold tabular-nums">
            {stats.openCount} / {stats.assignedCount} / {stats.resolvedCount}
          </div>
        </div>
      </div>

      <div className="space-y-2 pt-1">
        <div className="text-secondary-ink text-xs font-semibold uppercase tracking-wider">
          Reports by Department
        </div>
        <div className="space-y-2.5">
          {stats.byDepartment.map(({ department, count }) => {
            const widthPct = Math.max(4, Math.round((count / maxDeptCount) * 100));
            return (
              <div key={department} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-primary-ink truncate font-medium">{department}</span>
                  <span className="text-secondary-ink font-semibold tabular-nums">{count}</span>
                </div>
                <div className="ff-admin-meter">
                  <i style={{ width: `${widthPct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Metrics;
