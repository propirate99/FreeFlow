import { PrivacySafeImage } from '../../components/PrivacySafeImage';
import { getCategoryMeta } from '../../config/categories';
import type { Department, Report, ReportStatus } from '../../core/types';
import { AssignDropdown } from './AssignDropdown';
import { formatRelativeAge, isSlaBreached } from './ReportTable';

function formatTimestamp(iso: string | null): string {
  if (!iso) return 'Pending';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatClearanceDuration(createdIso: string, resolvedIso: string | null): string {
  if (!resolvedIso) return 'In progress';
  const diffMs = Math.max(
    0,
    new Date(resolvedIso).getTime() - new Date(createdIso).getTime(),
  );
  const mins = Math.round(diffMs / 60_000);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

function formatSlaCountdown(report: Report): { label: string; overdue: boolean } {
  if (report.status === 'resolved') return { label: 'Completed', overdue: false };
  const slaHours =
    report.severity >= 5
      ? 2
      : report.severity === 4
        ? 6
        : report.severity === 3
          ? 12
          : report.severity === 2
            ? 24
            : 48;
  const deadlineMs = report.sla_deadline || report.sla_due_at
    ? new Date((report.sla_deadline ?? report.sla_due_at) as string).getTime()
    : new Date(report.created_at).getTime() + slaHours * 3_600_000;
  const diffMs = deadlineMs - Date.now();
  if (diffMs <= 0) {
    const lateMins = Math.round(Math.abs(diffMs) / 60_000);
    return {
      label: lateMins >= 60 ? `Overdue ${Math.floor(lateMins / 60)}h ${lateMins % 60}m` : `Overdue ${lateMins}m`,
      overdue: true,
    };
  }
  const leftMins = Math.round(diffMs / 60_000);
  return {
    label: leftMins >= 60 ? `${Math.floor(leftMins / 60)}h ${leftMins % 60}m left` : `${leftMins}m left`,
    overdue: false,
  };
}

interface ReportDetailProps {
  report: Report;
  onAssign: (dept: Department) => void;
  onStatus?: (status: ReportStatus) => void;
  onOpenResolve: (report: Report) => void;
}

export function ReportDetail({
  report,
  onAssign,
  onStatus,
  onOpenResolve,
}: ReportDetailProps) {
  const meta = getCategoryMeta(report.category);
  const breached = isSlaBreached(report);
  const slaCountdown = formatSlaCountdown(report);
  const payoutInr = report.worker_payout_inr ?? 200 + Math.max(1, report.severity) * 150;
  const isPaid = report.status === 'resolved' || report.payout_status === 'paid';

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">
          Before / After Inspector
        </span>
        {breached ? (
          <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
            SLA Breach
          </span>
        ) : null}
      </div>

      {/* Before / After Photo Pair */}
      <div className={`grid gap-2 ${report.after_image_url ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <div>
          <span className="text-secondary-ink mb-1 block text-[10px] font-semibold uppercase">
            Before
          </span>
          <PrivacySafeImage
            report={report}
            allowRevealForAdmin
            className="h-36 w-full rounded-2xl border border-white/60 object-cover shadow-sm"
          />
        </div>
        {report.after_image_url ? (
          <div>
            <span className="mb-1 block text-[10px] font-semibold uppercase text-emerald-700">
              After Proof
            </span>
            <img
              src={report.after_image_url}
              alt={`${meta.label} after`}
              className="h-36 w-full rounded-2xl border border-emerald-300 object-cover shadow-sm"
            />
          </div>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-primary-ink text-base font-bold">
            {meta.emoji} {meta.label}
          </h2>
          <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-bold text-sky-800">
            Priority {Math.round(report.priority)}
          </span>
        </div>
        <p className="text-secondary-ink mt-1.5 text-xs leading-relaxed">
          {report.ai_description ?? 'No AI summary returned yet.'}
        </p>
      </div>

      {/* Telemetry & Lifecycle Timeline */}
      <div className="glass-control space-y-2 rounded-2xl p-3 text-xs">
        <div className="flex justify-between">
          <span className="text-secondary-ink">Cluster / Severity</span>
          <span className="text-primary-ink font-semibold">
            {report.cluster_count} reports • S{report.severity}/5
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Trust &amp; Lanes</span>
          <span className="text-primary-ink font-semibold">
            {Math.round((report.confidence ?? 0.5) * 100)}% AI •{' '}
            {(report.lanes_blocked ?? 'unknown').toUpperCase()}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Crowd Votes</span>
          <span className="text-primary-ink font-semibold">
            👍 {report.confirm_count ?? 0} still there • ✅ {report.deny_count ?? 0} cleared
          </span>
        </div>
        {report.resolution_source ? (
          <div className="flex justify-between">
            <span className="text-secondary-ink">Resolution Source</span>
            <span className="text-primary-ink font-semibold capitalize">
              {report.resolution_source}
            </span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span className="text-secondary-ink">Coordinates</span>
          <span className="text-primary-ink font-mono text-[11px]">
            {report.lat.toFixed(4)}, {report.lng.toFixed(4)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Created</span>
          <span className="text-primary-ink font-semibold">
            {formatTimestamp(report.created_at)} ({formatRelativeAge(report.created_at)} ago)
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Assigned</span>
          <span className="text-primary-ink font-semibold">
            {formatTimestamp(report.assigned_at)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Resolved</span>
          <span className="text-primary-ink font-semibold">
            {formatTimestamp(report.resolved_at)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">SLA Countdown</span>
          <span className={`font-bold ${slaCountdown.overdue ? 'text-rose-700' : 'text-sky-800'}`}>
            {slaCountdown.label}
          </span>
        </div>
        <div className="flex justify-between border-t border-white/40 pt-2">
          <span className="text-secondary-ink">Clearance Time</span>
          <span className="font-bold text-emerald-700">
            {formatClearanceDuration(report.created_at, report.resolved_at)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Worker Payout</span>
          <span className={`font-bold ${isPaid ? 'text-emerald-700' : 'text-amber-800'}`}>
            ₹{payoutInr} • {isPaid ? 'Paid' : 'Pending'}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-secondary-ink block text-[11px] font-semibold uppercase tracking-wider">
          Dispatch Department
        </label>
        <AssignDropdown value={report.department} onChange={onAssign} />
      </div>

      <div className="flex flex-col gap-2 pt-1">
        {onStatus && report.status !== 'in_progress' && report.status !== 'resolved' ? (
          <button
            type="button"
            onClick={() => onStatus('in_progress')}
            className="glass-control spring-press w-full rounded-full py-2.5 text-xs font-semibold text-sky-700"
          >
            Mark in progress
          </button>
        ) : null}

        {report.status !== 'resolved' ? (
          <button
            type="button"
            onClick={() => onOpenResolve(report)}
            className="spring-press w-full rounded-full bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-emerald-700"
          >
            Resolve with Proof…
          </button>
        ) : (
          <div className="rounded-full bg-emerald-500/15 py-2 text-center text-xs font-semibold text-emerald-800">
            Verified Cleared
          </div>
        )}
      </div>
    </div>
  );
}
