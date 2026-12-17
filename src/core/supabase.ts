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
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
