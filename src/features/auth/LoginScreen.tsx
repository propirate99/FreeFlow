import { useState, type FormEvent, type MouseEvent } from 'react';
import { useNavigate } from 'react-router';
import { AppleLogoIcon, GoogleLogoIcon, LogoutIcon } from '../../components/Icons';
import { useApp } from '../../core/AppContext';
import type { AccountRole } from '../../core/types';

function updateSheenOrigin(event: MouseEvent<HTMLElement>): void {
  const el = event.currentTarget;
  if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const mx = (((event.clientX - rect.left) / rect.width) * 100).toFixed(1);
  const my = (((event.clientY - rect.top) / rect.height) * 100).toFixed(1);
  el.style.setProperty('--mx', `${mx}%`);
  el.style.setProperty('--my', `${my}%`);
}

export function LoginScreen() {
  const navigate = useNavigate();
  const { user, isAuthenticated, signInWithProvider, signOut } = useApp();

  const [role, setRole] = useState<AccountRole>(user.role ?? 'user');
  const [email, setEmail] = useState('');
  const [busyMethod, setBusyMethod] = useState<'apple' | 'google' | 'credentials' | null>(null);
  const [legalTopic, setLegalTopic] = useState<'terms' | 'privacy' | null>(null);

  const destinationForRole = (targetRole: AccountRole): string =>
    targetRole === 'admin' ? '/admin' : '/user';

  const handleLogin = async (method: 'apple' | 'google' | 'credentials') => {
    setBusyMethod(method);
    try {
      const signedInUser = await signInWithProvider(
        method,
        role,
        email.trim() ? { email: email.trim() } : undefined,
      );
      navigate(destinationForRole(signedInUser.role), { replace: true });
    } finally {
      setBusyMethod(null);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleLogin('credentials');
  };

  const handleLogoutCurrent = async () => {
    await signOut();
  };

  return (
    <main className="ff-login-stage" data-label="Login">
      <div className="ff-login-bg" aria-hidden="true">
        <div className="ff-login-blob ff-login-blob--a" />
        <div className="ff-login-blob ff-login-blob--b" />
        <div className="ff-login-blob ff-login-blob--c" />
        <div className="ff-login-blob ff-login-blob--d" />
        <div className="ff-login-blob ff-login-blob--e" />
        <div className="ff-login-orb ff-login-orb--a" />
        <div className="ff-login-orb ff-login-orb--b" />
        <div className="ff-login-orb ff-login-orb--c" />
      </div>

      <section
        className="ff-login-card"
        aria-labelledby="ff-login-title"
        onMouseMove={updateSheenOrigin}
      >
        <div className="ff-login-badge" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id="ff-login-mark" x1="4" y1="8" x2="28" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0" stopColor="#2f6bff" />
                <stop offset="1" stopColor="#7c5cff" />
              </linearGradient>
            </defs>
            <path
              d="M4 12c3.5-6 8-6 12 0s8.5 6 12 0"
              stroke="url(#ff-login-mark)"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M4 21c3.5-6 8-6 12 0s8.5 6 12 0"
              stroke="url(#ff-login-mark)"
              strokeWidth="3"
              strokeLinecap="round"
              opacity=".5"
            />
          </svg>
        </div>

        <h1 id="ff-login-title" className="text-primary-ink text-[36px] font-semibold leading-tight tracking-tight sm:text-[40px]">
          FreeFlow
        </h1>
        <p className="text-secondary-ink mt-1.5 text-sm font-medium sm:text-base">
          Sign in to continue
        </p>

        {isAuthenticated ? (
          <div className="glass-control mt-4 flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-left text-xs">
            <div className="min-w-0">
              <p className="text-primary-ink truncate font-semibold">
                Signed in as {user.name} ({user.role === 'admin' ? 'Admin' : 'User'})
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => navigate(destinationForRole(user.role))}
                className="rounded-full bg-sky-600 px-3 py-1 text-[11px] font-semibold text-white"
              >
                Open
              </button>
              <button
                type="button"
                onClick={() => void handleLogoutCurrent()}
                title="Log out"
                aria-label="Log out current session"
                className="glass-control flex h-7 w-7 items-center justify-center rounded-full text-rose-700"
              >
                <LogoutIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Role Selector (Citizen User vs Administrator) */}
        <div className="mt-5">
          <div
            role="radiogroup"
            aria-label="Sign-in role"
            className="glass-control grid grid-cols-2 gap-1 rounded-full p-1"
          >
            {([
              { id: 'user', label: 'Citizen User' },
              { id: 'admin', label: 'Administrator' },
            ] as const).map((item) => {
              const selected = role === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setRole(item.id)}
                  className={`rounded-full px-3 py-2 text-xs font-semibold transition ${
                    selected
                      ? 'bg-white/90 text-slate-900 shadow-sm'
                      : 'text-secondary-ink hover:text-primary-ink'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <p className="text-secondary-ink mt-2 text-[11.5px]">
            {role === 'admin'
              ? 'Opens Admin Dashboard (Vishnu G · Overview & Civic Dispatch)'
              : 'Opens Citizen Portal (Live Map, Safe Routes & Camera Report)'}
          </p>
        </div>

        {/* Social SSO Buttons (Apple & Google) */}
        <div className="mt-5 flex flex-col gap-3">
          <button
            type="button"
            disabled={busyMethod !== null}
            onMouseMove={updateSheenOrigin}
            onClick={() => void handleLogin('apple')}
            className="ff-login-btn ff-login-btn--apple disabled:opacity-60"
          >
            <AppleLogoIcon className="h-5 w-5" />
            <span>
              {busyMethod === 'apple'
                ? 'Signing in…'
                : `Continue with Apple as ${role === 'admin' ? 'Admin' : 'User'}`}
            </span>
          </button>

          <button
            type="button"
            disabled={busyMethod !== null}
            onMouseMove={updateSheenOrigin}
            onClick={() => void handleLogin('google')}
            className="ff-login-btn ff-login-btn--google disabled:opacity-60"
          >
            <GoogleLogoIcon className="h-5 w-5" />
            <span>
              {busyMethod === 'google'
                ? 'Signing in…'
                : `Continue with Google as ${role === 'admin' ? 'Admin' : 'User'}`}
            </span>
          </button>

          <button
            type="button"
            disabled={busyMethod !== null}
            onClick={() => navigate('/', { replace: true })}
            className="glass-control spring-press text-primary-ink min-h-[44px] w-full rounded-full px-4 py-2.5 text-xs font-semibold transition hover:bg-white/60"
          >
            Continue as Citizen (Demo) → Live Map
          </button>
        </div>

        {/* Optional Email Form Sign-In */}
        <form onSubmit={handleFormSubmit} className="mt-5 space-y-2.5 border-t border-white/40 pt-4">
          <div className="flex items-center gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={role === 'admin' ? 'vishnu.g@freeflow.city' : 'citizen@freeflow.city'}
              aria-label="Work or personal email"
              className="glass-control text-primary-ink placeholder:text-secondary-ink min-w-0 flex-1 rounded-full px-4 py-2 text-xs outline-none"
            />
            <button
              type="submit"
              disabled={busyMethod !== null}
              className="spring-press shrink-0 rounded-full bg-sky-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-60"
            >
              {busyMethod === 'credentials' ? 'Entering…' : 'Sign In'}
            </button>
          </div>
        </form>

        <footer className="mt-5">
          <p className="text-secondary-ink text-xs leading-relaxed">
            By continuing, you agree to our{' '}
            <button
              type="button"
              onClick={() => setLegalTopic('terms')}
              className="text-primary-ink font-medium underline underline-offset-2"
            >
              Terms of Service
            </button>{' '}
            and{' '}
            <button
              type="button"
              onClick={() => setLegalTopic('privacy')}
              className="text-primary-ink font-medium underline underline-offset-2"
            >
              Privacy Policy
            </button>
            .
          </p>
        </footer>

        {legalTopic ? (
          <div
            role="dialog"
            aria-label={legalTopic === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            className="glass-surface-elevated mt-4 rounded-2xl p-4 text-left text-xs shadow-lg"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-primary-ink font-bold">
                {legalTopic === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalTopic(null)}
                className="glass-control rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              >
                Close
              </button>
            </div>
            <p className="text-secondary-ink mt-2 leading-relaxed">
              {legalTopic === 'terms'
                ? 'FreeFlow routes live citizen road-blockage and cleanliness captures to municipal responders. Only capture live scenes in public corridors.'
                : 'GPS coordinates and live camera captures are scoped strictly to incident routing. Faces and license plates should not be targeted.'}
            </p>
          </div>
        ) : null}
      </section>
    </main>
  );
}
