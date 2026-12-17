import { useMemo, useState } from 'react';
import { getCategoryMeta } from '../../config/categories';
import type { Report } from '../../core/types';
import { formatRelativeAge } from './ReportTable';

type RangeDays = '7' | '30' | '90';

interface RangeDataset {
  subtitle: string;
  activeUsers: string;
  activeDelta: string;
  signInsToday: string;
  signInsDelta: string;
  failedAttempts: string;
  failedDelta: string;
  avgSession: string;
  avgDelta: string;
  successPath: string;
  areaPath: string;
  failPath: string;
  peakDot: { cx: number; cy: number };
  midDot: { cx: number; cy: number };
}

const RANGE_DATA: Record<RangeDays, RangeDataset> = {
  '7': {
    subtitle: 'Here is how FreeFlow is doing across the last 7 days.',
    activeUsers: '11,240',
    activeDelta: '+5.4% vs prior week',
    signInsToday: '3,914',
    signInsDelta: '+3.1% vs yesterday',
    failedAttempts: '48',
    failedDelta: '-6 vs yesterday',
    avgSession: '14m 18s',
    avgDelta: '+42s vs prior week',
    successPath:
      'M40,162 L92,148 L144,152 L196,128 L248,134 L300,114 L352,120 L404,96 L456,104 L508,82 L560,88 L612,68',
    areaPath:
      'M40,162 L92,148 L144,152 L196,128 L248,134 L300,114 L352,120 L404,96 L456,104 L508,82 L560,88 L612,68 L612,200 L40,200 Z',
    failPath:
      'M40,192 L92,190 L144,191 L196,187 L248,189 L300,186 L352,188 L404,185 L456,186 L508,184 L560,185 L612,182',
    peakDot: { cx: 612, cy: 68 },
    midDot: { cx: 508, cy: 82 },
  },
  '30': {
    subtitle: 'Here is how FreeFlow is doing this month.',
    activeUsers: '12,480',
    activeDelta: '+8.2% vs last period',
    signInsToday: '3,914',
    signInsDelta: '+3.1% vs yesterday',
    failedAttempts: '126',
    failedDelta: '+12 vs yesterday',
    avgSession: '14m 52s',
    avgDelta: '+1m 04s vs last period',
    successPath:
      'M40,150 L92,132 L144,140 L196,110 L248,118 L300,92 L352,101 L404,78 L456,86 L508,64 L560,72 L612,52',
    areaPath:
      'M40,150 L92,132 L144,140 L196,110 L248,118 L300,92 L352,101 L404,78 L456,86 L508,64 L560,72 L612,52 L612,200 L40,200 Z',
    failPath:
      'M40,190 L92,186 L144,188 L196,182 L248,184 L300,180 L352,183 L404,178 L456,181 L508,176 L560,179 L612,174',
    peakDot: { cx: 612, cy: 52 },
    midDot: { cx: 508, cy: 64 },
  },
  '90': {
    subtitle: 'Here is how FreeFlow is doing across the last 90 days.',
    activeUsers: '18,920',
    activeDelta: '+21.6% vs prior quarter',
    signInsToday: '4,120',
    signInsDelta: '+7.8% weekly avg',
    failedAttempts: '312',
    failedDelta: '-14% bounce rate',
    avgSession: '15m 40s',
    avgDelta: '+2m 11s vs prior quarter',
    successPath:
      'M40,176 L92,165 L144,146 L196,138 L248,124 L300,112 L352,94 L404,88 L456,74 L508,58 L560,46 L612,34',
    areaPath:
      'M40,176 L92,165 L144,146 L196,138 L248,124 L300,112 L352,94 L404,88 L456,74 L508,58 L560,46 L612,34 L612,200 L40,200 Z',
    failPath:
      'M40,186 L92,184 L144,182 L196,183 L248,179 L300,176 L352,177 L404,174 L456,172 L508,170 L560,169 L612,168',
    peakDot: { cx: 612, cy: 34 },
    midDot: { cx: 508, cy: 58 },
  },
};

