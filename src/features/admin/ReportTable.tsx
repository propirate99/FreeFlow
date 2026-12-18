import { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState, TableRowSkeleton } from '../../components/GlassSkeleton';
import { FlowWorkspaceIcon } from '../../components/Icons';
import { PrivacySafeImage } from '../../components/PrivacySafeImage';
import { getCategoryMeta } from '../../config/categories';
import type { Department, Report, ReportStatus } from '../../core/types';
import { AssignDropdown } from './AssignDropdown';

type SortKey = 'priority' | 'severity' | 'cluster_count' | 'created_at' | 'status' | 'category';

export function isSlaBreached(report: Report): boolean {
  if (
    report.status === 'resolved' ||
    report.status === 'rejected' ||
    report.status === 'pending_ai'
  ) {
    return false;
  }
  const ageHours = (Date.now() - new Date(report.created_at).getTime()) / 3_600_000;
  if (report.severity >= 4 && ageHours > 2) return true;
  if (report.status === 'open' && ageHours > 4) return true;
  return ageHours > 12;
}

export function formatRelativeAge(iso: string): string {
  const diffMins = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (diffMins < 60) return `${diffMins}m`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h`;
  return `${Math.floor(diffHours / 24)}d`;
}

function StatusBadge({ status }: { status: ReportStatus }) {
  const styles: Record<ReportStatus, string> = {
    pending_ai: 'bg-violet-500/15 text-violet-800 border-violet-300/60',
    open: 'bg-rose-500/15 text-rose-700 border-rose-300/60',
    assigned: 'bg-amber-500/15 text-amber-800 border-amber-300/60',
    in_progress: 'bg-sky-500/15 text-sky-800 border-sky-300/60',
    resolved: 'bg-emerald-500/15 text-emerald-800 border-emerald-300/60',
    rejected: 'bg-slate-500/15 text-slate-600 border-slate-300/60',
  };
  const label = status === 'pending_ai' ? 'AI Pending' : status.replace('_', ' ');
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${styles[status]}`}
    >
      {label}
    </span>
  );
}

interface ReportTableProps {
  reports: Report[];
  loading: boolean;
  selectedReportId: string | null;
  onSelectReport: (id: string) => void;
  onAssignDepartment: (id: string, department: Department) => void;
  onUpdateStatus: (id: string, status: ReportStatus) => void;
  onOpenResolve?: (report: Report) => void;
  onResetFilters?: () => void;
}

