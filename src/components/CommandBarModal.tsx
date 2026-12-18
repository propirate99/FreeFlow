import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { getCategoryMeta } from '../config/categories';
import { useApp } from '../core/AppContext';
import type { Report } from '../core/types';
import {
  CameraIcon,
  FlowWorkspaceIcon,
  GpsPinIcon,
  HomeIcon,
  LogoutIcon,
  RouteCompassIcon,
  SearchIcon,
  SettingsIcon,
} from './Icons';

export function CommandBarModal({ reports }: { reports: Report[] }) {
  const { user, isAdminActive, signOut, endAdminDemo, commandOpen, setCommandOpen } = useApp();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const quickRoutes = useMemo(() => {
    const lockPrefix = !user ? '🔒 ' : '';
    const base = [
      {
        label: isAdminActive ? 'Go to Admin Dashboard' : `${lockPrefix}Go to User Feed`,
        path: isAdminActive ? '/admin' : '/home',
        icon: isAdminActive ? (
          <FlowWorkspaceIcon className="h-4 w-4" />
        ) : (
          <HomeIcon className="h-4 w-4" />
        ),
      },
      {
        label: `${lockPrefix}Launch Live Camera Report`,
        path: '/report',
        icon: <CameraIcon className="h-4 w-4" />,
      },
      {
        label: 'Find Blockage-Free Safe Route',
        path: '/routes',
        icon: <RouteCompassIcon className="h-4 w-4" />,
      },
      {
        label: 'Open Live Citizen Map',
        path: '/map',
        icon: <GpsPinIcon className="h-4 w-4" />,
      },
      {
        label: `${lockPrefix}Open Settings & Glass Controls`,
        path: '/settings',
        icon: <SettingsIcon className="h-4 w-4" />,
      },
    ];
    if (isAdminActive) {
      base.splice(1, 0, {
        label: 'Open Dispatch Queue & Map',
        path: '/admin?section=dispatch',
        icon: <FlowWorkspaceIcon className="h-4 w-4" />,
      });
    }
    return base;
  }, [isAdminActive, user]);

  const matchingReports = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return reports.slice(0, 4);
    return reports
      .filter((r) => {
        const meta = getCategoryMeta(r.category);
        return (
          meta.label.toLowerCase().includes(trimmed) ||
          (r.ai_description ?? '').toLowerCase().includes(trimmed) ||
          (r.department ?? '').toLowerCase().includes(trimmed) ||
          r.status.toLowerCase().includes(trimmed)
        );
      })
      .slice(0, 5);
  }, [query, reports]);

  if (!commandOpen) return null;

  const go = (path: string) => {
    setCommandOpen(false);
    setQuery('');
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/25 px-4 pt-[12vh] backdrop-blur-sm"
      onClick={() => setCommandOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="FreeFlow Command Palette"
    >
      <div
        className="glass-surface-elevated w-full max-w-xl overflow-hidden rounded-3xl p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="glass-control flex items-center gap-3 px-4 py-2.5">
          <SearchIcon className="text-secondary-ink h-4 w-4 shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search civic incidents, departments, or jump to view…"
            className="text-primary-ink placeholder:text-secondary-ink w-full bg-transparent text-sm outline-none"
          />
          <kbd className="text-secondary-ink rounded-full border border-white/50 px-2 py-0.5 text-[11px] font-medium">
            ESC
          </kbd>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <p className="text-secondary-ink px-2 text-[11px] font-semibold uppercase tracking-wider">
              Quick Actions
            </p>
            <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {quickRoutes.map((route) => (
                <button
                  key={route.path}
                  type="button"
                  onClick={() => go(route.path)}
                  className="glass-control text-primary-ink flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium"
                >
                  <span className="text-sky-600">{route.icon}</span>
                  <span>{route.label}</span>
                </button>
              ))}
              {user ? (
                <button
                  type="button"
                  onClick={() => {
                    setCommandOpen(false);
                    setQuery('');
                    void signOut().then(() => navigate('/', { replace: true }));
                  }}
                  className="glass-control flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold text-rose-700"
                >
                  <LogoutIcon className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              ) : isAdminActive ? (
                <button
                  type="button"
                  onClick={() => {
                    setCommandOpen(false);
                    setQuery('');
                    endAdminDemo();
                    navigate('/login?tab=admin', { replace: true });
                  }}
                  className="glass-control flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold text-rose-700"
                >
                  <LogoutIcon className="h-4 w-4" />
                  <span>End Admin Demo</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => go('/login')}
                  className="glass-control flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-semibold text-sky-700"
                >
                  <HomeIcon className="h-4 w-4" />
                  <span>Sign In to Unlock Features</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <p className="text-secondary-ink px-2 text-[11px] font-semibold uppercase tracking-wider">
              Live Civic Flows
            </p>
            <div className="mt-1.5 space-y-1.5">
              {matchingReports.length === 0 ? (
                <p className="text-secondary-ink px-2 py-3 text-sm">
                  No matching incidents found.
                </p>
              ) : (
                matchingReports.map((report) => {
                  const meta = getCategoryMeta(report.category);
                  const targetPath = isAdminActive
                    ? `/admin?report=${encodeURIComponent(report.id)}`
                    : `/map?report=${encodeURIComponent(report.id)}`;
                  return (
                    <button
                      key={report.id}
                      type="button"
                      onClick={() => go(targetPath)}
                      className="glass-control flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="text-lg">{meta.emoji}</span>
                        <div className="min-w-0">
                          <p className="text-primary-ink truncate text-sm font-medium">
                            {meta.label}
                          </p>
                          <p className="text-secondary-ink truncate text-xs">
                            {report.ai_description ?? 'Field capture submitted'}
                          </p>
                        </div>
                      </div>
                      <span className="text-secondary-ink ml-3 shrink-0 rounded-full bg-white/50 px-2.5 py-0.5 text-[11px] font-semibold capitalize">
                        {report.status.replace('_', ' ')}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
