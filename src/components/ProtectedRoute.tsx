import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useApp } from '../core/AppContext';
import {
  buildAdminAuthRedirect,
  buildUserAuthRedirect,
  isAdminDemoActive,
} from '../core/authGuards';
import { GlassCardSkeleton } from './GlassSkeleton';

export function RequireUserAuth({ children }: { children: ReactNode }) {
  const { user, authLoading } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div className="mx-auto max-w-xl p-6 pt-16">
        <GlassCardSkeleton count={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to={buildUserAuthRedirect(location.pathname, location.search)}
        replace
      />
    );
  }

  return <>{children}</>;
}

export function RequireAdminAuth({ children }: { children: ReactNode }) {
  const { adminDemo } = useApp();
  const location = useLocation();

  if (!isAdminDemoActive(adminDemo)) {
    return (
      <Navigate
        to={buildAdminAuthRedirect(location.pathname, location.search)}
        replace
      />
    );
  }

  return <>{children}</>;
}
