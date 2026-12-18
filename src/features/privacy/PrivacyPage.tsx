import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../../core/AppContext';
import {
  deleteMyPrivacyData,
  getStoredConsent,
  saveStoredConsent,
  type ConsentState,
} from './PrivacyConsentModal';

export function PrivacyPage() {
  const navigate = useNavigate();
  const { pushToast } = useApp();
  const [deleting, setDeleting] = useState(false);
  const [consent, setConsent] = useState<ConsentState>(getStoredConsent);

  const toggleConsentField = (field: 'locationSharing' | 'notifications') => {
    const next: ConsentState = {
      ...consent,
      accepted: true,
      [field]: !consent[field],
    };
    saveStoredConsent(next);
    setConsent(next);
    pushToast(
      next[field] ? 'Consent preference enabled.' : 'Consent preference withdrawn.',
      'info',
    );
  };

  const handleDeleteData = async () => {
    setDeleting(true);
    try {
      await deleteMyPrivacyData();
      pushToast('Personal telemetry, votes, and client links cleared.', 'success');
    } catch {
      pushToast('Could not complete server wipe; cleared local telemetry.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="glass-surface flex items-center justify-between gap-3 rounded-[28px] px-6 py-5">
        <div>
          <h1 className="text-primary-ink text-2xl font-bold tracking-tight">
            Privacy &amp; DPDP Notice
          </h1>
          <p className="text-secondary-ink mt-1 text-xs sm:text-sm">
            Consent-first minimal telemetry • Educational Prototype
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="glass-control spring-press min-h-[44px] rounded-full px-4 py-2 text-xs font-semibold text-primary-ink"
        >
          ← Settings
        </button>
      </header>

      <section className="glass-surface space-y-4 rounded-[28px] p-6 text-xs leading-relaxed text-secondary-ink">
        <div>
          <h2 className="text-primary-ink text-sm font-bold">
            Itemized Data &amp; Purpose (India DPDP Act Aligned)
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-4">
            <li>
              <strong>Coarse Live Position (~100 m):</strong> While the map is open and enabled,
              coordinates are rounded to 3 decimal places before upload and auto-purged after 10
              minutes.
            </li>
            <li>
              <strong>Camera Captures:</strong> Photos are re-encoded through HTML canvas at max
              1024px, stripping embedded EXIF GPS &amp; camera headers.
            </li>
            <li>
              <strong>Public Views &amp; Security:</strong> Public reads use <code>reports_view</code>,
              which excludes <code>client_id</code>, <code>image_hash</code>, and <code>user_id</code>.
            </li>
            <li>
              <strong>Known Prototype Limits:</strong> Educational Prototype — not an official 112
              or municipal SLA dispatch service. Avoid capturing close-up faces or license plates.
            </li>
          </ul>
        </div>

        {/* Consent Management / Withdrawal */}
        <div className="space-y-2 border-t border-white/40 pt-4">
          <h2 className="text-primary-ink text-sm font-bold">Manage or Withdraw Consent</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => toggleConsentField('locationSharing')}
              className="glass-control spring-press flex min-h-[44px] items-center justify-between rounded-2xl px-4 py-2.5 text-left font-semibold text-primary-ink"
            >
              <span>Coarse Location (~100 m)</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  consent.locationSharing
                    ? 'bg-emerald-500/15 text-emerald-800'
                    : 'bg-rose-500/15 text-rose-800'
                }`}
              >
                {consent.locationSharing ? 'Allowed' : 'Withdrawn'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => toggleConsentField('notifications')}
              className="glass-control spring-press flex min-h-[44px] items-center justify-between rounded-2xl px-4 py-2.5 text-left font-semibold text-primary-ink"
            >
              <span>Nearby Alerts</span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  consent.notifications
                    ? 'bg-emerald-500/15 text-emerald-800'
                    : 'bg-rose-500/15 text-rose-800'
                }`}
              >
                {consent.notifications ? 'Allowed' : 'Withdrawn'}
              </span>
            </button>
          </div>
        </div>

        {/* Grievance Contact & Erasure */}
        <div className="space-y-2 border-t border-white/40 pt-4">
          <p className="text-secondary-ink">
            <strong>Privacy &amp; Grievance Contact:</strong>{' '}
            <span className="text-primary-ink font-medium">privacy@freeflow.city</span> • Open-source
            project team (github.com/propirate99/FreeFlow).
          </p>
          <p className="text-secondary-ink">
            Map data &copy; OpenStreetMap contributors • Educational Prototype (not an official
            emergency dispatch service).
          </p>
          <div className="pt-2">
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDeleteData()}
              className="spring-press min-h-[44px] rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-rose-700 disabled:opacity-60"
            >
              {deleting ? 'Deleting My Data…' : 'Delete My Data'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
