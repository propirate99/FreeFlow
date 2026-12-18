import { describe, expect, it } from 'vitest';
import { MAP_CONFIG } from '../src/config/maps';
import {
  haversineDistanceMeters,
  pointToPolylineDistanceMeters,
} from '../src/core/geo';
import { coarse, neighbourKeys, tileKey, tileOf } from '../src/core/tiles';
import type { Report } from '../src/core/types';
import { alertRadiusM, isAhead } from '../src/features/alerts/range';
import { validateAndClampAssessment } from '../src/features/report/aiValidation';
import {
  buildAppleMapsUrl,
  buildGoogleMapsUrl,
  detectPreferredMapsPlatform,
  sampleWaypoints,
} from '../src/features/routing/mapsHandoff';
import { reportWeight } from '../src/features/routing/reportWeight';

const baseReport: Report = {
  id: 'r1',
  image_url: 'https://example.com/1.jpg',
  lat: 12.9716,
  lng: 77.5946,
  gps_accuracy: 12,
  category: 'accident',
  type: 'blockage',
  severity: 5,
  ai_description: 'Test accident',
  cluster_count: 1,
  priority: 80,
  department: 'Traffic Police',
  status: 'open',
  created_at: new Date().toISOString(),
  assigned_at: null,
  resolved_at: null,
};

describe('Trust-weighted scoring and validation', () => {
  it('gives stale accident reports (> 3 hours old) weight < 0.15', () => {
    const oldTime = new Date(Date.now() - 180 * 60_000).toISOString();
    const stale: Report = {
      ...baseReport,
      created_at: oldTime,
      last_confirmed_at: oldTime,
      lanes_blocked: 'full',
      verified: true,
    };
    expect(reportWeight(stale)).toBeLessThan(0.15);
  });

  it('gives verified full-lane fresh reports weight > 0.8', () => {
    const fresh: Report = {
      ...baseReport,
      last_confirmed_at: new Date().toISOString(),
      lanes_blocked: 'full',
      verified: true,
      confirm_count: 3,
      deny_count: 0,
    };
    expect(reportWeight(fresh)).toBeGreaterThan(0.8);
  });

  it('reduces weight when contested (deny_count > confirm_count)', () => {
    const contested: Report = {
      ...baseReport,
      last_confirmed_at: new Date().toISOString(),
      lanes_blocked: 'full',
      verified: true,
      confirm_count: 1,
      deny_count: 2,
    };
    expect(reportWeight(contested)).toBeLessThanOrEqual(0.35);
  });

  it('lowers AI confidence by 0.2 and clamps severity when user road-blocked answer disagrees', () => {
    const out = validateAndClampAssessment(
      {
        category: 'tree',
        type: 'blockage',
        lanes_blocked: 'none',
        extent: 'small',
        severity: 8,
        confidence: 0.85,
        is_real_scene: true,
        likely_temporary: false,
        needs_confirmation: false,
        description: 'Tree near curb',
      },
      'full',
    );
    expect(out.severity).toBe(5);
    expect(out.confidence).toBeCloseTo(0.65, 2);
    expect(out.needs_confirmation).toBe(true);
  });

  it('computes 3x3 ~1.1km neighbour tiles, coarse DPDP coords, speed range, and ahead bearing', () => {
    const [tx, ty] = tileOf(12.9716, 77.5946);
    expect(tileKey(tx, ty)).toBe('1297_7759');
    expect(neighbourKeys(12.9716, 77.5946)).toHaveLength(9);
    expect(coarse(12.971689)).toBe(12.972);

    expect(alertRadiusM(15, 4)).toBe(Math.round(15 * 90 * 1.5));
    expect(isAhead({ lat: 12.97, lng: 77.59, heading: 0 }, { lat: 12.975, lng: 77.59 })).toBe(true);
    expect(isAhead({ lat: 12.97, lng: 77.59, heading: 180 }, { lat: 12.975, lng: 77.59 })).toBe(false);
  });

  it('samples up to 3 waypoints and builds Google/Apple Maps deep links with travel mode', () => {
    const poly = [
      { lat: 12.97, lng: 77.59 },
      { lat: 12.971, lng: 77.591 },
      { lat: 12.972, lng: 77.592 },
      { lat: 12.973, lng: 77.593 },
      { lat: 12.974, lng: 77.594 },
      { lat: 12.975, lng: 77.595 },
    ];
    expect(sampleWaypoints(poly, 3)).toHaveLength(3);
    const drivingUrl = buildGoogleMapsUrl(poly[0], poly[5], poly);
    expect(drivingUrl).toContain('google.com/maps/dir');
    expect(drivingUrl).toContain('travelmode=driving');
    expect(drivingUrl).toContain('dir_action=navigate');

    const twoWheelerUrl = buildGoogleMapsUrl(poly[0], poly[5], poly, 'two-wheeler');
    expect(twoWheelerUrl).toContain('travelmode=two-wheeler');
    expect(buildAppleMapsUrl(poly[0], poly[5], poly)).toContain('maps.apple.com');

    expect(detectPreferredMapsPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('apple');
    expect(detectPreferredMapsPlatform('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('google');
    expect(MAP_CONFIG.tileAttribution).toContain('OpenStreetMap');
    expect(MAP_CONFIG.osrmBaseUrl).toContain('http');
  });

  it('computes haversine and point-to-polyline distances accurately in meters', () => {
    const origin = { lat: 12.97, lng: 77.59 };
    const north111m = { lat: 12.971, lng: 77.59 };
    const dist = haversineDistanceMeters(origin, north111m);
    expect(dist).toBeGreaterThan(105);
    expect(dist).toBeLessThan(118);

    const line = [
      { lat: 12.97, lng: 77.59 },
      { lat: 12.97, lng: 77.6 },
    ];
    const onLine = pointToPolylineDistanceMeters({ lat: 12.97, lng: 77.595 }, line);
    const offsetNorth = pointToPolylineDistanceMeters({ lat: 12.9705, lng: 77.595 }, line);
    expect(onLine).toBeLessThan(1);
    expect(offsetNorth).toBeGreaterThan(50);
    expect(offsetNorth).toBeLessThan(60);
  });
});
