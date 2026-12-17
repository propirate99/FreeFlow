import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  AppleLogoIcon,
  FreeFlowMark,
  GoogleLogoIcon,
} from '../../components/Icons';
import { useApp } from '../../core/AppContext';

export function LoginScreen() {
  const navigate = useNavigate();
  const { signInWithProvider } = useApp();
  const [busyProvider, setBusyProvider] = useState<'apple' | 'google' | null>(null);

  const handleLogin = async (provider: 'apple' | 'google') => {
    setBusyProvider(provider);
    try {
      await signInWithProvider(provider);
      navigate('/');
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="glass-surface-elevated w-full max-w-md rounded-[36px] p-8 sm:p-10">
        <div className="flex flex-col items-center text-center">
          <FreeFlowMark className="h-14 w-14 shadow-lg" />
          <h1 className="text-primary-ink mt-5 text-3xl font-bold tracking-tight">
            FreeFlow
          </h1>
          <p className="text-secondary-ink mt-1.5 text-sm">
            Sign in to continue
          </p>
        </div>

        <div className="mt-8 space-y-3">
          <button
            type="button"
            disabled={busyProvider !== null}
            onClick={() => void handleLogin('apple')}
            className="spring-press flex w-full items-center justify-center gap-3 rounded-full bg-[#1C1C1E] px-6 py-3.5 text-sm font-semibold text-white shadow-lg transition hover:bg-black disabled:opacity-60"
          >
            <AppleLogoIcon className="h-4 w-4" />
            <span>
              {busyProvider === 'apple' ? 'Signing in…' : 'Continue with Apple'}
            </span>
          </button>

          <button
            type="button"
            disabled={busyProvider !== null}
            onClick={() => void handleLogin('google')}
            className="glass-control spring-press flex w-full items-center justify-center gap-3 rounded-full bg-white/75 px-6 py-3.5 text-sm font-semibold text-[#1C1C1E] shadow-sm transition hover:bg-white disabled:opacity-60"
          >
            <GoogleLogoIcon className="h-4 w-4" />
            <span>
              {busyProvider === 'google' ? 'Signing in…' : 'Continue with Google'}
            </span>
          </button>
        </div>

        <div className="mt-8 flex items-center justify-center gap-4 text-xs text-secondary-ink">
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="hover:text-primary-ink hover:underline"
          >
            Terms of Service
          </button>
          <span aria-hidden="true">•</span>
          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="hover:text-primary-ink hover:underline"
          >
            Privacy Policy
          </button>
        </div>
      </div>
    </div>
  );
}
