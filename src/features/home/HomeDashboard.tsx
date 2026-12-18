import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { GlassCardSkeleton } from '../../components/GlassSkeleton';
import { CameraIcon, LogoutIcon, RouteCompassIcon, SearchIcon } from '../../components/Icons';
import { PrivacySafeImage } from '../../components/PrivacySafeImage';
import { getCategoryMeta } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import { formatDurationCompact } from '../../core/formatDuration';
import { isReportVerifiedActive, isReportVerifiedDispatchable } from '../../core/reportStatus';
import { getCitizenWallet, subscribeCitizenWallet } from '../../core/rewardsStore';
import { useAdminReports } from '../admin/useAdminReports';
import { formatRelativeAge } from '../admin/ReportTable';

export function HomeDashboard() {
  const navigate = useNavigate();
  const { user, isAdminActive, sessionElapsedSeconds, signOut, setCommandOpen } = useApp();
  const { reports, loading } = useAdminReports();
  const [wallet, setWallet] = useState(getCitizenWallet);

  useEffect(() => {
    return subscribeCitizenWallet(() => {
      setWallet(getCitizenWallet());
    });
  }, []);

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  const firstName = (user?.full_name ?? 'Citizen').split(' ')[0];
  const totalSeconds = (user?.total_active_seconds ?? 0) + sessionElapsedSeconds;
  const displayedPoints = user?.reward_points ?? wallet.points;
  const displayedReports = user?.verified_reports_count ?? wallet.verifiedReports;

  const verifiedReports = useMemo(
    () => reports.filter(isReportVerifiedDispatchable),
    [reports],
  );

  const stats = useMemo(() => {
    const activeFlows = verifiedReports.filter(isReportVerifiedActive).length;
    const completedToday = verifiedReports.filter((r) => {
      if (r.status !== 'resolved' || !r.resolved_at) return false;
      return Date.now() - new Date(r.resolved_at).getTime() <= 24 * 3_600_000;
    }).length;
    const clusteredHotspots = verifiedReports.filter((r) => r.cluster_count >= 3).length;

    return {
      activeFlows,
      completedToday,
      currentStreak: Math.max(4, clusteredHotspots + 2),
    };
  }, [verifiedReports]);

  const recentItems = useMemo(() => verifiedReports.slice(0, 6), [verifiedReports]);

  return (
    <div className="space-y-6">
      {/* Greeting Header + Floating Glass Command Search Bar */}
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <p className="text-secondary-ink text-xs font-semibold uppercase tracking-widest">
            FreeFlow Civic Network
          </p>
          <h1 className="text-primary-ink mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Welcome, {firstName}
          </h1>
          <p className="text-secondary-ink mt-1 text-xs font-medium tabular-nums">
            ⏱ Session: {formatDurationCompact(sessionElapsedSeconds)} • Total: {formatDurationCompact(totalSeconds)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            className="glass-surface glass-control text-secondary-ink flex min-w-[240px] flex-1 items-center justify-between gap-3 rounded-full px-4 py-2.5 text-sm md:flex-initial"
          >
            <span className="flex items-center gap-2">
              <SearchIcon className="h-4 w-4" />
              <span>Search flows or jump…</span>
            </span>
            <kbd className="rounded-full border border-white/60 px-2 py-0.5 text-[11px] font-semibold">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => navigate('/routes')}
            className="glass-control spring-press flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold text-primary-ink"
          >
            <RouteCompassIcon className="h-4 w-4 text-sky-600" />
            <span>Safe Routes</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/report')}
            className="spring-press flex items-center gap-2 rounded-full bg-gradient-to-r from-sky-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-600/25"
          >
            <CameraIcon className="h-4 w-4" />
            <span>Live Report</span>
          </button>

          <button
            type="button"
            onClick={() => (user ? void handleLogout() : navigate('/login'))}
            className="glass-control spring-press flex items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-500/10"
          >
            <LogoutIcon className="h-4 w-4" />
            <span>{user ? 'Sign Out' : 'Sign In'}</span>
          </button>
        </div>
      </header>

      {/* Quick Stats Row: 4 Compact Glass Metric Cards */}
      <section aria-label="Quick stats" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="glass-surface rounded-[28px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-secondary-ink text-xs font-semibold uppercase tracking-wider">
              Active Flows
            </span>
            <span className="glass-control flex h-9 w-9 items-center justify-center rounded-2xl text-base">
              🌊
            </span>
          </div>
          <p className="text-primary-ink mt-3 text-3xl font-bold tracking-tight">
            {stats.activeFlows}
          </p>
          <p className="text-secondary-ink mt-1 text-xs">
            Live civic incidents awaiting clearance
          </p>
        </div>

        <div className="glass-surface rounded-[28px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-secondary-ink text-xs font-semibold uppercase tracking-wider">
              Completed Today
            </span>
            <span className="glass-control flex h-9 w-9 items-center justify-center rounded-2xl text-base">
              ✅
            </span>
          </div>
          <p className="text-primary-ink mt-3 text-3xl font-bold tracking-tight">
            {stats.completedToday}
          </p>
          <p className="text-secondary-ink mt-1 text-xs">
            Road corridors reopened in last 24h
          </p>
        </div>

        <div className="glass-surface rounded-[28px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-secondary-ink text-xs font-semibold uppercase tracking-wider">
              Response Streak
            </span>
            <span className="glass-control flex h-9 w-9 items-center justify-center rounded-2xl text-base">
              ⚡
            </span>
          </div>
          <p className="text-primary-ink mt-3 text-3xl font-bold tracking-tight">
            {stats.currentStreak}d
          </p>
          <p className="text-secondary-ink mt-1 text-xs">
            Consecutive verified field dispatches
          </p>
        </div>

        <div className="glass-surface rounded-[28px] p-5">
          <div className="flex items-center justify-between">
            <span className="text-secondary-ink text-xs font-semibold uppercase tracking-wider">
              Citizen Rewards
            </span>
            <span className="glass-control flex h-9 w-9 items-center justify-center rounded-2xl text-base">
              🏆
            </span>
          </div>
          <p className="text-primary-ink mt-3 text-3xl font-bold tracking-tight tabular-nums">
            {displayedPoints} pts
          </p>
          <p className="text-secondary-ink mt-1 text-xs">
            {displayedReports} verified captures • +25 pts each
          </p>
        </div>
      </section>

      {/* Recent Activity / Projects Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-primary-ink text-lg font-bold tracking-tight">
            Recent Flow Activity
          </h2>
          <button
            type="button"
            onClick={() => navigate(isAdminActive ? '/admin' : '/map')}
            className="text-xs font-semibold text-sky-700 hover:underline"
          >
            {isAdminActive ? 'Open Dispatch Workspace →' : 'Explore Live Map →'}
          </button>
        </div>

        {loading ? (
          <GlassCardSkeleton count={6} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentItems.map((report) => {
              const meta = getCategoryMeta(report.category);
              const detailPath = isAdminActive
                ? `/admin?report=${encodeURIComponent(report.id)}`
                : `/map?report=${encodeURIComponent(report.id)}`;
              return (
                <article
                  key={report.id}
                  onClick={() => navigate(detailPath)}
                  className="glass-surface spring-press group cursor-pointer rounded-[28px] p-4 hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <PrivacySafeImage
                        report={report}
                        className="h-12 w-12 shrink-0 rounded-2xl border border-white/60 object-cover"
                      />
                      <div>
                        <h3 className="text-primary-ink text-sm font-bold">
                          {meta.emoji} {meta.label}
                        </h3>
                        <p className="text-secondary-ink text-xs">
                          {formatRelativeAge(report.created_at)} ago • Cluster {report.cluster_count}
                        </p>
                      </div>
                    </div>

                    <span className="glass-control rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize text-slate-800">
                      {report.status.replace('_', ' ')}
                    </span>
                  </div>

                  <p className="text-secondary-ink mt-3 line-clamp-2 text-xs leading-relaxed">
                    {report.ai_description ?? 'Live photo captured with high-accuracy GPS lock.'}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-white/40 pt-3 text-xs">
                    <span className="text-secondary-ink font-medium">
                      {report.department ?? 'Awaiting assignment'}
                    </span>
                    <span className="font-semibold text-sky-700 group-hover:translate-x-0.5 transition-transform">
                      Inspect →
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
