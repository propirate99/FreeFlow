import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "../supabase";
import type { UserProfile, UserRole } from "../types";

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  setDemoRole: (role: UserRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  setDemoRole: () => {},
  signOut: async () => {},
});

const DEFAULT_DEMO_USER: UserProfile = {
  id: "demo-citizen-og",
  role: "citizen",
  home_area: "Mysuru Central",
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(DEFAULT_DEMO_USER);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      if (data.user) {
        setUser({
          id: data.user.id,
          role: (data.user.user_metadata?.role as UserRole) ?? "citizen",
          home_area: data.user.user_metadata?.home_area as string | undefined,
        });
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, []);

  const setDemoRole = (role: UserRole) => {
    setUser((prev) => ({
      id: prev?.id ?? DEFAULT_DEMO_USER.id,
      role,
      home_area: prev?.home_area ?? DEFAULT_DEMO_USER.home_area,
    }));
  };

  const signOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(DEFAULT_DEMO_USER);
  };

  return createElement(
    AuthContext.Provider,
    { value: { user, loading, setDemoRole, signOut } },
    children,
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
