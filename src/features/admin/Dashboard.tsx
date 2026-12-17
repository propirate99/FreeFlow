// NOTE (Auth): In production, enforce municipality admin role check via Supabase Auth JWT claims / RLS before mounting /admin.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { LogoutIcon, SearchIcon } from '../../components/Icons';
import { CATEGORIES, DEPARTMENTS, getCategoryMeta } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import type { CategoryId, Department, ReportStatus } from '../../core/types';
import { AdminOverviewPanel } from './AdminOverviewPanel';
import { AssignDropdown } from './AssignDropdown';
import { ClusterMap } from './ClusterMap';
import { Metrics } from './Metrics';
import { ReportTable, formatRelativeAge, isSlaBreached } from './ReportTable';
import { useAdminReports } from './useAdminReports';

type LayoutView = 'split' | 'table' | 'map';
type AdminSection = 'overview' | 'dispatch' | 'security';

export function Dashboard() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, signOut, pushToast, setCommandOpen } = useApp();
  const { reports, loading, error, refresh, assignDepartment, updateStatus } =
    useAdminReports();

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

  const metrics = useMemo(() => {
    const openCount = reports.filter((r) => r.status === 'open').length;
    const assignedCount = reports.filter(
      (r) => r.status === 'assigned' || r.status === 'in_progress',
    ).length;
    const resolvedList = reports.filter((r) => r.status === 'resolved' && r.resolved_at);
    const slaBreaches = reports.filter(isSlaBreached).length;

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

    return {
      openCount,
      assignedCount,
      resolvedCount: resolvedList.length,
      avgClearanceLabel,
      slaBreaches,
    };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const cutoff = Date.now() - 24 * 3_600_000;
    const trimmed = searchQuery.trim().toLowerCase();

    return reports.filter((report) => {
      if (statusFilter !== 'all' && report.status !== statusFilter) return false;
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

  const handleLogout = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const handleShareWorkspace = async () => {
    const url = selectedReport
      ? `${window.location.origin}/admin?report=${encodeURIComponent(selectedReport.id)}`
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
            <span className="glass-control rounded-full px-2.5 py-0.5 text-[11px] font-medium text-secondary-ink">
              {user.name} · Administrator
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
            onClick={() => void handleLogout()}
            className="glass-control spring-press inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/10"
          >
            <LogoutIcon className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {adminSection !== 'dispatch' ? (
        <AdminOverviewPanel
          reports={reports}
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
      <section aria-label="Dispatch metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricPill label="Open" value={String(metrics.openCount)} accent="text-rose-700" />
        <MetricPill label="Assigned / Active" value={String(metrics.assignedCount)} accent="text-sky-700" />
        <MetricPill label="Resolved" value={String(metrics.resolvedCount)} accent="text-emerald-700" />
        <MetricPill label="Avg Clearance" value={metrics.avgClearanceLabel} accent="text-indigo-700" />
        <MetricPill label="SLA Breaches" value={String(metrics.slaBreaches)} accent="text-amber-700" />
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
          <option value="all">All statuses</option>
          <option value="open">Open</option>
          <option value="assigned">Assigned</option>
          <option value="in_progress">In progress</option>
          <option value="resolved">Resolved</option>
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
              <ReportInspector
                report={selectedReport}
                onAssign={(dept) => void handleAssign(selectedReport.id, dept)}
                onStatus={(status) => void handleStatusChange(selectedReport.id, status)}
              />
            ) : (
              <div className="flex h-64 items-center justify-center text-center text-xs text-secondary-ink">
                Select any row or map pin to inspect details.
              </div>
            )}
          </aside>
        ) : null}
      </div>

      <Metrics reports={reports} />
        </>
      )}
    </div>
  );
}

function MetricPill({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className="glass-surface rounded-3xl px-4 py-3.5">
      <p className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${accent}`}>
        {value}
      </p>
    </div>
  );
}

function ReportInspector({
  report,
  onAssign,
  onStatus,
}: {
  report: NonNullable<ReturnType<typeof useAdminReports>['reports'][number]>;
  onAssign: (dept: Department) => void;
  onStatus: (status: ReportStatus) => void;
}) {
  const meta = getCategoryMeta(report.category);
  const breached = isSlaBreached(report);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-secondary-ink text-[11px] font-semibold uppercase tracking-wider">
          Incident Inspector
        </span>
        {breached ? (
          <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-bold text-white">
            SLA Breach
          </span>
        ) : null}
      </div>

      <img
        src={report.image_url}
        alt={meta.label}
        className="h-44 w-full rounded-2xl border border-white/60 object-cover shadow-sm"
      />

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

      <div className="glass-control space-y-2 rounded-2xl p-3 text-xs">
        <div className="flex justify-between">
          <span className="text-secondary-ink">Cluster Size</span>
          <span className="text-primary-ink font-semibold">{report.cluster_count} reports</span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Severity</span>
          <span className="text-primary-ink font-semibold">Level {report.severity} / 5</span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Coordinates</span>
          <span className="text-primary-ink font-mono text-[11px]">
            {report.lat.toFixed(4)}, {report.lng.toFixed(4)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-secondary-ink">Age</span>
          <span className="text-primary-ink font-semibold">
            {formatRelativeAge(report.created_at)} ago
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
        {report.status !== 'in_progress' && report.status !== 'resolved' ? (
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
            onClick={() => onStatus('resolved')}
            className="spring-press w-full rounded-full bg-emerald-600 py-2.5 text-xs font-semibold text-white shadow-md hover:bg-emerald-700"
          >
            Mark resolved
          </button>
        ) : (
          <div className="rounded-full bg-emerald-500/15 py-2 text-center text-xs font-semibold text-emerald-800">
            Cleared & Resolved
          </div>
        )}
      </div>
    </div>
  );
}
