import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AppleLogoIcon, GoogleLogoIcon } from '../../components/Icons';
import { useApp } from '../../core/AppContext';
import { formatDurationCompact } from '../../core/formatDuration';
import type { AppThemeMode } from '../../core/types';
import { deleteMyPrivacyData } from '../privacy/PrivacyConsentModal';

export function SettingsScreen() {
  const navigate = useNavigate();
  const {
    preferences,
    updatePreference,
    user,
    sessionElapsedSeconds,
    signOut,
    pushToast,
  } = useApp();
  const [deletingData, setDeletingData] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const handleDeleteMyData = async () => {
    setDeletingData(true);
    try {
      await deleteMyPrivacyData();
      pushToast('Personal telemetry, votes, and route watches deleted.', 'success');
    } catch {
      pushToast('Cleared local telemetry data.', 'info');
    } finally {
      setDeletingData(false);
    }
  };

  const displayName = user?.full_name ?? 'Citizen';
  const displayEmail = user?.email ?? '';
  const displayInitials = user?.avatar_initials ?? 'FF';
  const provider = user?.provider ?? 'email';
  const totalSecondsRecorded = (user?.total_active_seconds ?? 0) + sessionElapsedSeconds;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="glass-surface rounded-[28px] px-6 py-5">
        <h1 className="text-primary-ink text-2xl font-bold tracking-tight">
          Settings & Glass Preferences
        </h1>
        <p className="text-secondary-ink mt-1 text-sm">
          Manage your connected identity, live session usage, Liquid Glass translucency, and telemetry privacy.
        </p>
      </header>

      {/* Account & Live Usage Group */}
      <section className="space-y-2">
        <h2 className="text-secondary-ink px-3 text-xs font-semibold uppercase tracking-wider">
          Account &amp; Live Usage
        </h2>
        <div className="glass-surface divide-y divide-white/40 rounded-[28px]">
          <div className="flex items-center justify-between px-5 py-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-sm font-bold text-white">
                {displayInitials}
              </div>
              <div>
                <p className="text-primary-ink text-sm font-semibold">{displayName}</p>
                <p className="text-secondary-ink text-xs">{displayEmail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login?tab=admin')}
              className="glass-control rounded-full px-3.5 py-1.5 text-xs font-semibold text-sky-700"
            >
              Admin Demo
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 px-5 py-3.5 text-center text-xs">
            <div className="glass-control rounded-2xl px-3 py-2.5">
              <p className="text-secondary-ink text-[10px] font-semibold uppercase">
                Live Session
              </p>
              <p className="text-primary-ink mt-0.5 text-sm font-bold tabular-nums">
                ⏱ {formatDurationCompact(sessionElapsedSeconds)}
              </p>
            </div>
            <div className="glass-control rounded-2xl px-3 py-2.5">
              <p className="text-secondary-ink text-[10px] font-semibold uppercase">
                Total Active
              </p>
              <p className="text-primary-ink mt-0.5 text-sm font-bold tabular-nums">
                {formatDurationCompact(totalSecondsRecorded)}
              </p>
            </div>
            <div className="glass-control rounded-2xl px-3 py-2.5">
              <p className="text-secondary-ink text-[10px] font-semibold uppercase">
                DB Rewards
              </p>
              <p className="mt-0.5 text-sm font-bold text-amber-800 tabular-nums">
                🪙 {user?.reward_points ?? 0} pts
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-3 text-sm">
              <AppleLogoIcon className="text-primary-ink h-4 w-4" />
              <span className="text-primary-ink font-medium">Apple ID</span>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-800">
              {provider === 'apple' ? 'Connected' : 'Available'}
            </span>
          </div>

          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-3 text-sm">
              <GoogleLogoIcon className="h-4 w-4" />
              <span className="text-primary-ink font-medium">Google Account</span>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-800">
              {provider === 'google' ? 'Connected' : 'Available'}
            </span>
          </div>
        </div>
      </section>

      {/* Appearance Group */}
      <section className="space-y-2">
        <h2 className="text-secondary-ink px-3 text-xs font-semibold uppercase tracking-wider">
          Appearance & Liquid Glass
        </h2>
        <div className="glass-surface divide-y divide-white/40 rounded-[28px]">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="text-primary-ink text-sm font-semibold">Glass Tint</p>
              <p className="text-secondary-ink text-xs">
                Adaptive ambient mesh and surface frosting
              </p>
            </div>

            <div className="glass-control inline-flex items-center p-1" role="group" aria-label="Theme mode">
              {(['light', 'dark', 'auto'] as AppThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updatePreference('theme', mode)}
                  className={`rounded-full px-3.5 py-1 text-xs font-semibold capitalize transition ${
                    preferences.theme === mode
                      ? 'bg-white/90 text-slate-900 shadow-sm'
                      : 'text-secondary-ink hover:text-primary-ink'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="px-5 py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-primary-ink text-sm font-semibold">Blur Intensity</p>
                <p className="text-secondary-ink text-xs">
                  Adjusts optical backdrop refraction across cards
                </p>
              </div>
              <span className="text-primary-ink text-xs font-bold tabular-nums">
                {preferences.glassBlur}px
              </span>
            </div>
            <input
              type="range"
              min={12}
              max={40}
              step={2}
              value={preferences.glassBlur}
              onChange={(e) => updatePreference('glassBlur', Number(e.target.value))}
              aria-label="Blur intensity"
              className="mt-3 w-full accent-sky-600"
            />
          </div>
        </div>
      </section>

      {/* Notifications Group */}
      <section className="space-y-2">
        <h2 className="text-secondary-ink px-3 text-xs font-semibold uppercase tracking-wider">
          Notifications
        </h2>
        <div className="glass-surface divide-y divide-white/40 rounded-[28px]">
          <ToggleRow
            title="Live Incident Alerts"
            subtitle="Notify when nearby blockages enter priority queue"
            checked={preferences.pushAlerts}
            onChange={(next) => updatePreference('pushAlerts', next)}
          />
          <ToggleRow
            title="SLA Breach Escalations"
            subtitle="Highlight overdue reports in dispatch toolbar"
            checked={preferences.slaEscalations}
            onChange={(next) => updatePreference('slaEscalations', next)}
          />
        </div>
      </section>

      {/* Privacy Group */}
      <section className="space-y-2">
        <h2 className="text-secondary-ink px-3 text-xs font-semibold uppercase tracking-wider">
          Privacy
        </h2>
        <div className="glass-surface divide-y divide-white/40 rounded-[28px]">
          <ToggleRow
            title="High-Accuracy GPS Telemetry"
            subtitle="Attach sub-100m accuracy metadata to field photos"
            checked={preferences.preciseGpsTelemetry}
            onChange={(next) => updatePreference('preciseGpsTelemetry', next)}
          />
          <ToggleRow
            title="Anonymous Citizen Submission"
            subtitle="Hide personal profile handle on public cluster pins"
            checked={preferences.anonymousReporting}
            onChange={(next) => updatePreference('anonymousReporting', next)}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div>
              <p className="text-primary-ink text-sm font-semibold">DPDP Data Controls</p>
              <p className="text-secondary-ink text-xs">
                Inspect retention policy or wipe your anonymous telemetry and votes
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/privacy')}
                className="glass-control spring-press rounded-full px-3.5 py-1.5 text-xs font-semibold text-primary-ink"
              >
                Privacy Notice
              </button>
              <button
                type="button"
                disabled={deletingData}
                onClick={() => void handleDeleteMyData()}
                className="spring-press rounded-full bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingData ? 'Deleting…' : 'Delete My Data'}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="space-y-3 pt-2">
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="glass-surface glass-control spring-press min-h-[44px] w-full rounded-full py-3.5 text-sm font-semibold text-rose-700"
        >
          Sign Out
        </button>

        <p className="text-secondary-ink text-center text-[11px]">
          Educational Prototype • Not an official 112 or municipal SLA system • Map &copy; OpenStreetMap contributors • Privacy contact: privacy@freeflow.city
        </p>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  subtitle,
  checked,
  onChange,
}: {
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-4">
      <div>
        <p className="text-primary-ink text-sm font-semibold">{title}</p>
        <p className="text-secondary-ink text-xs">{subtitle}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full border border-white/60 transition-colors ${
          checked ? 'bg-emerald-500' : 'bg-slate-400/40'
        }`}
      >
        <span
          className={`block h-5 w-5 rounded-full bg-white shadow-md transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}
