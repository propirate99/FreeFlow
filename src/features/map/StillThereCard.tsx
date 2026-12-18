import { getCategoryMeta } from '../../config/categories';
import { updateDemoReport } from '../../core/demoStore';
import { isSupabaseConfigured, supabase } from '../../core/supabase';
import type { Report } from '../../core/types';
import { getClientId } from '../report/hash';

interface StillThereCardProps {
  report: Report | null;
  distanceMeters: number;
  onVoted: (reportId: string, vote: 'still_there' | 'cleared') => void;
  onDismiss: () => void;
}

export function StillThereCard({
  report,
  distanceMeters,
  onVoted,
  onDismiss,
}: StillThereCardProps) {
  if (!report) return null;

  const meta = getCategoryMeta(report.category);

  const castVote = async (vote: 'still_there' | 'cleared') => {
    const clientId = getClientId();
    onVoted(report.id, vote);

    if (isSupabaseConfigured && supabase) {
      try {
        await supabase.rpc('vote_report', {
          p_id: report.id,
          p_client: clientId,
          p_vote: vote,
        });
      } catch {
        // Ignore network errors so UI stays responsive
      }
      return;
    }

    const nextConfirm = (report.confirm_count ?? 0) + (vote === 'still_there' ? 1 : 0);
    const nextDeny = (report.deny_count ?? 0) + (vote === 'cleared' ? 1 : 0);
    const autoClear = nextDeny >= 3 && nextDeny > nextConfirm;

    updateDemoReport(report.id, {
      confirm_count: nextConfirm,
      deny_count: nextDeny,
      verified: nextConfirm >= 2 || report.cluster_count >= 2,
      last_confirmed_at:
        vote === 'still_there' ? new Date().toISOString() : report.last_confirmed_at,
      status: autoClear ? 'resolved' : report.status,
      resolved_at: autoClear ? new Date().toISOString() : report.resolved_at,
      resolution_source: autoClear ? 'crowd' : report.resolution_source,
    });
  };

  return (
    <div
      className="glass-surface-elevated animate-sheet-up rounded-3xl p-4 shadow-2xl"
      role="region"
      aria-label="Confirm road blockage status"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-xl">{meta.emoji}</span>
          <div>
            <p className="text-primary-ink text-xs font-bold">
              {meta.label} ~{Math.round(distanceMeters)} m away
            </p>
            <p className="text-secondary-ink text-[11px]">
              Help keep routes accurate — is it still blocking the road?
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss prompt"
          className="text-secondary-ink px-1.5 text-xs font-bold"
        >
          ✕
        </button>
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => void castVote('still_there')}
          className="glass-control spring-press min-h-[40px] flex-1 rounded-full py-2 text-xs font-bold text-amber-800"
        >
          👍 Still there
        </button>
        <button
          type="button"
          onClick={() => void castVote('cleared')}
          className="spring-press min-h-[40px] flex-1 rounded-full bg-emerald-600 py-2 text-xs font-bold text-white shadow-sm"
        >
          ✅ Cleared
        </button>
      </div>
    </div>
  );
}
