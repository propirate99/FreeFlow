import { useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import { getClientId } from '../report/hash';

const CONSENT_KEY = 'freeflow_privacy_consent_v1';

export interface ConsentState {
  accepted: boolean;
  locationSharing: boolean;
  notifications: boolean;
}

export function getStoredConsent(): ConsentState {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return { accepted: false, locationSharing: true, notifications: true };
    return JSON.parse(raw) as ConsentState;
  } catch {
    return { accepted: false, locationSharing: true, notifications: true };
  }
}

export function saveStoredConsent(next: ConsentState): void {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage error
  }
}

export function PrivacyConsentModal({
  onComplete,
}: {
  onComplete?: (state: ConsentState) => void;
}) {
  const [existing, setExisting] = useState<ConsentState>(getStoredConsent);
  const [locationSharing, setLocationSharing] = useState(existing.locationSharing);
  const [notifications, setNotifications] = useState(existing.notifications);

  if (existing.accepted) return null;

  const save = () => {
    const next: ConsentState = { accepted: true, locationSharing, notifications };
    saveStoredConsent(next);
    setExisting(next);
    onComplete?.(next);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/35 p-3 backdrop-blur-md sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="DPDP Privacy Notice and Consent"
    >
      <div className="glass-surface-elevated w-full max-w-md rounded-[34px] p-6 shadow-2xl">
        <span className="inline-block rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-900">
          DPDP Act Consent Notice
        </span>
        <h2 className="text-primary-ink mt-2 text-lg font-bold tracking-tight">
          What FreeFlow Collects &amp; Why
        </h2>

        <ul className="text-secondary-ink mt-2 space-y-1.5 text-xs leading-relaxed">
          <li>
            <strong>Coarse Live Location (~100 m):</strong> Rounded to 3 decimal places while the
            map is open to match 1 km hazard &amp; detour alerts; auto-purged after 10 minutes.
          </li>
          <li>
            <strong>Live Road Photo:</strong> Canvas re-encoding strips embedded EXIF GPS &amp;
            device headers before upload for AI blockage verification.
          </li>
          <li>
            <strong>Device / Account ID:</strong> Used strictly for crowd votes, rewards, and
            one-tap erasure in Settings/Privacy (never exposed on public map pins).
          </li>
        </ul>

        <div className="mt-4 space-y-2">
          <label className="glass-control flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs font-semibold">
            <span>Coarse Location Sharing (~100 m, while open)</span>
            <input
              type="checkbox"
              checked={locationSharing}
              onChange={(e) => setLocationSharing(e.target.checked)}
              className="h-4 w-4 accent-sky-600"
            />
          </label>
          <label className="glass-control flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs font-semibold">
            <span>Nearby Road &amp; Offer Notifications</span>
            <input
              type="checkbox"
              checked={notifications}
              onChange={(e) => setNotifications(e.target.checked)}
              className="h-4 w-4 accent-sky-600"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={save}
          className="spring-press mt-4 min-h-[44px] w-full rounded-full bg-sky-600 py-3 text-sm font-bold text-white shadow-lg"
        >
          Agree &amp; Continue
        </button>

        <p className="text-secondary-ink mt-3 text-center text-[10.5px] leading-snug">
          Educational Prototype • Not an official 112 / municipal emergency dispatch service. You
          may withdraw consent or erase data anytime under Settings → Privacy. Grievance
          contact: privacy@freeflow.city.
        </p>
      </div>
    </div>
  );
}

export async function deleteMyPrivacyData(): Promise<void> {
  const clientId = getClientId();
  if (isSupabaseConfigured && supabase) {
    await supabase.rpc('delete_my_data', { p_client_id: clientId });
  }
  try {
    localStorage.removeItem('freeflow_notifications_v1');
    localStorage.removeItem('freeflow_citizen_rewards_v1');
    localStorage.removeItem('freeflow_anon_user_uuid');
    localStorage.removeItem('freeflow_client_id');
  } catch {
    // Ignore storage error
  }
}
