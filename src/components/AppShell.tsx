import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useApp } from '../core/AppContext';
import { isSupabaseConfigured, supabaseConfigMessage } from '../core/supabase';
import { ToastViewport } from '../ui/Toast';
import {
  ActivityIcon,
  FlowWorkspaceIcon,
  FreeFlowMark,
  GpsPinIcon,
  HomeIcon,
  LogoutIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
} from './Icons';

interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: ReactNode;
}

function isNavItemActive(itemPath: string, pathname: string, search: string): boolean {
  const [basePath, query] = itemPath.split('?');
  if (basePath === '/' && !query) {
    return (
      pathname === '/' ||
      pathname === '/map' ||
      pathname === '/routes' ||
      pathname === '/freeflow'
    );
  }
  if (basePath === '/home' && !query) {
    return pathname === '/home' || pathname === '/user';
  }
  if (basePath === '/admin' && !query) {
    return (
      (pathname.startsWith('/admin') || pathname.startsWith('/freeflow/admin')) &&
      !search.includes('section=dispatch') &&
      !search.includes('section=security')
    );
  }
  if (!pathname.startsWith(basePath)) {
    return false;
  }
  if (!query) {
    return pathname === basePath;
  }
  return search.includes(query);
}

export function AppShell({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated, signOut } = useApp();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const showSupabaseBanner = !isSupabaseConfigured && !bannerDismissed;

  const desktopNavItems = useMemo<NavItem[]>(() => {
    if (user.role === 'admin') {
      return [
        { id: 'overview', label: 'Overview', path: '/admin', icon: <HomeIcon className="h-5 w-5" /> },
        {
          id: 'dispatch',
          label: 'Dispatch & Map',
          path: '/admin?section=dispatch',
          icon: <FlowWorkspaceIcon className="h-5 w-5" />,
        },
        {
          id: 'security',
          label: 'Security & Usage',
          path: '/admin?section=security',
          icon: <ShieldIcon className="h-5 w-5" />,
        },
        { id: 'map', label: 'Live Map', path: '/', icon: <GpsPinIcon className="h-5 w-5" /> },
        { id: 'offers', label: 'Local Offers', path: '/offers', icon: <ActivityIcon className="h-5 w-5" /> },
        { id: 'settings', label: 'Settings', path: '/settings', icon: <SettingsIcon className="h-5 w-5" /> },
      ];
    }

    return [
      { id: 'map', label: 'Live Map', path: '/', icon: <GpsPinIcon className="h-5 w-5" /> },
      { id: 'home', label: 'Feed', path: '/home', icon: <HomeIcon className="h-5 w-5" /> },
      { id: 'offers', label: 'Offers', path: '/offers', icon: <FlowWorkspaceIcon className="h-5 w-5" /> },
      { id: 'activity', label: 'Activity', path: '/activity', icon: <ActivityIcon className="h-5 w-5" /> },
      { id: 'settings', label: 'Settings', path: '/settings', icon: <SettingsIcon className="h-5 w-5" /> },
    ];
  }, [user.role]);

  const mobileNavItems = useMemo<NavItem[]>(() => {
    if (user.role === 'admin') {
      return [
        { id: 'overview', label: 'Admin', path: '/admin', icon: <HomeIcon className="h-5 w-5" /> },
        { id: 'map', label: 'Map', path: '/', icon: <GpsPinIcon className="h-5 w-5" /> },
        { id: 'offers', label: 'Offers', path: '/offers', icon: <FlowWorkspaceIcon className="h-5 w-5" /> },
        { id: 'settings', label: 'Settings', path: '/settings', icon: <SettingsIcon className="h-5 w-5" /> },
      ];
    }

    return [
      { id: 'map', label: 'Map', path: '/', icon: <GpsPinIcon className="h-5 w-5" /> },
      { id: 'home', label: 'Feed', path: '/home', icon: <HomeIcon className="h-5 w-5" /> },
      { id: 'offers', label: 'Offers', path: '/offers', icon: <FlowWorkspaceIcon className="h-5 w-5" /> },
      { id: 'settings', label: 'Settings', path: '/settings', icon: <SettingsIcon className="h-5 w-5" /> },
    ];
  }, [user.role]);

  const isMapRoute =
    location.pathname === '/' ||
    location.pathname === '/map' ||
    location.pathname === '/routes' ||
    location.pathname === '/freeflow';

  const isCameraOrLoginRoute =
    location.pathname === '/login' ||
    location.pathname === '/report' ||
    location.pathname === '/freeflow/report';

  const hideMobileDock =
    isCameraOrLoginRoute ||
    location.pathname.startsWith('/admin') ||
    location.pathname.startsWith('/freeflow/admin');

  const activeIndex = Math.max(
    0,
    desktopNavItems.findIndex((item) =>
      isNavItemActive(item.path, location.pathname, location.search),
    ),
  );

  const handleLogout = async () => {
    setAvatarOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  };

  const configBanner = showSupabaseBanner ? (
    <div
      role="status"
      className="pointer-events-auto fixed top-3 left-1/2 z-50 flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-2 rounded-full border border-amber-300/80 bg-amber-50/90 px-3.5 py-1.5 text-xs font-medium text-amber-950 shadow-sm backdrop-blur-md"
    >
      <span className="truncate">{supabaseConfigMessage}</span>
      <button
        type="button"
        onClick={() => setBannerDismissed(true)}
        aria-label="Dismiss Supabase configuration notice"
        className="shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-bold text-amber-900 hover:bg-amber-200/60"
      >
        ×
      </button>
    </div>
  ) : null;

  const mobileDock = !hideMobileDock ? (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-3 left-3 right-3 z-40 mx-auto flex max-w-md items-center justify-between rounded-full px-2 py-1.5 glass-surface-elevated lg:hidden"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      {mobileNavItems.slice(0, 2).map((item) => {
        const active = isNavItemActive(item.path, location.pathname, location.search);
        return (
          <Link
            key={item.id}
            to={item.path}
            className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1 text-[11px] font-medium transition ${
              active
                ? 'bg-white/70 font-semibold text-sky-700 shadow-sm'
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
        aria-label="Snap live camera report"
        className="spring-press mx-1 flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-600/35"
      >
        <PlusIcon className="h-6 w-6" />
      </button>

      {mobileNavItems.slice(2).map((item) => {
        const active = isNavItemActive(item.path, location.pathname, location.search);
        return (
          <Link
            key={item.id}
            to={item.path}
            className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1 text-[11px] font-medium transition ${
              active
                ? 'bg-white/70 font-semibold text-sky-700 shadow-sm'
                : 'text-secondary-ink'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  ) : null;

  if (isCameraOrLoginRoute || isMapRoute) {
    return (
      <>
        <div className="ambient-mesh" />
        {configBanner}
        {children}
        {mobileDock}
        <ToastViewport />
      </>
    );
  }

  const brandHomePath = user.role === 'admin' ? '/admin' : '/';

  return (
    <div className="relative min-h-screen w-full">
      <div className="ambient-mesh" />

      {/* Desktop Floating Glass Sidebar */}
      <aside className="fixed left-4 top-4 bottom-4 z-30 hidden w-64 flex-col justify-between rounded-[30px] p-4 lg:flex glass-surface">
        <div>
          <div className="flex items-center justify-between px-2 py-1">
            <Link to={brandHomePath} className="flex items-center gap-2.5">
              <FreeFlowMark className="h-9 w-9 shadow-sm" />
              <div>
                <span className="text-primary-ink block text-base font-bold tracking-tight">
                  FreeFlow
                </span>
                <span className="text-secondary-ink block text-[11px] font-medium">
                  {user.role === 'admin' ? 'Admin Control' : 'Civic Flow OS'}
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
            {desktopNavItems.map((item) => {
              const active = isNavItemActive(item.path, location.pathname, location.search);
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

        {/* User / Admin Avatar Footer + Sign In / Logout Action */}
        <div className="relative space-y-2">
          {avatarOpen ? (
            <div className="glass-surface-elevated absolute bottom-24 left-0 right-0 rounded-2xl p-2 shadow-xl">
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
                Switch Account / Role
              </button>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="block w-full rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-500/10"
                >
                  Logout
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAvatarOpen((prev) => !prev)}
              className="glass-control flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2.5 text-left"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 via-sky-500 to-cyan-400 text-xs font-bold text-slate-900 shadow-sm">
                {user.avatarInitials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-primary-ink truncate text-xs font-semibold">{user.name}</p>
                <p className="text-secondary-ink truncate text-[11px]">
                  {user.role === 'admin'
                    ? 'Administrator'
                    : isAuthenticated
                      ? 'Citizen User'
                      : 'Guest Citizen'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                isAuthenticated ? void handleLogout() : navigate('/login')
              }
              title={isAuthenticated ? 'Logout' : 'Sign in'}
              aria-label={isAuthenticated ? 'Logout' : 'Sign in'}
              className="glass-control spring-press flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-rose-700 hover:bg-rose-500/10"
            >
              <LogoutIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Viewport */}
      {configBanner}
      <main className="mx-auto min-h-screen w-full max-w-[1440px] px-4 pt-4 pb-28 sm:px-6 lg:pl-72 lg:pr-6 lg:pt-5 lg:pb-8">
        {children}
      </main>

      {mobileDock}
      <ToastViewport />
    </div>
  );
}
