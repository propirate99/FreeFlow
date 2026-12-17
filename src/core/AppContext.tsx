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
import type { AppPreferences, AppThemeMode, AuthUser } from './types';

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface AppContextValue {
  preferences: AppPreferences;
  resolvedTheme: 'light' | 'dark';
  updatePreference: <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => void;
  user: AuthUser;
  signInWithProvider: (provider: 'apple' | 'google') => Promise<void>;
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

const DEFAULT_USER: AuthUser = {
  id: 'civic-guest-01',
  name: 'Alex Rivera',
  email: 'alex.rivera@freeflow.city',
  provider: 'apple',
  avatarInitials: 'AR',
};

const PREFS_STORAGE_KEY = 'freeflow_prefs_v1';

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

export function AppProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState<AppPreferences>(loadStoredPreferences);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );
  const [user, setUser] = useState<AuthUser>(DEFAULT_USER);
  const [commandOpen, setCommandOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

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
    async (provider: 'apple' | 'google') => {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: window.location.origin },
        });
        if (error) {
          pushToast(error.message, 'error');
          return;
        }
      }
      setUser({
        id: `demo-${provider}`,
        name: 'Alex Rivera',
        email: provider === 'apple' ? 'alex@icloud.com' : 'alex.rivera@gmail.com',
        provider,
        avatarInitials: 'AR',
      });
      pushToast(
        `Signed in with ${provider === 'apple' ? 'Apple' : 'Google'}`,
        'success',
      );
    },
    [pushToast],
  );

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    setUser({
      id: 'guest',
      name: 'Guest Citizen',
      email: 'guest@freeflow.city',
      provider: 'guest',
      avatarInitials: 'GC',
    });
    pushToast('Signed out of FreeFlow', 'info');
  }, [pushToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      preferences,
      resolvedTheme,
      updatePreference,
      user,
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
