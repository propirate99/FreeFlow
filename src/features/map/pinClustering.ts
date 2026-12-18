import type { Report } from '../../core/types';

export interface ClusteredPin {
  report: Report;
  count: number;
  hasBlocking: boolean;
  isSelected: boolean;
}

/**
 * Group overlapping active pins within ~20 m (0.0002 deg) so stacked rows at
 * the same spot collapse into a single readable badge pin.
 */
export function clusterCoincidentReports(
  reports: readonly Report[],
  blockingReportIds: ReadonlySet<string>,
  selectedReportId: string | null,
): ClusteredPin[] {
  const buckets = new Map<string, Report[]>();

  for (const r of reports) {
    const key = `${Math.round(r.lat * 5000)}_${Math.round(r.lng * 5000)}`;
    const group = buckets.get(key);
    if (group) {
      group.push(r);
    } else {
      buckets.set(key, [r]);
    }
  }

  const pins: ClusteredPin[] = [];
  buckets.forEach((group) => {
    const sorted = [...group].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
    const selectedMember = sorted.find((r) => r.id === selectedReportId);
    const rep = selectedMember ?? sorted[0];
    pins.push({
      report: rep,
      count: sorted.length,
      hasBlocking: sorted.some((r) => blockingReportIds.has(r.id)),
      isSelected: Boolean(selectedMember),
    });
  });

  return pins;
}
