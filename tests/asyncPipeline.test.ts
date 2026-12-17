import { describe, expect, it } from 'vitest';
import {
  isReportVerifiedActive,
  isReportVerifiedDispatchable,
} from '../src/core/reportStatus';
import type { Report } from '../src/core/types';
import { computeMetrics } from '../src/features/admin/Metrics';
import { isSlaBreached } from '../src/features/admin/ReportTable';
import { countWasteSpotsByRoute } from '../src/features/cleanliness/CleanRouteTag';
import { scoreRoutes } from '../src/features/routing/routeScorer';

const BASE_REPORT: Report = {
  id: 'async-test-1',
  image_url: 'https://example.com/photo.jpg',
  lat: 12.9716,
  lng: 77.5946,
  gps_accuracy: 12,
  category: 'tree',
  type: 'blockage',
  severity: 4,
  ai_description: 'Captured — queued for background AI categorization.',
  ai_status: 'pending',
  cluster_count: 1,
  priority: 0,
  department: null,
  status: 'pending_ai',
  created_at: new Date(Date.now() - 6 * 3_600_000).toISOString(),
  assigned_at: null,
  resolved_at: null,
};

describe('Async Save-First AI verification gates', () => {
  it('excludes pending_ai and rejected reports from live map, routing, metrics, and SLA', () => {
    const pending = { ...BASE_REPORT };
    const processing: Report = { ...BASE_REPORT, ai_status: 'processing' };
    const fakeRejected: Report = {
      ...BASE_REPORT,
      status: 'rejected',
      ai_status: 'rejected',
      is_real: false,
    };

    expect(isReportVerifiedActive(pending)).toBe(false);
    expect(isReportVerifiedDispatchable(pending)).toBe(false);
    expect(isReportVerifiedActive(processing)).toBe(false);
    expect(isReportVerifiedActive(fakeRejected)).toBe(false);
    expect(isSlaBreached(pending)).toBe(false);
    expect(isSlaBreached(fakeRejected)).toBe(false);

    const metrics = computeMetrics([pending, fakeRejected]);
    expect(metrics.total).toBe(0);
    expect(metrics.openCount).toBe(0);
    expect(metrics.slaBreaches).toBe(0);

    const route = [
      {
        id: 'r1',
        distance: 500,
        duration: 120,
        geometry: [
          [12.9716, 77.5946],
          [12.972, 77.595],
        ] as [number, number][],
      },
    ];
    const scored = scoreRoutes(route, [pending, fakeRejected], 'normal');
    expect(scored[0].blockageCount).toBe(0);

    const waste = countWasteSpotsByRoute(scored, [
      { ...pending, type: 'cleanliness' },
      { ...fakeRejected, type: 'cleanliness' },
    ]);
    expect(waste.r1).toBe(0);
  });

  it('activates map pins, routing penalty, and dispatch metrics once AI completes', () => {
    const verified: Report = {
      ...BASE_REPORT,
      status: 'open',
      ai_status: 'completed',
      is_real: true,
      department: 'Parks',
      priority: 74,
    };

    expect(isReportVerifiedActive(verified)).toBe(true);
    expect(isReportVerifiedDispatchable(verified)).toBe(true);
    expect(isSlaBreached(verified)).toBe(true);

    const metrics = computeMetrics([verified]);
    expect(metrics.total).toBe(1);
    expect(metrics.openCount).toBe(1);
  });
});