interface AdminOverviewPanelProps {
  reports: Report[];
  openCount: number;
  slaBreaches: number;
  onOpenDispatch: (reportId?: string) => void;
  focusSection?: 'overview' | 'security';
}

export function AdminOverviewPanel({
  reports,
  openCount,
  slaBreaches,
  onOpenDispatch,
  focusSection = 'overview',
}: AdminOverviewPanelProps) {
  const [range, setRange] = useState<RangeDays>('30');
  const current = RANGE_DATA[range];

  const liveTopIncident = useMemo(
    () => reports.find((item) => item.status !== 'resolved') ?? reports[0] ?? null,
    [reports],
  );

  return (
    <div className="space-y-4">
      {/* Overview Header Bar + 7/30/90 Range Selector */}
      <section className="glass-surface flex flex-col justify-between gap-4 rounded-[24px] px-6 py-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-primary-ink text-xl font-semibold tracking-tight sm:text-2xl">
            {focusSection === 'security' ? 'Security & Plan Usage' : 'Overview'}
          </h2>
          <p className="text-secondary-ink mt-1 text-xs sm:text-sm">{current.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Date range"
            className="glass-control inline-flex items-center rounded-full p-1"
          >
            {(['7', '30', '90'] as const).map((days) => {
              const pressed = range === days;
              return (
                <button
                  key={days}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setRange(days)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    pressed
                      ? 'bg-white/90 font-semibold text-slate-900 shadow-sm'
                      : 'text-secondary-ink hover:text-primary-ink'
                  }`}
                >
                  {days} days
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onOpenDispatch()}
            className="spring-press rounded-full bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
          >
            Dispatch Queue ({openCount} open) →
          </button>
        </div>
      </section>

      {focusSection === 'overview' ? (
        <>
          {/* 4 KPI Stat Cards */}
          <section aria-label="Key figures" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="glass-surface rounded-[24px] px-5 py-5">
              <p className="text-secondary-ink text-xs font-medium">Active users</p>
              <p className="text-primary-ink mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                {current.activeUsers}
              </p>
              <p className="mt-1.5 text-xs font-medium text-emerald-700">{current.activeDelta}</p>
            </article>

            <article className="glass-surface rounded-[24px] px-5 py-5">
              <p className="text-secondary-ink text-xs font-medium">Sign-ins today</p>
              <p className="text-primary-ink mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                {current.signInsToday}
              </p>
              <p className="mt-1.5 text-xs font-medium text-emerald-700">{current.signInsDelta}</p>
            </article>

            <article className="glass-surface rounded-[24px] px-5 py-5">
              <p className="text-secondary-ink text-xs font-medium">Failed attempts</p>
              <p className="text-primary-ink mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                {current.failedAttempts}
              </p>
              <p className="mt-1.5 text-xs font-medium text-amber-700">{current.failedDelta}</p>
            </article>

            <article className="glass-surface rounded-[24px] px-5 py-5">
              <p className="text-secondary-ink text-xs font-medium">Average session</p>
              <p className="text-primary-ink mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                {current.avgSession}
              </p>
              <p className="mt-1.5 text-xs font-medium text-emerald-700">{current.avgDelta}</p>
            </article>
          </section>

          {/* Chart + Plan Usage */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <section
              aria-labelledby="ff-admin-chart-title"
              className="glass-surface rounded-[24px] p-6 xl:col-span-8"
            >
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 id="ff-admin-chart-title" className="text-primary-ink text-base font-semibold">
                    Sign-ins over time
                  </h3>
                  <p className="text-secondary-ink text-xs">
                    Successful and failed attempts per day ({range}-day window)
                  </p>
                </div>
                {slaBreaches > 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpenDispatch()}
                    className="rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/25"
                  >
                    {slaBreaches} civic SLA breach{slaBreaches > 1 ? 'es' : ''} active
                  </button>
                ) : null}
              </div>

              <svg
                className="block h-auto w-full overflow-visible"
                viewBox="0 0 640 240"
                role="img"
                aria-label="Line chart of daily sign-ins"
              >
                <defs>
                  <linearGradient id="ffAdminAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2f6fe4" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#2f6fe4" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <g>
                  <line stroke="rgba(11,23,51,0.08)" strokeWidth="1" x1="40" y1="20" x2="630" y2="20" />
                  <line stroke="rgba(11,23,51,0.08)" strokeWidth="1" x1="40" y1="80" x2="630" y2="80" />
                  <line stroke="rgba(11,23,51,0.08)" strokeWidth="1" x1="40" y1="140" x2="630" y2="140" />
                  <line stroke="rgba(11,23,51,0.08)" strokeWidth="1" x1="40" y1="200" x2="630" y2="200" />
                  <text className="fill-slate-500 text-[11px]" x="0" y="24">4k</text>
                  <text className="fill-slate-500 text-[11px]" x="0" y="84">3k</text>
                  <text className="fill-slate-500 text-[11px]" x="0" y="144">2k</text>
                  <text className="fill-slate-500 text-[11px]" x="0" y="204">1k</text>
                </g>
                <path fill="url(#ffAdminAreaFill)" d={current.areaPath} />
                <path
                  fill="none"
                  stroke="#2f6fe4"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={current.successPath}
                />
                <path
                  d={current.failPath}
                  fill="none"
                  stroke="#d9822b"
                  strokeWidth="2"
                  strokeDasharray="4 5"
                  strokeLinecap="round"
                />
                <circle cx={current.peakDot.cx} cy={current.peakDot.cy} r="4.5" fill="#fff" stroke="#2f6fe4" strokeWidth="2" />
                <circle cx={current.midDot.cx} cy={current.midDot.cy} r="4" fill="#fff" stroke="#2f6fe4" strokeWidth="2" opacity="0.7" />
              </svg>

              <div className="text-secondary-ink mt-2 flex items-center gap-4 text-xs font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#2f6fe4]" />
                  Successful
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#d9822b]" />
                  Failed
                </span>
              </div>
            </section>

            <PlanUsageCard />
          </div>
        </>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          <div className="xl:col-span-5">
            <PlanUsageCard />
          </div>
          <div className="glass-surface rounded-[24px] p-6 xl:col-span-7">
            <h3 className="text-primary-ink text-base font-semibold">Live Dispatch Watch</h3>
            <p className="text-secondary-ink mt-0.5 text-xs">
              Real-time municipal report verification & PostGIS priority telemetry
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="glass-control rounded-2xl p-4">
                <p className="text-secondary-ink text-[11px] font-semibold uppercase">Open Queue</p>
                <p className="text-primary-ink mt-1 text-2xl font-bold tabular-nums">{openCount}</p>
              </div>
              <div className="glass-control rounded-2xl p-4">
                <p className="text-secondary-ink text-[11px] font-semibold uppercase">SLA Breaches</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">{slaBreaches}</p>
              </div>
              <div className="glass-control rounded-2xl p-4 col-span-2 sm:col-span-1">
                <p className="text-secondary-ink text-[11px] font-semibold uppercase">Total Reports</p>
                <p className="text-primary-ink mt-1 text-2xl font-bold tabular-nums">{reports.length}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenDispatch()}
              className="spring-press mt-4 rounded-full bg-sky-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-sky-700"
            >
              Inspect Reports & Cluster Map →
            </button>
          </div>
        </div>
      )}

      {/* Recent Events Panel */}
      <section aria-labelledby="ff-admin-events-title" className="glass-surface rounded-[24px] p-6">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <div>
            <h3 id="ff-admin-events-title" className="text-primary-ink text-base font-semibold">
              Recent events
            </h3>
            <p className="text-secondary-ink text-xs">
              Latest sign-ins, security checks, and live civic dispatches
            </p>
          </div>
        </div>

        <ul className="divide-y divide-white/50">
          {liveTopIncident ? (
            <li className="flex items-center justify-between gap-3 py-3 first:pt-1">
              <div className="flex items-center gap-3">
                <span className="glass-control flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base">
                  {getCategoryMeta(liveTopIncident.category).emoji}
                </span>
                <div>
                  <p className="text-primary-ink text-sm font-medium">
                    Priority {Math.round(liveTopIncident.priority)} civic report: {getCategoryMeta(liveTopIncident.category).label}
                  </p>
                  <p className="text-secondary-ink text-xs">
                    {liveTopIncident.ai_description ?? 'Live field photo awaiting assignment'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenDispatch(liveTopIncident.id)}
                className="glass-control shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-sky-700"
              >
                {formatRelativeAge(liveTopIncident.created_at)} ago • Inspect
              </button>
            </li>
          ) : null}

          <EventRow
            tone="good"
            title="New sign-in from Chennai"
            detail="Google account, verified with two-step check"
            time="2 min ago"
          />
          <EventRow
            tone="warn"
            title="5 failed attempts on one account"
            detail="Temporarily locked for 15 minutes"
            time="18 min ago"
          />
          <EventRow
            tone="info"
            title="Sign-in method changed"
            detail="Apple sign-in enabled for the Pro plan"
            time="1 hr ago"
          />
          <EventRow
            tone="plus"
            title="12 new users invited"
            detail="By Priya S, admin team"
            time="3 hr ago"
          />
        </ul>
      </section>
    </div>
  );
}

function PlanUsageCard() {
  return (
    <section
      aria-labelledby="ff-admin-usage-title"
      className="glass-surface rounded-[24px] p-6 xl:col-span-4"
    >
      <div className="mb-4">
        <h3 id="ff-admin-usage-title" className="text-primary-ink text-base font-semibold">
          Plan usage
        </h3>
        <p className="text-secondary-ink text-xs">Current billing cycle</p>
      </div>

      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex justify-between text-xs sm:text-sm">
            <span className="text-primary-ink font-medium">Monthly active users</span>
            <span className="text-secondary-ink tabular-nums">12,480 of 15,000</span>
          </div>
          <div
            className="ff-admin-meter"
            role="meter"
            aria-label="Monthly active users"
            aria-valuemin={0}
            aria-valuemax={15000}
            aria-valuenow={12480}
          >
            <i style={{ width: '83%' }} />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex justify-between text-xs sm:text-sm">
            <span className="text-primary-ink font-medium">API requests</span>
            <span className="text-secondary-ink tabular-nums">1.9M of 2M</span>
          </div>
          <div
            className="ff-admin-meter"
            role="meter"
            aria-label="API requests"
            aria-valuemin={0}
            aria-valuemax={2000000}
            aria-valuenow={1900000}
          >
            <i className="is-warn" style={{ width: '95%' }} />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex justify-between text-xs sm:text-sm">
            <span className="text-primary-ink font-medium">Storage</span>
            <span className="text-secondary-ink tabular-nums">41 GB of 100 GB</span>
          </div>
          <div
            className="ff-admin-meter"
            role="meter"
            aria-label="Storage"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={41}
          >
            <i style={{ width: '41%' }} />
          </div>
        </div>
      </div>
    </section>
  );
}

function EventRow({
  tone,
  title,
  detail,
  time,
}: {
  tone: 'good' | 'warn' | 'info' | 'plus';
  title: string;
  detail: string;
  time: string;
}) {
  const iconColor = tone === 'good' ? '#1f9d6b' : tone === 'warn' ? '#d9822b' : '#2f6fe4';
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <div className="flex items-center gap-3">
        <span
          className="glass-control flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke={iconColor} strokeWidth="2" strokeLinecap="round">
            {tone === 'good' ? (
              <path d="m5 12.5 4.2 4.2L19 7.5" />
            ) : tone === 'warn' ? (
              <>
                <path d="M12 8v5M12 16.5h.01" />
                <circle cx="12" cy="12" r="9" />
              </>
            ) : tone === 'info' ? (
              <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" />
            ) : (
              <path d="M12 5v14M5 12h14" />
            )}
          </svg>
        </span>
        <div>
          <p className="text-primary-ink text-sm font-medium">{title}</p>
          <p className="text-secondary-ink text-xs">{detail}</p>
        </div>
      </div>
      <span className="text-secondary-ink shrink-0 text-xs">{time}</span>
    </li>
  );
}