export function ReportTable({
  reports,
  loading,
  selectedReportId,
  onSelectReport,
  onAssignDepartment,
  onUpdateStatus,
  onOpenResolve,
  onResetFilters,
}: ReportTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('priority');
  const [sortDesc, setSortDesc] = useState<boolean>(true);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

  useEffect(() => {
    if (selectedReportId && rowRefs.current[selectedReportId]) {
      rowRefs.current[selectedReportId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [selectedReportId]);

  const sortedReports = useMemo(() => {
    return [...reports].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'priority':
          cmp = a.priority - b.priority;
          break;
        case 'severity':
          cmp = a.severity - b.severity;
          break;
        case 'cluster_count':
          cmp = a.cluster_count - b.cluster_count;
          break;
        case 'created_at':
          cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status);
          break;
        case 'category':
          cmp = a.category.localeCompare(b.category);
          break;
      }
      return sortDesc ? -cmp : cmp;
    });
  }, [reports, sortKey, sortDesc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  if (loading) {
    return (
      <div className="glass-surface rounded-3xl">
        <TableRowSkeleton rows={6} />
      </div>
    );
  }

  if (sortedReports.length === 0) {
    return (
      <EmptyState
        icon={<FlowWorkspaceIcon className="h-7 w-7" />}
        title="No matching reports"
        description="Adjust your status, department, category, or 24-hour filter to inspect active city incidents."
        action={
          onResetFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="spring-press rounded-full bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md"
            >
              Reset all filters
            </button>
          ) : null
        }
      />
    );
  }

  const headerBtn = (label: string, key: SortKey) => {
    const active = sortKey === key;
    return (
      <button
        type="button"
        onClick={() => toggleSort(key)}
        className="inline-flex items-center gap-1 font-semibold hover:text-sky-700"
      >
        <span>{label}</span>
        {active ? <span>{sortDesc ? '↓' : '↑'}</span> : null}
      </button>
    );
  };

  return (
    <div className="glass-surface overflow-hidden rounded-3xl">
      <div className="max-h-[600px] overflow-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-white/50 bg-white/65 backdrop-blur-xl">
            <tr className="text-secondary-ink text-[11px] uppercase tracking-wider">
              <th className="px-4 py-3.5">Photo</th>
              <th className="px-3 py-3.5">{headerBtn('Category', 'category')}</th>
              <th className="px-3 py-3.5">{headerBtn('Severity', 'severity')}</th>
              <th className="px-3 py-3.5">{headerBtn('Priority', 'priority')}</th>
              <th className="px-3 py-3.5">Trust &amp; Votes</th>
              <th className="px-3 py-3.5">{headerBtn('Cluster', 'cluster_count')}</th>
              <th className="px-3 py-3.5">Department</th>
              <th className="px-3 py-3.5">{headerBtn('Status', 'status')}</th>
              <th className="px-3 py-3.5">Source</th>
              <th className="px-3 py-3.5">{headerBtn('Age', 'created_at')}</th>
              <th className="px-4 py-3.5">SLA & Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/35">
            {sortedReports.map((report) => {
              const meta = getCategoryMeta(report.category);
              const selected = report.id === selectedReportId;
              const breached = isSlaBreached(report);

              return (
                <tr
                  key={report.id}
                  ref={(el) => {
                    rowRefs.current[report.id] = el;
                  }}
                  onClick={() => onSelectReport(report.id)}
                  className={`cursor-pointer transition-colors ${
                    selected
                      ? 'bg-sky-500/15 ring-1 ring-inset ring-sky-500/40'
                      : 'hover:bg-white/40'
                  }`}
                >
                  <td className="px-4 py-3">
                    <PrivacySafeImage
                      report={report}
                      allowRevealForAdmin
                      className="h-11 w-14 rounded-xl border border-white/60 object-cover shadow-sm"
                    />
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <span className="text-base">{meta.emoji}</span>
                      <div>
                        <p className="text-primary-ink font-semibold">{meta.label}</p>
                        <p className="text-secondary-ink max-w-[160px] truncate text-[11px]">
                          {report.ai_description ?? report.type}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        report.severity >= 4
                          ? 'bg-rose-500/15 text-rose-700'
                          : report.severity === 3
                            ? 'bg-amber-500/15 text-amber-800'
                            : 'bg-slate-500/15 text-slate-700'
                      }`}
                    >
                      S{report.severity}/5
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <span className="text-primary-ink font-bold tabular-nums">
                      {Math.round(report.priority)}
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span
                        className={`inline-flex w-fit rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          report.verified || report.cluster_count >= 2
                            ? 'bg-emerald-500/15 text-emerald-800'
                            : 'bg-amber-500/15 text-amber-800'
                        }`}
                      >
                        {Math.round((report.confidence ?? 0.5) * 100)}%
                        {report.verified || report.cluster_count >= 2 ? ' ✓' : ''}
                      </span>
                      <span className="text-secondary-ink text-[10px] tabular-nums">
                        👍 {report.confirm_count ?? 0} / ✅ {report.deny_count ?? 0}
                      </span>
                    </div>
                  </td>

                  <td className="px-3 py-3">
                    <span className="glass-control inline-flex min-w-[28px] justify-center rounded-full px-2 py-0.5 text-[11px] font-bold text-slate-800">
                      {report.cluster_count}
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <AssignDropdown
                      value={report.department}
                      onChange={(dept) => onAssignDepartment(report.id, dept)}
                    />
                  </td>

                  <td className="px-3 py-3">
                    <StatusBadge status={report.status} />
                  </td>

                  <td className="px-3 py-3">
                    <span className="text-secondary-ink text-[11px] font-medium capitalize">
                      {report.resolution_source ?? (report.status === 'resolved' ? 'admin' : '—')}
                    </span>
                  </td>

                  <td className="px-3 py-3">
                    <span className="text-secondary-ink font-medium tabular-nums">
                      {formatRelativeAge(report.created_at)}
                    </span>
                  </td>

                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {breached ? (
                        <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          SLA Breach
                        </span>
                      ) : null}

                      {report.status !== 'in_progress' && report.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() => onUpdateStatus(report.id, 'in_progress')}
                          className="glass-control spring-press rounded-full px-2.5 py-1 text-[11px] font-semibold text-sky-700"
                        >
                          In progress
                        </button>
                      ) : null}

                      {report.status !== 'resolved' ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenResolve ? onOpenResolve(report) : onUpdateStatus(report.id, 'resolved')
                          }
                          className="spring-press rounded-full bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm hover:bg-emerald-700"
                        >
                          Resolve
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
