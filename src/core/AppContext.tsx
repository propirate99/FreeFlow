import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isSupabaseConfigured, supabase } from './supabase';
import type { AccountRole, AppPreferences, AppThemeMode, AuthUser } from './types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export interface SignInIdentity {
  email?: string;
  name?: string;
}

interface AppContextValue {
  preferences: AppPreferences;
  resolvedTheme: 'light' | 'dark';
  updatePreference: <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => void;
  user: AuthUser;
  isAuthenticated: boolean;
  signInWithProvider: (
    provider: 'apple' | 'google' | 'credentials',
    role?: AccountRole,
    identity?: SignInIdentity,
  ) => Promise<AuthUser>;
  signOut: () => Promise<void>;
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

const GUEST_USER: AuthUser = {
  id: 'guest',
  name: 'Guest Citizen',
  email: 'guest@freeflow.city',
  provider: 'guest',
  role: 'user',
  avatarInitials: 'GC',
};

const PREFS_STORAGE_KEY = 'freeflow_prefs_v1';
const AUTH_STORAGE_KEY = 'freeflow_auth_session_v1';

const AppContext = createContext<AppContextValue | null>(null);

function loadStoredPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return { ...DEFAULT_PREFERENCES, ...parsed };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function loadStoredSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (
      typeof parsed.id === 'string' &&
      typeof parsed.name === 'string' &&
      typeof parsed.email === 'string' &&
      (parsed.role === 'admin' || parsed.role === 'user') &&
      parsed.provider !== 'guest'
    ) {
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        role: parsed.role,
        provider: parsed.provider ?? 'credentials',
        avatarInitials:
          typeof parsed.avatarInitials === 'string' && parsed.avatarInitials
            ? parsed.avatarInitials
            : 'FF',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AppPreferences>(loadStoredPreferences);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [session, setSession] = useState<AuthUser | null>(loadStoredSession);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const user = session ?? GUEST_USER;
  const isAuthenticated = session !== null;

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

  const updatePreference = useCallback(
    <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => {
      setPreferences((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const signInWithProvider = useCallback(
    async (
      provider: 'apple' | 'google' | 'credentials',
      role: AccountRole = 'user',
      identity?: SignInIdentity,
    ): Promise<AuthUser> => {
      const defaultName = role === 'admin' ? 'Vishnu G' : 'Alex Rivera';
      const defaultEmail =
        role === 'admin'
          ? 'vishnu.g@freeflow.city'
          : provider === 'apple'
            ? 'alex@icloud.com'
            : provider === 'google'
              ? 'alex.rivera@gmail.com'
              : 'citizen@freeflow.city';

      const email = identity?.email?.trim() || defaultEmail;
      const derivedFromEmail = email.includes('@') ? email.split('@')[0].replace(/[._-]+/g, ' ') : '';
      const rawName = identity?.name?.trim() || (identity?.email ? derivedFromEmail : defaultName);
      const formattedName = rawName
        .split(/\s+/)
        .filter(Boolean)
        .map((part) => part[0].toUpperCase() + part.slice(1))
        .join(' ') || defaultName;

      const nextUser: AuthUser = {
        id: `${role}-${provider}-${Date.now()}`,
        name: formattedName,
        email,
        provider,
        role,
        avatarInitials: computeInitials(formattedName),
      };

      try {
        localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextUser));
      } catch {
        // Ignore storage quota issues
      }
      setSession(nextUser);

      const roleLabel = role === 'admin' ? 'Administrator' : 'Citizen User';
      const providerLabel =
        provider === 'apple' ? 'Apple' : provider === 'google' ? 'Google' : 'FreeFlow ID';
      pushToast(`Signed in as ${roleLabel} via ${providerLabel}`, 'success');
      return nextUser;
    },
    [pushToast],
  );

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => undefined);
    }
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    setSession(null);
    setCommandOpen(false);
    pushToast('Signed out of FreeFlow', 'info');
  }, [pushToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      preferences,
      resolvedTheme,
      updatePreference,
      user,
      isAuthenticated,
      signInWithProvider,
      signOut,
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
      isAuthenticated,
      signInWithProvider,
      signOut,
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
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

export type { AppThemeMode };
