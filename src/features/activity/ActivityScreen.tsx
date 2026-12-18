import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { EmptyState, GlassCardSkeleton } from '../../components/GlassSkeleton';
import { ActivityIcon, CameraIcon } from '../../components/Icons';
import { PrivacySafeImage } from '../../components/PrivacySafeImage';
import { getCategoryMeta } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import { isReportVerifiedDispatchable } from '../../core/reportStatus';
import type { ReportType } from '../../core/types';
import { formatRelativeAge } from '../admin/ReportTable';
import { useAdminReports } from '../admin/useAdminReports';

export function ActivityScreen() {
  const navigate = useNavigate();
  const { isAdminActive } = useApp();
  const { reports, loading } = useAdminReports();
  const [filterType, setFilterType] = useState<'all' | ReportType>('all');

  const items = useMemo(() => {
    const verified = reports.filter(isReportVerifiedDispatchable);
    if (filterType === 'all') return verified;
    return verified.filter((r) => r.type === filterType);
  }, [reports, filterType]);

  return (
    <div className="space-y-5">
      <header className="glass-surface flex flex-col justify-between gap-3 rounded-[28px] px-5 py-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-primary-ink text-xl font-bold tracking-tight sm:text-2xl">
            Civic Stream & Activity
          </h1>
          <p className="text-secondary-ink text-xs sm:text-sm">
            Chronological log of verified camera captures and municipal clearances
          </p>
        </div>

        <div className="glass-control inline-flex items-center p-1">
          {(['all', 'blockage', 'cleanliness'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterType(tab)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                filterType === tab
                  ? 'bg-white/85 text-slate-900 shadow-sm'
                  : 'text-secondary-ink hover:text-primary-ink'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </header>

      {loading ? (
        <GlassCardSkeleton count={6} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ActivityIcon className="h-7 w-7" />}
          title="No activity in this stream"
          description="Capture a live incident with the FreeFlow camera to kick off real-time civic routing."
          action={
            <button
              type="button"
              onClick={() => navigate('/report')}
              className="spring-press inline-flex items-center gap-2 rounded-full bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md"
            >
              <CameraIcon className="h-4 w-4" />
              Open Live Camera
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((report) => {
            const meta = getCategoryMeta(report.category);
            return (
              <div
                key={report.id}
                onClick={() =>
                  navigate(
                    isAdminActive
                      ? `/admin?report=${encodeURIComponent(report.id)}`
                      : `/map?report=${encodeURIComponent(report.id)}`,
                  )
                }
                className="glass-surface spring-press flex cursor-pointer flex-col justify-between gap-4 rounded-3xl p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-center gap-4">
                  <PrivacySafeImage
                    report={report}
                    className="h-14 w-16 shrink-0 rounded-2xl border border-white/60 object-cover"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base">{meta.emoji}</span>
                      <h2 className="text-primary-ink text-sm font-bold">{meta.label}</h2>
                      <span className="glass-control rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize">
                        {report.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-secondary-ink mt-1 text-xs">
                      {report.ai_description ?? 'Verified live field photo'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 text-xs sm:justify-end">
                  <span className="text-secondary-ink font-medium">
                    {report.department ?? 'Pending dispatch'}
                  </span>
                  <span className="text-primary-ink font-bold tabular-nums">
                    {formatRelativeAge(report.created_at)} ago
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
