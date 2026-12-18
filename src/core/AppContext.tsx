import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ADMIN_DEMO_DURATION_MS, isAdminDemoActive } from './authGuards';
import {
  fetchAuthProvidersStatus,
  getAuthRedirectUrl,
  isSupabaseConfigured,
  supabase,
} from './supabase';
import type {
  AdminDemoSession,
  AppPreferences,
  AppThemeMode,
  UserProfile,
} from './types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface AppContextValue {
  preferences: AppPreferences;
  resolvedTheme: 'light' | 'dark';
  updatePreference: <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => void;

  // Real authenticated user (null when logged out — NO demo citizen bypass)
  user: UserProfile | null;
  authLoading: boolean;
  sessionElapsedSeconds: number;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, fullName: string) => Promise<'signed_in' | 'check_email'>;
  sendEmailOtp: (email: string) => Promise<void>;
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  signInWithProvider: (provider: 'apple' | 'google', nextPath?: string) => Promise<void>;
  signOut: () => Promise<void>;

  // Timed Admin Demo ONLY (30 minutes)
  adminDemo: AdminDemoSession | null;
  isAdminActive: boolean;
  adminSecondsRemaining: number;
  startAdminDemo: () => void;
  endAdminDemo: () => void;

  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  toasts: ToastItem[];
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'light',
  glassBlur: 28,
  pushAlerts: true,
  slaEscalations: true,
  preciseGpsTelemetry: true,
  anonymousReporting: false,
};

const PREFS_STORAGE_KEY = 'freeflow_prefs_v1';
const LEGACY_AUTH_KEY = 'freeflow_auth_session_v1';
const ADMIN_DEMO_KEY = 'freeflow_admin_demo_session_v1';
const AUTH_NEXT_KEY = 'freeflow_auth_next';

const AppContext = createContext<AppContextValue | null>(null);

function loadStoredPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...(JSON.parse(raw) as Partial<AppPreferences>) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function loadAdminDemo(): AdminDemoSession | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_DEMO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminDemoSession;
    if (!isAdminDemoActive(parsed)) {
      sessionStorage.removeItem(ADMIN_DEMO_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function makeInitials(name: string, email: string): string {
  const clean = name.replace(/[^a-zA-Z ]/g, '').trim();
  if (clean) {
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase() || 'FF';
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `00000000-0000-4000-8000-${Date.now().toString().padStart(12, '0').slice(-12)}`;
}

function normalizeProfileRow(
  row: {
    id: string;
    email?: string | null;
    full_name?: string | null;
    avatar_initials?: string | null;
    provider?: string | null;
    reward_points?: number | null;
    verified_reports_count?: number | null;
    total_active_seconds?: number | null;
    last_seen_at?: string | null;
  },
  fallbackEmail: string,
  fallbackName: string,
  fallbackProvider: string,
): UserProfile {
  const email = row.email ?? fallbackEmail;
  const full_name = row.full_name ?? fallbackName;
  const initials = row.avatar_initials || makeInitials(full_name, email);
  return {
    id: row.id,
    email,
    full_name,
    avatar_initials: initials,
    provider: row.provider ?? fallbackProvider,
    reward_points: row.reward_points ?? 0,
    verified_reports_count: row.verified_reports_count ?? 0,
    total_active_seconds: row.total_active_seconds ?? 0,
    last_seen_at: row.last_seen_at ?? new Date().toISOString(),
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AppPreferences>(loadStoredPreferences);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [sessionElapsedSeconds, setSessionElapsedSeconds] = useState<number>(0);

  const [adminDemo, setAdminDemo] = useState<AdminDemoSession | null>(loadAdminDemo);
  const [adminSecondsRemaining, setAdminSecondsRemaining] = useState<number>(0);

  const [commandOpen, setCommandOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const sessionIdRef = useRef<string>(createUuid());

  // Purge any leftover pre-upgrade fake local user session
  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_AUTH_KEY);
    } catch {
      // Ignore storage error
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' = useMemo(() => {
    if (preferences.theme === 'auto') {
      return systemDark ? 'dark' : 'light';
    }
    return preferences.theme;
  }, [preferences.theme, systemDark]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.style.setProperty('--glass-blur', `${preferences.glassBlur}px`);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota issues
    }
  }, [preferences, resolvedTheme]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  // Load real Supabase Auth session + subscribe to profiles table in real time
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setUser(null);
      setAuthLoading(false);
      return;
    }

    const client = supabase;
    let mounted = true;
    let profileChannel: ReturnType<typeof client.channel> | null = null;
    const initialSearchParams = new URLSearchParams(window.location.search);
    let waitingForPkceCode = initialSearchParams.has('code');

    const cleanOAuthQueryParams = () => {
      const params = new URLSearchParams(window.location.search);
      if (
        !params.has('code') &&
        !params.has('state') &&
        !params.has('error') &&
        !params.has('error_code') &&
        !params.has('error_description') &&
        !params.has('flow_id')
      ) {
        return;
      }
      ['code', 'state', 'error', 'error_code', 'error_description', 'flow_id'].forEach((k) =>
        params.delete(k),
      );
      const remainingQuery = params.toString();
      const cleanUrl = `${window.location.origin}${window.location.pathname}${
        remainingQuery ? `?${remainingQuery}` : ''
      }${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
    };

    const urlError =
      initialSearchParams.get('error_description') ?? initialSearchParams.get('error');
    if (urlError) {
      pushToast(urlError, 'error');
      waitingForPkceCode = false;
      cleanOAuthQueryParams();
    }

    // Safety fallback: never leave authLoading stuck if PKCE redirect exchange fails
    const pkceTimeoutId = waitingForPkceCode
      ? window.setTimeout(() => {
          if (!mounted) return;
          waitingForPkceCode = false;
          cleanOAuthQueryParams();
          setAuthLoading(false);
        }, 4000)
      : null;

    const loadOrCreateProfile = async (authUser: {
      id: string;
      email?: string;
      user_metadata?: Record<string, unknown>;
      app_metadata?: Record<string, unknown>;
    }) => {
      const email = authUser.email ?? '';
      const fallbackName = String(
        authUser.user_metadata?.full_name ??
          authUser.user_metadata?.name ??
          (email.includes('@') ? email.split('@')[0] : 'Citizen'),
      );
      const fallbackProvider = String(authUser.app_metadata?.provider ?? 'email');
      const initials = makeInitials(fallbackName, email);

      const { data } = await client
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      if (!mounted) return;

      if (data) {
        setUser(normalizeProfileRow(data, email, fallbackName, fallbackProvider));
      } else {
        const nowIso = new Date().toISOString();
        const fallbackProfile: UserProfile = {
          id: authUser.id,
          email,
          full_name: fallbackName,
          avatar_initials: initials,
          provider: fallbackProvider,
          reward_points: 0,
          verified_reports_count: 0,
          total_active_seconds: 0,
          last_seen_at: nowIso,
        };
        setUser(fallbackProfile);
        void client.from('profiles').upsert({
          id: authUser.id,
          email,
          full_name: fallbackName,
          avatar_initials: initials,
          provider: fallbackProvider,
          last_seen_at: nowIso,
        });
      }

      if (profileChannel) {
        void client.removeChannel(profileChannel);
      }
      profileChannel = client
        .channel(`profile-${authUser.id}`)
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${authUser.id}`,
          },
          (payload) => {
            if (!mounted) return;
            const row = payload.new as Partial<UserProfile> & { id: string };
            setUser((prev) =>
              normalizeProfileRow(
                row,
                prev?.email ?? email,
                prev?.full_name ?? fallbackName,
                prev?.provider ?? fallbackProvider,
              ),
            );
          },
        )
        .subscribe();
    };

    void client.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data.session?.user) {
        waitingForPkceCode = false;
        cleanOAuthQueryParams();
        await loadOrCreateProfile(data.session.user);
        if (mounted) setAuthLoading(false);
      } else {
        setUser(null);
        // Keep authLoading true while GoTrueClient finishes automatic PKCE ?code= exchange
        if (mounted && !waitingForPkceCode) {
          setAuthLoading(false);
        }
      }
    });

    const { data: authSub } = client.auth.onAuthStateChange(
      async (event, session) => {
        if (!mounted) return;
        if (session?.user) {
          if (event === 'SIGNED_IN' || event === 'INITIAL_SESSION') {
            waitingForPkceCode = false;
            if (pkceTimeoutId !== null) window.clearTimeout(pkceTimeoutId);
            cleanOAuthQueryParams();
          }
          sessionIdRef.current = createUuid();
          setSessionElapsedSeconds(0);
          await loadOrCreateProfile(session.user);
        } else {
          setUser(null);
          setSessionElapsedSeconds(0);
          if (profileChannel) {
            void client.removeChannel(profileChannel);
            profileChannel = null;
          }
          if (event === 'INITIAL_SESSION' && waitingForPkceCode) {
            waitingForPkceCode = false;
            cleanOAuthQueryParams();
          }
        }
        if (mounted) setAuthLoading(false);
      },
    );

    return () => {
      mounted = false;
      if (pkceTimeoutId !== null) window.clearTimeout(pkceTimeoutId);
      authSub.subscription.unsubscribe();
      if (profileChannel) {
        void client.removeChannel(profileChannel);
      }
    };
  }, [pushToast]);

  // Real-time session time-usage tracker + 30s DB heartbeat for signed-in users
  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;

    const secondTimer = window.setInterval(() => {
      setSessionElapsedSeconds((s) => s + 1);
    }, 1000);

    const heartbeatTimer = window.setInterval(() => {
      if (isSupabaseConfigured && supabase) {
        void supabase.rpc('record_session_heartbeat', {
          p_session_id: sessionIdRef.current,
          p_delta_seconds: 30,
        });
      }
    }, 30_000);

    return () => {
      window.clearInterval(secondTimer);
      window.clearInterval(heartbeatTimer);
    };
  }, [user?.id]);

  // Timed Admin Demo countdown (30m)
  useEffect(() => {
    if (!adminDemo) {
      setAdminSecondsRemaining(0);
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.floor((adminDemo.expiresAt - Date.now()) / 1000));
      setAdminSecondsRemaining(rem);
      if (rem <= 0) {
        sessionStorage.removeItem(ADMIN_DEMO_KEY);
        setAdminDemo(null);
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [adminDemo]);

  const updatePreference = useCallback(
    <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => {
      setPreferences((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Supabase Auth is not configured (VITE_SUPABASE_URL / ANON_KEY missing).');
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      pushToast('Signed in successfully', 'success');
    },
    [pushToast],
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
    ): Promise<'signed_in' | 'check_email'> => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Supabase Auth is not configured (VITE_SUPABASE_URL / ANON_KEY missing).');
      }
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName.trim() || email.split('@')[0] },
          emailRedirectTo: getAuthRedirectUrl(),
        },
      });
      if (error) throw new Error(error.message);
      if (data.session) {
        pushToast('Account created and signed in!', 'success');
        return 'signed_in';
      }
      return 'check_email';
    },
    [pushToast],
  );

  const sendEmailOtp = useCallback(async (email: string) => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase Auth is not configured (VITE_SUPABASE_URL / ANON_KEY missing).');
    }
    const normalized = email.trim().toLowerCase();
    const { error } = await supabase.auth.signInWithOtp({
      email: normalized,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: getAuthRedirectUrl(),
      },
    });
    if (error) throw new Error(error.message);
  }, []);

  const verifyEmailOtp = useCallback(
    async (email: string, token: string) => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Supabase Auth is not configured (VITE_SUPABASE_URL / ANON_KEY missing).');
      }
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: token.replace(/\D/g, '').slice(0, 6),
        type: 'email',
      });
      if (error) throw new Error(error.message);
      pushToast('Signed in successfully!', 'success');
    },
    [pushToast],
  );

  const signInWithProvider = useCallback(
    async (provider: 'apple' | 'google', nextPath = '/') => {
      if (!isSupabaseConfigured || !supabase) {
        throw new Error('Supabase Auth is not configured (VITE_SUPABASE_URL / ANON_KEY missing).');
      }
      try {
        if (nextPath && nextPath !== '/login') {
          sessionStorage.setItem(AUTH_NEXT_KEY, nextPath);
        }
      } catch {
        // Ignore storage error
      }

      const providerStatus = await fetchAuthProvidersStatus();
      if (providerStatus && !providerStatus[provider]) {
        throw new Error('Unsupported provider: provider is not enabled');
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: getAuthRedirectUrl(),
          skipBrowserRedirect: true,
          queryParams:
            provider === 'google'
              ? { access_type: 'offline', prompt: 'select_account' }
              : undefined,
        },
      });
      if (error) throw new Error(error.message);
      if (!data?.url) {
        throw new Error('OAuth redirect URL was not returned by Supabase.');
      }

      let isFramed = false;
      try {
        isFramed = window.top !== window.self;
      } catch {
        isFramed = true;
      }

      if (isFramed) {
        window.open(data.url, '_blank', 'noopener,noreferrer');
      } else {
        window.location.assign(data.url);
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    setUser(null);
    setSessionElapsedSeconds(0);
    setCommandOpen(false);
    pushToast('Signed out of FreeFlow', 'info');
  }, [pushToast]);

  const startAdminDemo = useCallback(() => {
    const next: AdminDemoSession = {
      active: true,
      expiresAt: Date.now() + ADMIN_DEMO_DURATION_MS,
    };
    try {
      sessionStorage.setItem(ADMIN_DEMO_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    setAdminDemo(next);
    pushToast('Admin Demo session started (30 min)', 'success');
  }, [pushToast]);

  const endAdminDemo = useCallback(() => {
    try {
      sessionStorage.removeItem(ADMIN_DEMO_KEY);
    } catch {
      // Ignore storage error
    }
    setAdminDemo(null);
    setCommandOpen(false);
    pushToast('Admin Demo session ended', 'info');
  }, [pushToast]);

  const isAdminActive = useMemo(() => isAdminDemoActive(adminDemo), [adminDemo]);

  const value = useMemo<AppContextValue>(
    () => ({
      preferences,
      resolvedTheme,
      updatePreference,
      user,
      authLoading,
      sessionElapsedSeconds,
      signInWithEmail,
      signUpWithEmail,
      sendEmailOtp,
      verifyEmailOtp,
      signInWithProvider,
      signOut,
      adminDemo,
      isAdminActive,
      adminSecondsRemaining,
      startAdminDemo,
      endAdminDemo,
      commandOpen,
      setCommandOpen,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      preferences,
      resolvedTheme,
      updatePreference,
      user,
      authLoading,
      sessionElapsedSeconds,
      signInWithEmail,
      signUpWithEmail,
      sendEmailOtp,
      verifyEmailOtp,
      signInWithProvider,
      signOut,
      adminDemo,
      isAdminActive,
      adminSecondsRemaining,
      startAdminDemo,
      endAdminDemo,
      commandOpen,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export type { AppThemeMode };
