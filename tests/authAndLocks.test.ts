import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ADMIN_DEMO_DURATION_MS,
  PUBLIC_PATHS,
  buildAdminAuthRedirect,
  buildUserAuthRedirect,
  isAdminDemoActive,
} from '../src/core/authGuards';
import {
  formatCountdownMmSs,
  formatDurationCompact,
} from '../src/core/formatDuration';
import {
  parseAuthProvidersSettings,
  resolveAuthRedirectUrl,
} from '../src/core/supabase';

describe('Real-time auth guards and duration formatting', () => {
  it('formats session elapsed seconds and countdown strings cleanly', () => {
    expect(formatDurationCompact(0)).toBe('00m 00s');
    expect(formatDurationCompact(252)).toBe('04m 12s');
    expect(formatDurationCompact(3905)).toBe('1h 05m');
    expect(formatCountdownMmSs(1799)).toBe('29:59');
    expect(formatCountdownMmSs(-10)).toBe('00:00');
  });

  it('enforces 30-minute expiration window on Admin Demo sessions', () => {
    const now = 1_750_000_000_000;
    expect(ADMIN_DEMO_DURATION_MS).toBe(30 * 60_000);
    expect(isAdminDemoActive(null, now)).toBe(false);
    expect(isAdminDemoActive({ active: false, expiresAt: now + 60_000 }, now)).toBe(false);
    expect(isAdminDemoActive({ active: true, expiresAt: now - 1 }, now)).toBe(false);
    expect(isAdminDemoActive({ active: true, expiresAt: now }, now)).toBe(false);
    expect(isAdminDemoActive({ active: true, expiresAt: now + 1000 }, now)).toBe(true);
  });

  it('builds locked redirect URLs preserving query parameters and keeps map public', () => {
    expect(PUBLIC_PATHS.has('/')).toBe(true);
    expect(PUBLIC_PATHS.has('/map')).toBe(true);
    expect(PUBLIC_PATHS.has('/report')).toBe(false);
    expect(PUBLIC_PATHS.has('/settings')).toBe(false);
    expect(PUBLIC_PATHS.has('/home')).toBe(false);

    expect(buildUserAuthRedirect('/report', '')).toBe('/login?next=%2Freport&locked=1');
    expect(buildUserAuthRedirect('/settings', '?tab=privacy')).toBe(
      '/login?next=%2Fsettings%3Ftab%3Dprivacy&locked=1',
    );
    expect(buildAdminAuthRedirect('/admin', '?section=dispatch')).toBe(
      '/login?tab=admin&next=%2Fadmin%3Fsection%3Ddispatch',
    );
  });

  it('does not retain any fake guest or default demo citizen user bypasses', () => {
    const appCtxSource = readFileSync(
      resolve(process.cwd(), 'src/core/AppContext.tsx'),
      'utf8',
    );
    const loginSource = readFileSync(
      resolve(process.cwd(), 'src/features/auth/LoginScreen.tsx'),
      'utf8',
    );

    expect(appCtxSource).not.toContain('GUEST_USER');
    expect(loginSource).not.toContain('Continue as Citizen (Demo)');
  });

  it('builds PKCE OAuth redirect URLs without hash fragments or /login subpaths', () => {
    const localRedirect = resolveAuthRedirectUrl('http://localhost:5173', '/login', '/');
    expect(localRedirect).toBe('http://localhost:5173/');
    expect(localRedirect).not.toContain('#');

    const pagesRedirect = resolveAuthRedirectUrl(
      'https://propirate99.github.io',
      '/FreeFlow/login',
      '/FreeFlow/',
    );
    expect(pagesRedirect).toBe('https://propirate99.github.io/FreeFlow/');

    const pagesFallbackRedirect = resolveAuthRedirectUrl(
      'https://propirate99.github.io',
      '/FreeFlow/',
      '/',
    );
    expect(pagesFallbackRedirect).toBe('https://propirate99.github.io/FreeFlow/');

    const supabaseSource = readFileSync(
      resolve(process.cwd(), 'src/core/supabase.ts'),
      'utf8',
    );
    expect(supabaseSource).toContain("flowType: 'pkce'");
    expect(supabaseSource).toContain('detectSessionInUrl: true');

    const appCtxSource = readFileSync(
      resolve(process.cwd(), 'src/core/AppContext.tsx'),
      'utf8',
    );
    expect(appCtxSource).not.toContain('exchangeCodeForSession');
    expect(appCtxSource).toContain('skipBrowserRedirect: true');

    const loginSource = readFileSync(
      resolve(process.cwd(), 'src/features/auth/LoginScreen.tsx'),
      'utf8',
    );
    expect(loginSource).toContain('Continue with Apple');
    expect(loginSource).toContain('Continue with Google');
    expect(loginSource).toContain("useState<VerifyMethod>('password')");
    expect(loginSource).toContain('Try 6-Digit Email Code Instead');
    expect(loginSource).not.toContain('disabled={busy || !isSupabaseConfigured}');
    expect(appCtxSource).toContain('fetchAuthProvidersStatus');

    const parsedDisabled = parseAuthProvidersSettings({
      external: { google: false, apple: false, email: true },
    });
    expect(parsedDisabled).toEqual({ google: false, apple: false, email: true });

    const parsedGoogleEnabled = parseAuthProvidersSettings({
      external: { google: true, apple: false, email: true },
    });
    expect(parsedGoogleEnabled).toEqual({ google: true, apple: false, email: true });
  });
});
