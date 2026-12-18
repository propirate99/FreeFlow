// NOTE (Auth): In production, enforce municipality admin role check via Supabase Auth JWT claims / RLS before mounting /admin.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { LogoutIcon, SearchIcon } from '../../components/Icons';
import { CATEGORIES, DEPARTMENTS, getCategoryMeta } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import { formatCountdownMmSs } from '../../core/formatDuration';
import { isReportVerifiedDispatchable } from '../../core/reportStatus';
import type { CategoryId, Department, Report, ReportStatus } from '../../core/types';
import { AdminOverviewPanel } from './AdminOverviewPanel';
import { ClusterMap } from './ClusterMap';
import { Metrics } from './Metrics';
import { ReportDetail } from './ReportDetail';
import { ReportTable, isSlaBreached } from './ReportTable';
import { ResolveModal } from './ResolveModal';
import { useAdminReports } from './useAdminReports';

type LayoutView = 'split' | 'table' | 'map';
type AdminSection = 'overview' | 'dispatch' | 'security';

export function Dashboard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { adminSecondsRemaining, endAdminDemo, pushToast, setCommandOpen } = useApp();
  const { reports, loading, error, refresh, assignDepartment, updateStatus, resolveOptimistic } =
    useAdminReports();

  const [resolveTarget, setResolveTarget] = useState<Report | null>(null);
  const rollbackRef = useRef<(() => void) | null>(null);

  const initialReportId = searchParams.get('report');
  const initialSectionParam = searchParams.get('section');
  const [adminSection, setAdminSection] = useState<AdminSection>(() => {
    if (initialReportId || initialSectionParam === 'dispatch') return 'dispatch';
    if (initialSectionParam === 'security') return 'security';
    return 'overview';
  });
  const [statusFilter, setStatusFilter] = useState<'all' | ReportStatus>('all');
  const [departmentFilter, setDepartmentFilter] = useState<'all' | 'unassigned' | Department>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryId>('all');
  const [last24hOnly, setLast24hOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [layoutView, setLayoutView] = useState<LayoutView>('split');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(initialReportId);

  useEffect(() => {
    const paramId = searchParams.get('report');
    const sectionParam = searchParams.get('section');
    if (paramId) {
      setSelectedReportId(paramId);
      setAdminSection('dispatch');
      setInspectorOpen(true);
    } else if (sectionParam === 'dispatch' || sectionParam === 'security' || sectionParam === 'overview') {
      setAdminSection(sectionParam);
    }
  }, [searchParams]);

  const pendingAiCount = useMemo(
    () => reports.filter((r) => r.status === 'pending_ai').length,
    [reports],
  );

  const verifiedReports = useMemo(
    () => reports.filter(isReportVerifiedDispatchable),
    [reports],
  );

  const metrics = useMemo(() => {
    const openCount = verifiedReports.filter((r) => r.status === 'open').length;
    const assignedCount = verifiedReports.filter(
      (r) => r.status === 'assigned' || r.status === 'in_progress',
    ).length;
    const resolvedList = verifiedReports.filter((r) => r.status === 'resolved' && r.resolved_at);
    const slaBreaches = verifiedReports.filter(isSlaBreached).length;

    let avgClearanceLabel = '—';
    if (resolvedList.length > 0) {
      const totalMs = resolvedList.reduce((acc, r) => {
        const diff =
          new Date(r.resolved_at as string).getTime() - new Date(r.created_at).getTime();
        return acc + Math.max(0, diff);
      }, 0);
      const avgMinutes = Math.round(totalMs / resolvedList.length / 60_000);
      if (avgMinutes < 60) {
        avgClearanceLabel = `${avgMinutes}m`;
      } else {
        avgClearanceLabel = `${(avgMinutes / 60).toFixed(1)}h`;
      }
    }

    let paidPayoutInr = 0;
    let pendingPayoutInr = 0;
    for (const r of verifiedReports) {
      const amt = r.worker_payout_inr ?? 200 + Math.max(1, r.severity) * 150;
      if (r.status === 'resolved' || r.payout_status === 'paid') {
        paidPayoutInr += amt;
      } else {
        pendingPayoutInr += amt;
      }
    }

    return {
      openCount,
      assignedCount,
      resolvedCount: resolvedList.length,
      avgClearanceLabel,
      slaBreaches,
      paidPayoutInr,
      pendingPayoutInr,
    };
  }, [verifiedReports]);

  const filteredReports = useMemo(() => {
    const cutoff = Date.now() - 24 * 3_600_000;
    const trimmed = searchQuery.trim().toLowerCase();

    return reports.filter((report) => {
      if (statusFilter === 'all') {
        if (!isReportVerifiedDispatchable(report)) return false;
      } else if (report.status !== statusFilter) {
        return false;
      }
      if (departmentFilter === 'unassigned' && report.department !== null) return false;
      if (
        departmentFilter !== 'all' &&
        departmentFilter !== 'unassigned' &&
        report.department !== departmentFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && report.category !== categoryFilter) return false;
      if (last24hOnly && new Date(report.created_at).getTime() < cutoff) return false;

      if (trimmed) {
        const meta = getCategoryMeta(report.category);
        const matches =
          meta.label.toLowerCase().includes(trimmed) ||
          (report.ai_description ?? '').toLowerCase().includes(trimmed) ||
          (report.department ?? '').toLowerCase().includes(trimmed) ||
          report.id.toLowerCase().includes(trimmed);
        if (!matches) return false;
      }

      return true;
    });
  }, [
    reports,
    statusFilter,
    departmentFilter,
    categoryFilter,
    last24hOnly,
    searchQuery,
  ]);

  const selectedReport = useMemo(
    () =>
      filteredReports.find((r) => r.id === selectedReportId) ??
      reports.find((r) => r.id === selectedReportId) ??
      filteredReports[0] ??
      null,
    [filteredReports, reports, selectedReportId],
  );

  const resetFilters = () => {
    setStatusFilter('all');
    setDepartmentFilter('all');
    setCategoryFilter('all');
    setLast24hOnly(false);
    setSearchQuery('');
  };

  const handleAssign = async (id: string, department: Department) => {
    const ok = await assignDepartment(id, department);
    if (ok) {
      pushToast(`Assigned to ${department}`, 'success');
    }
  };

  const handleStatusChange = async (id: string, status: ReportStatus) => {
    const ok = await updateStatus(id, status);
    if (ok) {
      pushToast(`Marked ${status.replace('_', ' ')}`, 'success');
    }
  };

  const handleEndDemo = () => {
    endAdminDemo();
    navigate('/login?tab=admin', { replace: true });
  };

  const handleShareWorkspace = async () => {
    const url = selectedReport
      ? `${window.location.origin}${import.meta.env.BASE_URL}admin?report=${encodeURIComponent(selectedReport.id)}`
      : window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      pushToast('Dispatch link copied to clipboard', 'success');
    } catch {
      pushToast('Copy link unavailable in this browser', 'info');
    }
  };

  return (
    <div className="space-y-4">
      {/* Floating Glass Workspace Header + Toolbar */}
      <header className="glass-surface flex flex-col justify-between gap-3 rounded-[28px] px-5 py-4 xl:flex-row xl:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-primary-ink text-xl font-bold tracking-tight sm:text-2xl">
              Municipal Admin Workspace
            </h1>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
              Live Sync
            </span>
            {pendingAiCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setAdminSection('dispatch');
                  setStatusFilter('pending_ai');
                }}
                className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-500/25"
              >
                ⏳ {pendingAiCount} Queued in AI
              </button>
            ) : null}
            <span className="glass-control rounded-full bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold text-amber-900 tabular-nums">
              Admin Demo • {formatCountdownMmSs(adminSecondsRemaining)} left
            </span>
          </div>
          <p className="text-secondary-ink mt-0.5 text-xs sm:text-sm">
            Analytics overview, clustered road-blockage telemetry, and crew dispatch
          </p>
        </div>

        {/* Floating Toolbar Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="glass-control inline-flex items-center rounded-full p-1"
            role="tablist"
            aria-label="Admin workspace sections"
          >
            {([
              { id: 'overview', label: 'Overview' },
              { id: 'dispatch', label: 'Dispatch & Map' },
              { id: 'security', label: 'Security & Usage' },
            ] as const).map((tab) => {
              const active = adminSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setAdminSection(tab.id)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-white/90 text-slate-900 shadow-sm'
                      : 'text-secondary-ink hover:text-primary-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="glass-control text-secondary-ink flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium"
          >
            <SearchIcon className="h-3.5 w-3.5" />
            <span>Search</span>
            <kbd className="rounded border border-white/60 px-1.5 text-[10px]">⌘K</kbd>
          </button>

          {adminSection === 'dispatch' ? (
            <>
              <div className="glass-control inline-flex items-center p-1" role="group" aria-label="Workspace layout">
                {(['split', 'table', 'map'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setLayoutView(mode)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                      layoutView === mode
                        ? 'bg-white/85 text-slate-900 shadow-sm'
                        : 'text-secondary-ink hover:text-primary-ink'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setInspectorOpen((prev) => !prev)}
                className="glass-control text-primary-ink rounded-full px-3.5 py-1.5 text-xs font-semibold"
              >
                {inspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => void handleShareWorkspace()}
            className="glass-control text-primary-ink rounded-full px-3.5 py-1.5 text-xs font-semibold"
          >
            Share
          </button>

          <button
            type="button"
            onClick={handleEndDemo}
            className="glass-control spring-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/10"
          >
            <LogoutIcon className="h-3.5 w-3.5" />
            <span>End Demo</span>
          </button>
        </div>
      </header>

      {adminSection !== 'dispatch' ? (
        <AdminOverviewPanel
          reports={verifiedReports}
          openCount={metrics.openCount}
          slaBreaches={metrics.slaBreaches}
          focusSection={adminSection === 'security' ? 'security' : 'overview'}
          onOpenDispatch={(reportId) => {
            if (reportId) {
              setSelectedReportId(reportId);
              setInspectorOpen(true);
            }
            setAdminSection('dispatch');
          }}
        />
      ) : (
        <>

      {/* Metrics Strip */}
      <section aria-label="Dispatch metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetricPill label="Open" value={String(metrics.openCount)} accent="text-rose-700" />
        <MetricPill label="Assigned / Active" value={String(metrics.assignedCount)} accent="text-sky-700" />
        <MetricPill label="Resolved" value={String(metrics.resolvedCount)} accent="text-emerald-700" />
        <MetricPill label="Avg Clearance" value={metrics.avgClearanceLabel} accent="text-indigo-700" />
        <MetricPill label="SLA Breaches" value={String(metrics.slaBreaches)} accent="text-amber-700" />
        <MetricPill
          label="Crew Payouts"
          value={`₹${metrics.paidPayoutInr}`}
          hint={`Pending: ₹${metrics.pendingPayoutInr}`}
          accent="text-teal-700"
        />
      </section>

      {/* Filter Bar */}
      <section
        aria-label="Report filters"
        className="glass-surface flex flex-wrap items-center gap-2.5 rounded-3xl px-4 py-3"
      >
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Filter descriptions or IDs…"
          className="glass-control text-primary-ink placeholder:text-secondary-ink min-w-[190px] flex-1 rounded-full px-4 py-2 text-xs outline-none"
        />

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | ReportStatus)}
          className="glass-control text-primary-ink rounded-full px-3.5 py-2 text-xs font-medium outline-none"
        >
          <option value="all">Verified active &amp; resolved</option>
          <option value="open">Open</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="pending_ai">AI Pending ({pendingAiCount})</option>
          <option value="rejected">Rejected (Fake)</option>
        </select>

        <select
          aria-label="Filter by department"
          value={departmentFilter}
          onChange={(e) =>
            setDepartmentFilter(e.target.value as 'all' | 'unassigned' | Department)
          }
          className="glass-control text-primary-ink rounded-full px-3.5 py-2 text-xs font-medium outline-none"
        >
          <option value="all">All departments</option>
          <option value="unassigned">Unassigned</option>
          {DEPARTMENTS.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | CategoryId)}
          className="glass-control text-primary-ink rounded-full px-3.5 py-2 text-xs font-medium outline-none"
        >
          <option value="all">All categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.emoji} {cat.label}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setLast24hOnly((prev) => !prev)}
          aria-pressed={last24hOnly}
          className={`spring-press rounded-full px-3.5 py-2 text-xs font-semibold transition ${
            last24hOnly
              ? 'bg-sky-600 text-white shadow-sm'
              : 'glass-control text-primary-ink'
          }`}
        >
          Last 24h
        </button>

        <button
          type="button"
          onClick={() => void refresh()}
          className="glass-control text-primary-ink rounded-full px-3.5 py-2 text-xs font-semibold"
        >
          Refresh
        </button>
      </section>

      {error ? (
        <div className="glass-surface rounded-2xl border-rose-300 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      ) : null}

      {/* Main Split Workspace + Collapsible Liquid Glass Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div
          className={`grid grid-cols-1 gap-4 ${
            inspectorOpen ? 'xl:col-span-9' : 'xl:col-span-12'
          } ${layoutView === 'split' ? 'lg:grid-cols-12' : ''}`}
        >
          {layoutView !== 'map' ? (
            <div className={layoutView === 'split' ? 'lg:col-span-7' : 'col-span-full'}>
              <ReportTable
                reports={filteredReports}
                loading={loading}
                selectedReportId={selectedReport?.id ?? null}
                onSelectReport={(id) => {
                  setSelectedReportId(id);
                  setInspectorOpen(true);
                }}
                onAssignDepartment={(id, dept) => void handleAssign(id, dept)}
                onUpdateStatus={(id, status) => void handleStatusChange(id, status)}
                onOpenResolve={(rep) => setResolveTarget(rep)}
                onResetFilters={resetFilters}
              />
            </div>
          ) : null}

          {layoutView !== 'table' ? (
            <div className={layoutView === 'split' ? 'lg:col-span-5' : 'col-span-full'}>
              <ClusterMap
                reports={filteredReports}
                selectedReportId={selectedReport?.id ?? null}
                onSelectReport={(id) => {
                  setSelectedReportId(id);
                  setInspectorOpen(true);
                }}
              />
            </div>
          ) : null}
        </div>

        {/* Collapsible Inspector Sidebar */}
        {inspectorOpen ? (
          <aside
            aria-label="Incident Inspector"
            className="glass-surface rounded-3xl p-4 xl:col-span-3"
          >
            {selectedReport ? (
              <ReportDetail
                report={selectedReport}
                onAssign={(dept) => void handleAssign(selectedReport.id, dept)}
                onStatus={(status) => void handleStatusChange(selectedReport.id, status)}
                onOpenResolve={(rep) => setResolveTarget(rep)}
              />
            ) : (
              <div className="flex h-64 items-center justify-center text-center text-xs text-secondary-ink">
                Select any row or map pin to inspect details.
              </div>
            )}
          </aside>
        ) : null}
      </div>

      <Metrics reports={verifiedReports} />
        </>
      )}

      <ResolveModal
        report={resolveTarget}
        onClose={() => setResolveTarget(null)}
        onResolvedOptimistic={(id, afterUrl) => {
          rollbackRef.current = resolveOptimistic(id, afterUrl);
          pushToast('Report marked resolved with proof', 'success');
        }}
        onRollback={() => {
          rollbackRef.current?.();
          pushToast('Could not resolve report on server; reverted', 'error');
        }}
      />
    </div>
  );
}

function MetricPill({
  label,
  value,
  accent,
  hint,
}: {
  label: string;
  value: string;
  accent: string;
  hint?: string;
}) {
  return (
    <div className="glass-surface rounded-3xl px-4 py-3.5">
      <p className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${accent}`}>
        {value}
      </p>
      {hint ? (
        <p className="text-secondary-ink mt-0.5 text-[10px] font-medium">{hint}</p>
      ) : null}
    </div>
  );
}
