import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../supabase';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) {
      setUser(null);
      setLoading(false);
      return;
    }

    const client = supabase;
    let mounted = true;

    void client.auth.getUser().then(async ({ data }) => {
      if (!mounted) return;
      if (data.user) {
        const { data: profile } = await client
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .maybeSingle();

        if (!mounted) return;
        const email = data.user.email ?? '';
        const fullName = String(
          profile?.full_name ??
            data.user.user_metadata?.full_name ??
            (email.includes('@') ? email.split('@')[0] : 'Citizen'),
        );
        setUser({
          id: data.user.id,
          email,
          full_name: fullName,
          avatar_initials: profile?.avatar_initials ?? fullName.slice(0, 2).toUpperCase(),
          provider: profile?.provider ?? String(data.user.app_metadata?.provider ?? 'email'),
          reward_points: profile?.reward_points ?? 0,
          verified_reports_count: profile?.verified_reports_count ?? 0,
          total_active_seconds: profile?.total_active_seconds ?? 0,
          last_seen_at: profile?.last_seen_at ?? new Date().toISOString(),
        });
      } else {
        setUser(null);
      }
      if (mounted) setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, []);

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    setUser(null);
  };

  return createElement(
    AuthContext.Provider,
    { value: { user, loading, signOut } },
    children,
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
