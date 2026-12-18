import type { Report } from '../../core/types';

const HALF_LIFE_MIN: Record<string, number> = {
  event: 30,
  accident: 25,
  tree: 90,
  construction: 240,
};

/**
 * Computes a 0..1 trust & freshness weight for route blockage scoring.
 * Combines exponential half-life decay, blocked-lane factor, confirmation/confidence
 * trust, and a contested-report penalty when more users vote "cleared".
 */
export function reportWeight(r: Report, now = Date.now()): number {
  const ref = new Date(r.last_confirmed_at ?? r.created_at).getTime();
  const ageMin = Math.max(0, (now - ref) / 60_000);
  const freshness = Math.pow(0.5, ageMin / (HALF_LIFE_MIN[r.category] ?? 60));

  const lane =
    r.lanes_blocked === 'full'
      ? 1
      : r.lanes_blocked === 'partial'
        ? 0.5
        : r.lanes_blocked === 'none'
          ? 0.1
          : 0.6;

  const trust = r.verified ? 1 : Math.max(0.3, r.confidence ?? 0.5);
  const contested = (r.deny_count ?? 0) > (r.confirm_count ?? 0) ? 0.3 : 1;

  return freshness * lane * trust * contested;
}
