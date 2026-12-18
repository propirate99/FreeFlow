import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useApp } from '../../core/AppContext';
import { deleteMyPrivacyData, getStoredConsent } from './PrivacyConsentModal';

export function PrivacyPage() {
  const navigate = useNavigate();
  const { pushToast } = useApp();
  const [deleting, setDeleting] = useState(false);
  const consent = getStoredConsent();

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
            Consent-first minimal telemetry for live civic routing
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/settings')}
          className="glass-control spring-press rounded-full px-4 py-2 text-xs font-semibold text-primary-ink"
        >
          ← Settings
        </button>
      </header>

      <section className="glass-surface space-y-3 rounded-[28px] p-6 text-xs leading-relaxed text-secondary-ink">
        <h2 className="text-primary-ink text-sm font-bold">What FreeFlow Collects &amp; Retains</h2>
        <ul className="list-disc space-y-1.5 pl-4">
          <li>
            <strong>Coarse Live Position:</strong> While the map is open and location sharing
            is enabled ({consent.locationSharing ? 'Enabled' : 'Disabled'}), coordinates are
            rounded to 3 decimal places (~100 m) before saving and auto-deleted after 10 minutes.
          </li>
          <li>
            <strong>Camera Captures:</strong> Photos are re-encoded through an HTML canvas,
            automatically stripping embedded EXIF GPS &amp; device headers.
          </li>
          <li>
            <strong>Anonymous Identifiers:</strong> Reports and crowd confirmation votes use a
            random device ID instead of phone numbers or names; public map reads exclude
            <code>client_id</code>.
          </li>
          <li>
            <strong>Known MVP Limits:</strong> Avoid capturing close-up faces or license plates;
            on-device automated blurring is marked for the native roadmap.
          </li>
        </ul>

        <div className="pt-3">
          <button
            type="button"
            disabled={deleting}
            onClick={() => void handleDeleteData()}
            className="spring-press rounded-full bg-rose-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting ? 'Deleting My Data…' : 'Delete My Data'}
          </button>
        </div>
      </section>
    </div>
  );
}
