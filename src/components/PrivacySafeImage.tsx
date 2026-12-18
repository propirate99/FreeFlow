import { useState } from 'react';
import { getCategoryMeta } from '../config/categories';
import { hasHumanPrivacyRisk } from '../core/privacyFilter';
import type { Report } from '../core/types';

interface PrivacySafeImageProps {
  report: Report;
  className?: string;
  allowRevealForAdmin?: boolean;
}

export function PrivacySafeImage({
  report,
  className = 'h-24 w-28 rounded-2xl object-cover',
  allowRevealForAdmin = false,
}: PrivacySafeImageProps) {
  const [revealed, setRevealed] = useState(false);
  const meta = getCategoryMeta(report.category);

  const humanRisk = hasHumanPrivacyRisk(report);

  if (humanRisk && (!allowRevealForAdmin || !revealed)) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden border border-white/60 bg-slate-900/10 p-2 text-center backdrop-blur-xl ${className}`}
      >
        {report.image_url ? (
          <img
            src={report.image_url}
            alt="Privacy protected"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
        ) : null}
        <div className="relative z-10 flex flex-col items-center gap-1">
          <span className="text-base leading-none" aria-hidden="true">
            🛡️
          </span>
          <span className="text-primary-ink text-[9.5px] font-bold leading-tight">
            Human / Privacy Hidden
          </span>
          {allowRevealForAdmin && report.image_url ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setRevealed(true);
              }}
              className="mt-0.5 rounded-full bg-slate-900/80 px-2 py-0.5 text-[9px] font-semibold text-white"
            >
              Admin Reveal
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <img
      src={report.image_url ?? undefined}
      alt={meta.label}
      loading="lazy"
      className={className}
    />
  );
}
