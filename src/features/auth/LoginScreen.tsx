import { useEffect, useState, type FormEvent, type MouseEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  AppleLogoIcon,
  FreeFlowMark,
  GoogleLogoIcon,
  LogoutIcon,
} from '../../components/Icons';
import { useApp } from '../../core/AppContext';
import { formatCountdownMmSs } from '../../core/formatDuration';
import { isSupabaseConfigured } from '../../core/supabase';

type AuthTab = 'user' | 'admin';
type EmailMode = 'signin' | 'signup';

function updateSheenOrigin(event: MouseEvent<HTMLElement>): void {
  const el = event.currentTarget;
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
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
  const [searchParams] = useSearchParams();
  const {
    user,
    isAdminActive,
    adminSecondsRemaining,
    signInWithEmail,
    signUpWithEmail,
    signInWithProvider,
    signOut,
    startAdminDemo,
    endAdminDemo,
  } = useApp();

  const initialTab: AuthTab = searchParams.get('tab') === 'admin' ? 'admin' : 'user';
  const rawNext = searchParams.get('next') || '/';
  const nextPath = rawNext.startsWith('/') ? rawNext : '/';
  const cameFromLockedFeature = searchParams.get('locked') === '1';

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [emailMode, setEmailMode] = useState<EmailMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // If real user is already signed in on Citizen tab, redirect straight to requested destination
  useEffect(() => {
    if (tab === 'user' && user) {
      navigate(nextPath === '/login' ? '/' : nextPath, { replace: true });
    }
  }, [tab, user, nextPath, navigate]);

  const handleEmailSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      if (emailMode === 'signin') {
        await signInWithEmail(email.trim(), password);
        navigate(nextPath === '/login' ? '/' : nextPath, { replace: true });
      } else {
        const outcome = await signUpWithEmail(email.trim(), password, fullName);
        if (outcome === 'signed_in') {
          navigate(nextPath === '/login' ? '/' : nextPath, { replace: true });
        } else {
          setInfoMessage(
            'Account created! Check your inbox to verify your email, then sign in.',
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: 'apple' | 'google') => {
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      await signInWithProvider(provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OAuth sign-in failed.');
      setBusy(false);
    }
  };

  const handleAdminDemoEnter = () => {
    startAdminDemo();
    const adminTarget =
      nextPath.startsWith('/admin') || nextPath.startsWith('/freeflow/admin')
        ? nextPath
        : '/admin';
    navigate(adminTarget, { replace: true });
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
        className="ff-login-card text-left"
        aria-labelledby="ff-login-title"
        onMouseMove={updateSheenOrigin}
      >
        {/* Header */}
        <div className="flex flex-col items-center text-center">
          <FreeFlowMark className="h-14 w-14 shadow-lg" />
          <h1 id="ff-login-title" className="text-primary-ink mt-4 text-3xl font-bold tracking-tight">
            FreeFlow
          </h1>
          <p className="text-secondary-ink mt-1 text-xs leading-relaxed">
            {cameFromLockedFeature
              ? 'Sign in with your account to unlock Camera Snap, Settings & Rewards.'
              : 'Real-time citizen authentication • Live Map & Alerts stay open.'}
          </p>
        </div>

        {/* Locked Feature Notice */}
        {cameFromLockedFeature && tab === 'user' ? (
          <div className="mt-4 rounded-2xl border border-sky-300/80 bg-sky-50/85 px-3.5 py-2.5 text-center text-xs font-semibold text-sky-900">
            🔒 Sign in required for{' '}
            <span className="font-bold">{nextPath.split('?')[0]}</span> — Map &amp; 🔔 remain unlocked.
          </div>
        ) : null}

        {/* Active Session Pill (if signed in & visiting /login?tab=admin) */}
        {user ? (
          <div className="glass-control mt-4 flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-xs">
            <div className="min-w-0">
              <p className="text-primary-ink truncate font-semibold">
                Signed in as {user.full_name}
              </p>
              <p className="text-secondary-ink truncate text-[11px]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              title="Sign out"
              aria-label="Sign out current user"
              className="glass-control flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-rose-700"
            >
              <LogoutIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Citizen Real DB Auth vs Admin Demo Tab Switcher */}
        <div
          className="glass-control mt-5 grid grid-cols-2 rounded-full p-1"
          role="tablist"
          aria-label="Login mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'user'}
            onClick={() => {
              setTab('user');
              setError(null);
            }}
            className={`rounded-full py-2 text-xs font-bold transition ${
              tab === 'user'
                ? 'bg-white/90 text-slate-900 shadow-sm'
                : 'text-secondary-ink hover:text-primary-ink'
            }`}
          >
            Citizen Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'admin'}
            onClick={() => {
              setTab('admin');
              setError(null);
            }}
            className={`rounded-full py-2 text-xs font-bold transition ${
              tab === 'admin'
                ? 'bg-white/90 text-slate-900 shadow-sm'
                : 'text-secondary-ink hover:text-primary-ink'
            }`}
          >
            Admin Demo
          </button>
        </div>

        {tab === 'user' ? (
          <div className="mt-5 space-y-4">
            {!isSupabaseConfigured ? (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-950">
                Real-time Auth requires <code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_ANON_KEY</code>. Map &amp; Notifications remain open
                publicly below.
              </div>
            ) : null}

            {/* Real Email + Password Form connected to Supabase Auth & public.profiles */}
            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-2.5">
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="text-primary-ink font-semibold">
                  {emailMode === 'signin' ? 'Sign in with Email' : 'Create Citizen Account'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                    setError(null);
                    setInfoMessage(null);
                  }}
                  className="font-semibold text-sky-700 hover:underline"
                >
                  {emailMode === 'signin' ? 'New here? Sign up' : 'Have an account? Sign in'}
                </button>
              </div>

              {emailMode === 'signup' ? (
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full name"
                  aria-label="Full name"
                  className="glass-control text-primary-ink w-full rounded-full px-4 py-3 text-sm outline-none"
                />
              ) : null}

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                aria-label="Email address"
                autoComplete="email"
                className="glass-control text-primary-ink w-full rounded-full px-4 py-3 text-sm outline-none"
              />

              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6 chars)"
                aria-label="Password"
                autoComplete={
                  emailMode === 'signin' ? 'current-password' : 'new-password'
                }
                className="glass-control text-primary-ink w-full rounded-full px-4 py-3 text-sm outline-none"
              />

              {error ? (
                <div className="rounded-2xl border border-rose-300 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  {error}
                </div>
              ) : null}

              {infoMessage ? (
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  {infoMessage}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy || !isSupabaseConfigured}
                className="spring-press w-full rounded-full bg-gradient-to-r from-sky-600 to-blue-600 py-3.5 text-sm font-bold text-white shadow-lg shadow-sky-600/25 disabled:opacity-50"
              >
                {busy
                  ? 'Connecting…'
                  : emailMode === 'signin'
                    ? 'Sign In'
                    : 'Create Real Account'}
              </button>
            </form>

            <div className="flex items-center gap-3 text-[11px] font-medium text-secondary-ink">
              <span className="h-px flex-1 bg-white/60" />
              <span>or</span>
              <span className="h-px flex-1 bg-white/60" />
            </div>

            {/* Real Supabase OAuth Buttons (Zero Guest/Demo User Bypass) */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={busy || !isSupabaseConfigured}
                onMouseMove={updateSheenOrigin}
                onClick={() => void handleOAuth('apple')}
                className="ff-login-btn ff-login-btn--apple disabled:opacity-50"
              >
                <AppleLogoIcon className="h-4 w-4" />
                <span>Continue with Apple</span>
              </button>

              <button
                type="button"
                disabled={busy || !isSupabaseConfigured}
                onMouseMove={updateSheenOrigin}
                onClick={() => void handleOAuth('google')}
                className="ff-login-btn ff-login-btn--google disabled:opacity-50"
              >
                <GoogleLogoIcon className="h-4 w-4" />
                <span>Continue with Google</span>
              </button>
            </div>
          </div>
        ) : (
          /* Admin Demo Tab — ONLY demo login permitted */
          <div className="mt-5 space-y-4">
            <div className="glass-control rounded-3xl p-4 text-left">
              <span className="inline-block rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                Municipality Demo Mode • 30 Min
              </span>
              <h2 className="text-primary-ink mt-2 text-sm font-bold">
                Municipal Dispatch &amp; Cluster Console
              </h2>
              <p className="text-secondary-ink mt-1 text-xs leading-relaxed">
                Starts a timed 30-minute admin demo session to inspect cluster maps,
                assign departments, and verify before/after clearances.
              </p>
            </div>

            {isAdminActive ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => navigate('/admin', { replace: true })}
                  className="spring-press w-full rounded-full bg-[#1C1C1E] py-3.5 text-sm font-bold text-white shadow-lg"
                >
                  Open Admin Console ({formatCountdownMmSs(adminSecondsRemaining)} left)
                </button>
                <button
                  type="button"
                  onClick={endAdminDemo}
                  className="glass-control spring-press w-full rounded-full py-2.5 text-xs font-semibold text-rose-700"
                >
                  End Admin Demo
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdminDemoEnter}
                className="spring-press w-full rounded-full bg-[#1C1C1E] py-3.5 text-sm font-bold text-white shadow-lg"
              >
                Start Timed Admin Demo (30 min)
              </button>
            )}
          </div>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-white/40 pt-4 text-xs">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-semibold text-sky-700 hover:underline"
          >
            ← Back to Public Map
          </button>
          <div className="flex items-center gap-3 text-[11px] text-secondary-ink">
            <span>Map &amp; 🔔 unlocked</span>
            <Link to="/privacy" className="font-semibold underline underline-offset-2">
              Privacy
            </Link>
          </div>
        </div>

        <p className="text-secondary-ink mt-3 text-center text-[10.5px]">
          Educational Prototype • Not an official emergency dispatch service • Map &copy; OpenStreetMap contributors
        </p>
      </section>
    </main>
  );
}
