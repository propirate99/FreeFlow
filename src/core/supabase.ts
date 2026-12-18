import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const hasValidUrl = Boolean(
  supabaseUrl &&
    (supabaseUrl.startsWith('https://') || supabaseUrl.startsWith('http://')) &&
    !supabaseUrl.includes('your-project-ref') &&
    !supabaseUrl.includes('<'),
);

const hasValidKey = Boolean(
  supabaseAnonKey &&
    supabaseAnonKey.length > 12 &&
    !supabaseAnonKey.includes('your-supabase-anon-key') &&
    !supabaseAnonKey.includes('<'),
);

export const isSupabaseConfigured = hasValidUrl && hasValidKey;

export const supabaseConfigMessage = isSupabaseConfigured
  ? null
  : 'Supabase not configured — running in local Demo Mode.';

export function makeUniqueChannelName(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(supabaseUrl as string, supabaseAnonKey as string, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

/**
 * Pure helper computing a clean base redirect URL (without `#` or `/login`)
 * for Supabase PKCE OAuth and email verification links.
 */
export function resolveAuthRedirectUrl(
  origin: string,
  pathname: string,
  baseUrl: string,
): string {
  let basePath = baseUrl.startsWith('/') ? baseUrl : '/';
  if (basePath === '/' && pathname.startsWith('/FreeFlow')) {
    basePath = '/FreeFlow/';
  }
  const normalizedPath = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${origin.replace(/\/+$/, '')}${normalizedPath}`;
}

/**
 * Returns the app's base origin+path (never containing `#` or `/login`), so OAuth
 * providers and email magic-link redirects land cleanly under both localhost and
 * `/FreeFlow/` on GitHub Pages without colliding with router paths.
 */
export interface AuthProvidersStatus {
  google: boolean;
  apple: boolean;
  email: boolean;
}

export function parseAuthProvidersSettings(raw: unknown): AuthProvidersStatus | null {
  if (!raw || typeof raw !== 'object') return null;
  const external = (raw as { external?: Record<string, unknown> }).external;
  if (!external || typeof external !== 'object') return null;
  return {
    google: Boolean(external.google),
    apple: Boolean(external.apple),
    email: external.email !== false,
  };
}

/**
 * Checks public Supabase GoTrue `/auth/v1/settings` before redirecting away
 * from the PWA so un-enabled OAuth providers never strand users on a raw
 * HTTP 400 JSON error page.
 */
export async function fetchAuthProvidersStatus(
  timeoutMs = 2500,
): Promise<AuthProvidersStatus | null> {
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey) return null;
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const base = supabaseUrl.replace(/\/+$/, '');
    const res = await fetch(`${base}/auth/v1/settings`, {
      method: 'GET',
      headers: { apikey: supabaseAnonKey },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    return parseAuthProvidersSettings(json);
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export function getAuthRedirectUrl(): string {
  const rawBase = import.meta.env.BASE_URL || '/';
  if (typeof window === 'undefined') {
    return rawBase.startsWith('/') ? rawBase : '/';
  }
  return resolveAuthRedirectUrl(
    window.location.origin,
    window.location.pathname,
    rawBase,
  );
}
