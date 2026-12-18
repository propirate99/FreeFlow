import type { AdminDemoSession } from './types';

export const ADMIN_DEMO_DURATION_MS = 30 * 60_000;

export const PUBLIC_PATHS = new Set(['/', '/map', '/routes', '/freeflow', '/login', '/privacy']);

export function isAdminDemoActive(
  adminDemo: AdminDemoSession | null | undefined,
  nowMs = Date.now(),
): boolean {
  return Boolean(adminDemo && adminDemo.active && adminDemo.expiresAt > nowMs);
}

export function buildUserAuthRedirect(pathname: string, search = ''): string {
  const nextPath = `${pathname}${search}`;
  return `/login?next=${encodeURIComponent(nextPath)}&locked=1`;
}

export function buildAdminAuthRedirect(pathname: string, search = ''): string {
  const nextPath = `${pathname}${search}`;
  return `/login?tab=admin&next=${encodeURIComponent(nextPath)}`;
}
