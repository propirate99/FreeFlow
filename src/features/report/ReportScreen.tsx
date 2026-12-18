import { useState } from 'react';
import { useNavigate } from 'react-router';
import { CheckIcon, GpsPinIcon } from '../../components/Icons';
import { getCategoryMeta } from '../../config/categories';
import { useApp } from '../../core/AppContext';
import { awardCitizenPoints } from '../../core/rewardsStore';
import type { CategoryId, LanesBlocked } from '../../core/types';
import { CameraCapture } from './CameraCapture';
import { CategoryChips } from './CategoryChips';
import { useGeolocation } from './useGeolocation';
import { useReportSubmit } from './useReportSubmit';

export function ReportScreen() {
  const navigate = useNavigate();
  const { user, pushToast } = useApp();

  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [confirmedPhoto, setConfirmedPhoto] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | null>(null);
  const [userLanesBlocked, setUserLanesBlocked] = useState<LanesBlocked>('unknown');
  const [passengerConfirmed, setPassengerConfirmed] = useState(false);

  const geo = useGeolocation();
  const isMovingFast =
    geo.speed !== undefined && geo.speed !== null && geo.speed > 5.5;

  const { state, error, result, canSubmit, submit, reset } = useReportSubmit({
    photoBlob,
    confirmedPhoto,
    lat: geo.lat,
    lng: geo.lng,
    accuracy: geo.accuracy,
    gpsStatus: geo.status,
    selectedCategory,
    userLanesBlocked,
    userId: user?.id,
  });

  const handleCaptureDraft = (blob: Blob) => {
    setPhotoBlob(blob);
    setConfirmedPhoto(false);
  };

  const handleRetake = () => {
    setPhotoBlob(null);
    setConfirmedPhoto(false);
    setUserLanesBlocked('unknown');
    setPassengerConfirmed(false);
    reset();
  };

  const handleSubmitTap = async () => {
    const ok = await submit();
    if (ok) {
      awardCitizenPoints(25);
      pushToast('Photo saved! AI is categorizing & notifying nearby drivers in background', 'success');
    }
  };

  // Success screen shown immediately once raw save returns (< 400ms, zero AI wait)
  if (state === 'done') {
    const meta = selectedCategory ? getCategoryMeta(selectedCategory) : null;
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center px-6 py-10">
        <div className="glass-surface-elevated w-full max-w-md rounded-[34px] p-8 text-center">
          <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-500/30">
            <CheckIcon className="h-10 w-10" />
          </div>
          <h1 className="text-primary-ink text-2xl font-bold tracking-tight">
            Photo Saved!
          </h1>
          <p className="text-secondary-ink mt-2 text-sm leading-relaxed">
            AI is analyzing the scene{meta ? ` (${meta.emoji} ${meta.label} hint)` : ''} with GPS
            accuracy ±{geo.accuracy ?? '--'} m and will alert nearby drivers &amp; the municipality
            shortly.
          </p>

          {result ? (
            <div className="glass-control mt-5 rounded-2xl px-4 py-3 text-xs font-medium text-slate-700">
              Ticket <span className="font-semibold">{result.report.id}</span> • Queue:{' '}
              <span className="capitalize">{result.report.status.replace('_', ' ')}</span>
            </div>
          ) : null}

          <div className="glass-control mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-4 py-1.5 text-xs font-bold text-amber-900">
            <span>🏆</span>
            <span>+25 Civic Reward Points Earned!</span>
          </div>

          <div className="mt-7 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="spring-press w-full rounded-full bg-sky-600 py-3.5 text-sm font-semibold text-white shadow-lg shadow-sky-600/25"
            >
              Back to map
            </button>
            <button
              type="button"
              onClick={() => {
                setPhotoBlob(null);
                setConfirmedPhoto(false);
                setSelectedCategory(null);
                setUserLanesBlocked('unknown');
                setPassengerConfirmed(false);
                reset();
              }}
              className="glass-control spring-press w-full rounded-full py-3 text-sm font-semibold text-slate-800"
            >
              Submit another report
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden bg-slate-950">
      {/* Top Floating Liquid Glass Header + Live GPS Pill */}
      <header
        className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-4 pt-4"
        style={{ paddingTop: 'max(1rem, env(safe-area-inset-top))' }}
      >
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}
          className="glass-surface-elevated pointer-events-auto spring-press min-h-[44px] rounded-full px-4 py-2 text-xs font-semibold text-slate-900"
        >
          ← Back
        </button>

        {/* Live GPS Status Pill */}
        <div className="glass-surface-elevated pointer-events-auto flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold text-slate-900">
          <GpsPinIcon
            className={`h-4 w-4 ${
              geo.status === 'ready'
                ? 'text-emerald-600'
                : geo.status === 'denied' || geo.status === 'error'
                  ? 'text-rose-600'
                  : 'animate-pulse text-amber-600'
            }`}
          />
          {geo.status === 'ready' ? (
            <span>GPS Ready (±{geo.accuracy} m)</span>
          ) : geo.status === 'improving' ? (
            <span>
              Improving GPS signal… {geo.accuracy !== null ? `(±${geo.accuracy} m)` : ''}
            </span>
          ) : (
            <span className="text-rose-700">GPS Blocked</span>
          )}

          {geo.status !== 'ready' ? (
            <button
              type="button"
              onClick={geo.retry}
              className="rounded-full bg-slate-900/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-900 hover:bg-slate-900/20"
            >
              Retry
            </button>
          ) : null}
        </div>
      </header>

      {/* Live Camera Viewport */}
      <CameraCapture
        capturedBlob={photoBlob}
        confirmedPhoto={confirmedPhoto}
        onCaptureDraft={handleCaptureDraft}
        onConfirmPhoto={() => setConfirmedPhoto(true)}
        onRetake={handleRetake}
      />

      {/* GPS Denied / Weak Signal Banner */}
      {geo.errorMessage ? (
        <div className="pointer-events-auto absolute inset-x-4 top-20 z-30 mx-auto max-w-md rounded-2xl border border-amber-300/80 bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-950 shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <span>{geo.errorMessage}</span>
            <button
              type="button"
              onClick={geo.retry}
              className="shrink-0 rounded-full bg-amber-900 px-3 py-1 text-[11px] font-semibold text-white"
            >
              Retry GPS
            </button>
          </div>
        </div>
      ) : null}

      {/* Liquid Glass Bottom Sheet — slides up cleanly once photo is confirmed */}
      {confirmedPhoto ? (
        <section
          aria-label="Report details"
          className="glass-surface-elevated absolute inset-x-0 bottom-0 z-30 mx-auto max-w-2xl rounded-t-[34px] px-5 pt-4 pb-6 shadow-2xl"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-900/20" />

          <CategoryChips
            selectedCategory={selectedCategory}
            onSelect={(cat) => setSelectedCategory(cat)}
          />

          {/* Quick 1-Tap Road Blocked Check */}
          <div className="mt-3.5">
            <p className="text-primary-ink mb-1.5 text-xs font-semibold uppercase tracking-wider">
              Is the road blocked?
            </p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Road blockage extent">
              {(
                [
                  { id: 'full', label: 'Fully' },
                  { id: 'partial', label: 'Partly' },
                  { id: 'none', label: 'No' },
                ] as const
              ).map((opt) => {
                const selected = userLanesBlocked === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      setUserLanesBlocked((prev) =>
                        prev === opt.id ? 'unknown' : opt.id,
                      )
                    }
                    className={`spring-press min-h-[40px] rounded-full border text-xs font-bold transition ${
                      selected
                        ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                        : 'glass-control text-primary-ink hover:bg-white/60'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isMovingFast ? (
            <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-2xl border border-amber-300/80 bg-amber-50/90 px-3.5 py-2.5 text-xs font-semibold text-amber-950">
              <input
                type="checkbox"
                checked={passengerConfirmed}
                onChange={(e) => setPassengerConfirmed(e.target.checked)}
                className="h-4 w-4 accent-sky-600"
              />
              <span>Moving fast (~{Math.round((geo.speed ?? 0) * 3.6)} km/h) — confirm I&apos;m a passenger</span>
            </label>
          ) : null}

          {error ? (
            <div className="mt-3 rounded-2xl border border-rose-300 bg-rose-50/90 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          ) : null}

          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void handleSubmitTap()}
              disabled={!canSubmit || (isMovingFast && !passengerConfirmed)}
              className="spring-press flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-sky-600 to-blue-600 py-4 text-sm font-bold text-white shadow-xl shadow-sky-600/30 transition disabled:cursor-not-allowed disabled:opacity-45"
            >
              {state === 'uploading' ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  <span>Saving photo &amp; GPS location…</span>
                </>
              ) : geo.status !== 'ready' ? (
                <span>Waiting for GPS lock (&lt; 100 m)…</span>
              ) : isMovingFast && !passengerConfirmed ? (
                <span>Confirm passenger safety to report</span>
              ) : (
                <span>Save Photo &amp; Report</span>
              )}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
