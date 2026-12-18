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
import {
  type AuthProvidersStatus,
  fetchAuthProvidersStatus,
  isSupabaseConfigured,
} from '../../core/supabase';

type AuthTab = 'user' | 'admin';
type CitizenStep = 'choose' | 'verify';
type VerifyMethod = 'otp' | 'password';
type PasswordMode = 'signin' | 'signup';

const AUTH_NEXT_KEY = 'freeflow_auth_next';

function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/';
  return raw;
}

function mapAuthError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return "Google/Apple provider isn't enabled in Supabase Dashboard yet — use 2-step Email Code / Password below or enable it in Supabase Authentication -> Providers.";
  }
  if (lower.includes('not configured')) {
    return 'Supabase Auth env vars are missing in this build — add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local or GitHub Actions Settings.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Try again or switch to a 6-digit email code.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please verify your email via the link sent to your inbox, or use a 6-digit email code.';
  }
  if (lower.includes('rate limit') || lower.includes('60 seconds')) {
    return 'Too many requests — please wait 60 seconds before requesting another code.';
  }
  if (lower.includes('token has expired') || lower.includes('otp_expired') || lower.includes('invalid')) {
    return 'Code is invalid or expired. Request a fresh 6-digit code.';
  }
  return raw;
}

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
    sendEmailOtp,
    verifyEmailOtp,
    signInWithProvider,
    signOut,
    startAdminDemo,
    endAdminDemo,
  } = useApp();

  const initialTab: AuthTab = searchParams.get('tab') === 'admin' ? 'admin' : 'user';
  const nextParam = searchParams.get('next');
  const cameFromLockedFeature = searchParams.get('locked') === '1';

  const resolvedNext = (() => {
    if (nextParam) return sanitizeNextPath(nextParam);
    try {
      return sanitizeNextPath(sessionStorage.getItem(AUTH_NEXT_KEY));
    } catch {
      return '/';
    }
  })();

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [step, setStep] = useState<CitizenStep>('choose');
  const [verifyMethod, setVerifyMethod] = useState<VerifyMethod>('password');
  const [passwordMode, setPasswordMode] = useState<PasswordMode>('signin');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [passwordFallbackReady, setPasswordFallbackReady] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [providerStatus, setProviderStatus] = useState<AuthProvidersStatus | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    void fetchAuthProvidersStatus().then((status) => {
      if (active && status) {
        setProviderStatus(status);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (nextParam) {
      try {
        sessionStorage.setItem(AUTH_NEXT_KEY, sanitizeNextPath(nextParam));
      } catch {
        // Ignore storage error
      }
    }
  }, [nextParam]);

  // Redirect signed-in citizen straight to intended destination
  useEffect(() => {
    if (tab === 'user' && user) {
      try {
        sessionStorage.removeItem(AUTH_NEXT_KEY);
      } catch {
        // Ignore storage error
      }
      navigate(resolvedNext === '/login' ? '/' : resolvedNext, { replace: true });
    }
  }, [tab, user, resolvedNext, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const handleOAuth = async (provider: 'apple' | 'google') => {
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      await signInWithProvider(provider, resolvedNext);
    } catch (err) {
      setError(mapAuthError(err instanceof Error ? err.message : 'OAuth sign-in failed.'));
      setBusy(false);
    }
  };

  const handleEmailContinue = (event: FormEvent) => {
    event.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    if (!isSupabaseConfigured) {
      setError(mapAuthError('Supabase Auth is not configured.'));
      return;
    }
    setEmail(clean);
    setError(null);
    setInfoMessage(null);
    setPasswordFallbackReady(false);
    setVerifyMethod('password');
    setStep('verify');
  };

  const triggerOtpSend = async (switchTabFirst = false) => {
    if (switchTabFirst) {
      setVerifyMethod('otp');
    }
    if (busy) return;
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    if (cooldown > 0) {
      setError(null);
      setInfoMessage(`Check your inbox for a recent code, or retry in ${cooldown}s.`);
      return;
    }
    setError(null);
    setInfoMessage(null);
    setPasswordFallbackReady(false);
    setBusy(true);
    try {
      await sendEmailOtp(clean);
      setOtpSent(true);
      setCooldown(60);
      setInfoMessage(`Sent a 6-digit code & sign-in link to ${clean}.`);
    } catch (err) {
      setError(mapAuthError(err instanceof Error ? err.message : 'Could not send code.'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (otpCode.length < 6) {
      setError('Enter the 6-digit code from your email.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await verifyEmailOtp(email.trim().toLowerCase(), otpCode);
    } catch (err) {
      setError(mapAuthError(err instanceof Error ? err.message : 'Code verification failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);
    setPasswordFallbackReady(false);
    setBusy(true);
    const clean = email.trim().toLowerCase();
    try {
      if (passwordMode === 'signin') {
        await signInWithEmail(clean, password);
        navigate(resolvedNext === '/login' ? '/' : resolvedNext, { replace: true });
      } else {
        const outcome = await signUpWithEmail(clean, password, fullName);
        if (outcome === 'signed_in') {
          navigate(resolvedNext === '/login' ? '/' : resolvedNext, { replace: true });
        } else {
          setInfoMessage(
            'Account created! Click the verification link in your inbox, or switch to 6-Digit Code.',
          );
          setPasswordFallbackReady(true);
        }
      }
    } catch (err) {
      setError(mapAuthError(err instanceof Error ? err.message : 'Authentication failed.'));
      setPasswordFallbackReady(true);
    } finally {
      setBusy(false);
    }
  };

  const handleAdminDemoEnter = () => {
    startAdminDemo();
    const adminTarget =
      resolvedNext.startsWith('/admin') || resolvedNext.startsWith('/freeflow/admin')
        ? resolvedNext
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
            {tab === 'admin' ? 'Municipality Dispatch' : 'Sign in to FreeFlow'}
          </h1>
          <p className="text-secondary-ink mt-1 text-xs leading-relaxed">
            {cameFromLockedFeature && tab === 'user'
              ? 'Quick sign-in unlocks Camera Snap, Settings & Rewards.'
              : tab === 'admin'
                ? 'Timed 30-minute Municipality Admin Demo workspace'
                : 'Map & Nearby Alerts remain public without signing in.'}
          </p>
        </div>

        {/* Locked Feature Notice */}
        {cameFromLockedFeature && tab === 'user' ? (
          <div className="mt-4 rounded-2xl border border-sky-300/80 bg-sky-50/85 px-3.5 py-2.5 text-center text-xs font-semibold text-sky-900">
            🔒 Sign in required for{' '}
            <span className="font-bold">{resolvedNext.split('?')[0]}</span> — Map &amp; 🔔 remain unlocked.
          </div>
        ) : null}

        {/* Active Session Pill */}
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
            Citizen Sign In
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

            {step === 'choose' ? (
              <>
                {/* Step 1: 1-Tap Apple & Google (always visible & clickable) */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onMouseMove={updateSheenOrigin}
                    onClick={() => void handleOAuth('apple')}
                    className="ff-login-btn ff-login-btn--apple min-h-[48px] disabled:opacity-50"
                  >
                    <AppleLogoIcon className="h-4 w-4" />
                    <span>Continue with Apple</span>
                    {providerStatus && !providerStatus.apple ? (
                      <span className="ml-auto rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white/85">
                        Not enabled
                      </span>
                    ) : null}
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onMouseMove={updateSheenOrigin}
                    onClick={() => void handleOAuth('google')}
                    className="ff-login-btn ff-login-btn--google min-h-[48px] disabled:opacity-50"
                  >
                    <GoogleLogoIcon className="h-4 w-4" />
                    <span>Continue with Google</span>
                    {providerStatus && !providerStatus.google ? (
                      <span className="ml-auto rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                        Setup needed
                      </span>
                    ) : null}
                  </button>
                </div>

                <div className="flex items-center gap-3 text-[11px] font-medium text-secondary-ink">
                  <span className="h-px flex-1 bg-white/60" />
                  <span>or 2-step email</span>
                  <span className="h-px flex-1 bg-white/60" />
                </div>

                {/* Step 1 Email Input */}
                <form onSubmit={handleEmailContinue} className="space-y-2.5">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    aria-label="Email address"
                    autoComplete="email"
                    className="glass-control text-primary-ink min-h-[48px] w-full rounded-full px-4 py-3 text-sm outline-none"
                  />

                  <button
                    type="submit"
                    disabled={busy}
                    className="spring-press min-h-[48px] w-full rounded-full bg-gradient-to-r from-sky-600 to-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 disabled:opacity-50"
                  >
                    Continue with Email →
                  </button>
                </form>
              </>
            ) : (
              /* Step 2: Password (Recommended) -> Fallback to 6-Digit Code / OTP */
              <div className="space-y-3.5">
                <div className="glass-control flex items-center justify-between rounded-full px-4 py-2 text-xs">
                  <span className="text-primary-ink truncate font-semibold">{email}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('choose');
                      setOtpSent(false);
                      setOtpCode('');
                      setPasswordFallbackReady(false);
                      setError(null);
                      setInfoMessage(null);
                    }}
                    className="ml-2 shrink-0 font-bold text-sky-700 hover:underline"
                  >
                    Change
                  </button>
                </div>

                <div className="glass-control grid grid-cols-2 rounded-full p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyMethod('password');
                      setError(null);
                    }}
                    className={`rounded-full py-1.5 text-xs font-semibold transition ${
                      verifyMethod === 'password'
                        ? 'bg-white/90 text-slate-900 shadow-sm'
                        : 'text-secondary-ink'
                    }`}
                  >
                    Password ★
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVerifyMethod('otp');
                      setPasswordFallbackReady(false);
                      setError(null);
                    }}
                    className={`rounded-full py-1.5 text-xs font-semibold transition ${
                      verifyMethod === 'otp'
                        ? 'bg-white/90 text-slate-900 shadow-sm'
                        : 'text-secondary-ink'
                    }`}
                  >
                    6-Digit Code
                  </button>
                </div>

                {verifyMethod === 'password' ? (
                  <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-2.5">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Recommended
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPasswordMode((m) => (m === 'signin' ? 'signup' : 'signin'));
                          setPasswordFallbackReady(false);
                          setError(null);
                          setInfoMessage(null);
                        }}
                        className="text-xs font-semibold text-sky-700 hover:underline"
                      >
                        {passwordMode === 'signin'
                          ? 'New user? Create account'
                          : 'Existing user? Sign in'}
                      </button>
                    </div>

                    {passwordMode === 'signup' ? (
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Full name"
                        aria-label="Full name"
                        className="glass-control text-primary-ink min-h-[48px] w-full rounded-full px-4 py-3 text-sm outline-none"
                      />
                    ) : null}

                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password (min 6 chars)"
                        aria-label="Password"
                        autoComplete={
                          passwordMode === 'signin' ? 'current-password' : 'new-password'
                        }
                        className="glass-control text-primary-ink min-h-[48px] w-full rounded-full py-3 pl-4 pr-16 text-sm outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="text-secondary-ink absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="spring-press min-h-[48px] w-full rounded-full bg-gradient-to-r from-sky-600 to-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 disabled:opacity-50"
                    >
                      {busy
                        ? 'Signing in…'
                        : passwordMode === 'signin'
                          ? 'Sign In'
                          : 'Create Account'}
                    </button>

                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void triggerOtpSend(true)}
                        className="text-xs font-semibold text-sky-700 hover:underline disabled:text-secondary-ink"
                      >
                        Password didn’t work? Use 6-Digit Code / OTP →
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleVerifyOtpSubmit(e)} className="space-y-2.5">
                    {!otpSent ? (
                      <button
                        type="button"
                        disabled={busy || cooldown > 0}
                        onClick={() => void triggerOtpSend(false)}
                        className="glass-control spring-press min-h-[44px] w-full rounded-full py-2.5 text-xs font-bold text-sky-700 hover:bg-white/70 disabled:text-secondary-ink"
                      >
                        {busy
                          ? 'Sending code…'
                          : cooldown > 0
                            ? `Wait ${cooldown}s to send code`
                            : 'Send 6-Digit Code to Email'}
                      </button>
                    ) : null}

                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="Enter 6-digit code"
                      aria-label="6-digit verification code"
                      className="glass-control text-primary-ink min-h-[48px] w-full rounded-full px-4 py-3 text-center font-mono text-base font-bold tracking-[0.35em] outline-none"
                    />

                    <button
                      type="submit"
                      disabled={busy || otpCode.length < 6}
                      className="spring-press min-h-[48px] w-full rounded-full bg-gradient-to-r from-sky-600 to-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-sky-600/25 disabled:opacity-50"
                    >
                      {busy ? 'Verifying…' : 'Verify & Sign In'}
                    </button>

                    <div className="flex justify-center pt-1">
                      {otpSent || cooldown > 0 ? (
                        <button
                          type="button"
                          disabled={cooldown > 0 || busy}
                          onClick={() => void triggerOtpSend(false)}
                          className="text-xs font-semibold text-sky-700 disabled:text-secondary-ink"
                        >
                          {cooldown > 0
                            ? `Resend code in ${cooldown}s`
                            : 'Resend 6-digit code'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setVerifyMethod('password');
                            setError(null);
                          }}
                          className="text-xs font-semibold text-sky-700 hover:underline"
                        >
                          ← Back to Password
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            )}

            {error ? (
              <div className="space-y-2 rounded-2xl border border-rose-300 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                <p>{error}</p>
                {step === 'verify' && verifyMethod === 'password' && passwordFallbackReady ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void triggerOtpSend(true)}
                    className="w-full rounded-full bg-rose-700 py-2 text-[11px] font-bold text-white shadow-sm hover:bg-rose-800"
                  >
                    Try 6-Digit Email Code Instead →
                  </button>
                ) : null}
              </div>
            ) : null}

            {infoMessage ? (
              <div className="space-y-2 rounded-2xl border border-emerald-300 bg-emerald-50/90 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                <p>{infoMessage}</p>
                {step === 'verify' && verifyMethod === 'password' && passwordFallbackReady ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void triggerOtpSend(true)}
                    className="w-full rounded-full bg-emerald-700 py-2 text-[11px] font-bold text-white shadow-sm hover:bg-emerald-800"
                  >
                    Or Sign In with 6-Digit Code →
                  </button>
                ) : null}
              </div>
            ) : null}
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
                  className="spring-press min-h-[48px] w-full rounded-full bg-[#1C1C1E] py-3.5 text-sm font-bold text-white shadow-lg"
                >
                  Open Admin Console ({formatCountdownMmSs(adminSecondsRemaining)} left)
                </button>
                <button
                  type="button"
                  onClick={endAdminDemo}
                  className="glass-control spring-press min-h-[44px] w-full rounded-full py-2.5 text-xs font-semibold text-rose-700"
                >
                  End Admin Demo
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleAdminDemoEnter}
                className="spring-press min-h-[48px] w-full rounded-full bg-[#1C1C1E] py-3.5 text-sm font-bold text-white shadow-lg"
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
