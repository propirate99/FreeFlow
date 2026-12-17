import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useApp } from '../core/AppContext';
import {
  ActivityIcon,
  FlowWorkspaceIcon,
  FreeFlowMark,
  GpsPinIcon,
  HomeIcon,
  PlusIcon,
  RouteCompassIcon,
  SettingsIcon,
} from './Icons';

interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: ReactNode;
}

const DESKTOP_NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', path: '/', icon: <HomeIcon className="h-5 w-5" /> },
  { id: 'admin', label: 'Workspace', path: '/admin', icon: <FlowWorkspaceIcon className="h-5 w-5" /> },
  { id: 'routes', label: 'Safe Routes', path: '/routes', icon: <RouteCompassIcon className="h-5 w-5" /> },
  { id: 'map', label: 'Live Map', path: '/map', icon: <GpsPinIcon className="h-5 w-5" /> },
  { id: 'activity', label: 'Activity', path: '/activity', icon: <ActivityIcon className="h-5 w-5" /> },
  { id: 'settings', label: 'Settings', path: '/settings', icon: <SettingsIcon className="h-5 w-5" /> },
];

const MOBILE_NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', path: '/', icon: <HomeIcon className="h-5 w-5" /> },
  { id: 'map', label: 'Live Map', path: '/map', icon: <GpsPinIcon className="h-5 w-5" /> },
  { id: 'admin', label: 'Workspace', path: '/admin', icon: <FlowWorkspaceIcon className="h-5 w-5" /> },
  { id: 'settings', label: 'Settings', path: '/settings', icon: <SettingsIcon className="h-5 w-5" /> },
];

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, toasts, dismissToast } = useApp();
  const [avatarOpen, setAvatarOpen] = useState(false);

  const isFullBleedRoute =
    location.pathname === '/report' ||
    location.pathname === '/login' ||
    location.pathname === '/map' ||
    location.pathname === '/routes';

  const activeIndex = Math.max(
    0,
    DESKTOP_NAV_ITEMS.findIndex((item) =>
      item.path === '/'
        ? location.pathname === '/'
        : location.pathname.startsWith(item.path),
    ),
  );

  if (isFullBleedRoute) {
    return (
      <>
        <div className="ambient-mesh" />
        {children}
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="relative min-h-screen w-full">
      <div className="ambient-mesh" />

      {/* Desktop Floating Glass Sidebar */}
      <aside className="fixed left-4 top-4 bottom-4 z-30 hidden w-64 flex-col justify-between rounded-[30px] p-4 lg:flex glass-surface">
        <div>
          <div className="flex items-center justify-between px-2 py-1">
            <Link to="/" className="flex items-center gap-2.5">
              <FreeFlowMark className="h-9 w-9 shadow-sm" />
              <div>
                <span className="text-primary-ink block text-base font-bold tracking-tight">
                  FreeFlow
                </span>
                <span className="text-secondary-ink block text-[11px] font-medium">
                  Civic Flow OS
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => navigate('/report')}
              title="New Live Camera Report"
              aria-label="New Live Camera Report"
              className="spring-press flex h-9 w-9 items-center justify-center rounded-full bg-sky-600 text-white shadow-md shadow-sky-600/25 transition hover:bg-sky-700"
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </div>

          {/* Nav items with sliding frosted pill indicator */}
          <nav className="relative mt-7 flex flex-col gap-1" aria-label="Primary Navigation">
            <div
              className="pointer-events-none absolute left-0 right-0 h-11 rounded-2xl border border-white/70 bg-white/55 shadow-sm transition-transform duration-300 ease-out"
              style={{ transform: `translateY(${activeIndex * 48}px)` }}
            />
            {DESKTOP_NAV_ITEMS.map((item) => {
              const active =
                item.path === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.path);
              return (
                <Link
                  key={item.id}
                  to={item.path}
                  className={`relative z-10 flex h-11 items-center gap-3 rounded-2xl px-3.5 text-sm font-medium transition-colors ${
                    active
                      ? 'text-primary-ink font-semibold'
                      : 'text-secondary-ink hover:text-primary-ink'
                  }`}
                >
                  <span className={active ? 'text-sky-600' : ''}>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* User Avatar Menu */}
        <div className="relative">
          {avatarOpen ? (
            <div className="glass-surface-elevated absolute bottom-16 left-0 right-0 rounded-2xl p-2 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setAvatarOpen(false);
                  navigate('/settings');
                }}
                className="text-primary-ink block w-full rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-white/40"
              >
                Profile & Glass Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setAvatarOpen(false);
                  navigate('/login');
                }}
                className="text-primary-ink block w-full rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-white/40"
              >
                Switch Account / Sign In
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setAvatarOpen((prev) => !prev)}
            className="glass-control flex w-full items-center gap-3 rounded-2xl p-2.5 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-xs font-bold text-white">
              {user.avatarInitials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-primary-ink truncate text-xs font-semibold">{user.name}</p>
              <p className="text-secondary-ink truncate text-[11px]">{user.email}</p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Viewport */}
      <main className="mx-auto min-h-screen w-full max-w-[1440px] px-4 pt-4 pb-28 sm:px-6 lg:pl-72 lg:pr-6 lg:pt-5 lg:pb-8">
        {children}
      </main>

      {/* Mobile Floating Glass Bottom Dock */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-3 left-3 right-3 z-40 mx-auto flex max-w-md items-center justify-between rounded-full px-2.5 py-2 glass-surface-elevated lg:hidden"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
      >
        {MOBILE_NAV_ITEMS.slice(0, 2).map((item) => {
          const active =
            item.path === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.path);
          return (
            <Link
              key={item.id}
              to={item.path}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium transition ${
                active
                  ? 'bg-white/65 text-sky-700 font-semibold shadow-sm'
                  : 'text-secondary-ink'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => navigate('/report')}
          aria-label="Report live with camera"
          className="spring-press mx-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-600/35"
        >
          <PlusIcon className="h-6 w-6" />
        </button>

        {MOBILE_NAV_ITEMS.slice(2).map((item) => {
          const active = location.pathname.startsWith(item.path);
          return (
            <Link
              key={item.id}
              to={item.path}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium transition ${
                active
                  ? 'bg-white/65 text-sky-700 font-semibold shadow-sm'
                  : 'text-secondary-ink'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: { id: string; message: string; tone: 'info' | 'success' | 'error' }[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed right-4 top-4 z-50 flex max-w-sm flex-col gap-2">
      {toasts.map((toast) => (
        <button
          key={toast.id}
          type="button"
          onClick={() => onDismiss(toast.id)}
          className={`glass-surface-elevated rounded-2xl px-4 py-3 text-left text-sm font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'border-rose-300 text-rose-700'
              : toast.tone === 'success'
                ? 'border-emerald-300 text-emerald-800'
                : 'text-primary-ink'
          }`}
        >
          {toast.message}
        </button>
      ))}
    </div>
  );
}
