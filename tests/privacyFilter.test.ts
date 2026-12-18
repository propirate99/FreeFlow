import { describe, expect, it } from 'vitest';
import {
  descriptionMentionsHuman,
  hasHumanPrivacyRisk,
  isInvalidIndoorOrHumanReport,
} from '../src/core/privacyFilter';
import { isReportVerifiedActive, isReportVerifiedDispatchable } from '../src/core/reportStatus';
import type { Report } from '../src/core/types';
import { clusterCoincidentReports } from '../src/features/map/pinClustering';

const baseRoadReport: Report = {
  id: 'road-1',
  image_url: 'https://example.com/road.jpg',
  lat: 12.2958,
  lng: 76.6394,
  gps_accuracy: 10,
  category: 'waste',
  type: 'cleanliness',
  severity: 3,
  confidence: 0.9,
  contains_person: false,
  person_is_main_subject: false,
  ai_description: 'Garbage pile blocking roadside curb.',
  cluster_count: 1,
  priority: 45,
  department: 'Sanitation',
  status: 'open',
  created_at: new Date().toISOString(),
  assigned_at: null,
  resolved_at: null,
};

describe('Privacy & AI scene rejection filters', () => {
  it('rejects low-confidence (< 0.45), person-focused, or indoor/laptop reports from active feed & dispatch', () => {
    expect(isReportVerifiedActive(baseRoadReport)).toBe(true);
    expect(isReportVerifiedDispatchable(baseRoadReport)).toBe(true);

    const lowConfidence: Report = { ...baseRoadReport, id: 'low-conf', confidence: 0.1 };
    expect(isInvalidIndoorOrHumanReport(lowConfidence)).toBe(true);
    expect(isReportVerifiedActive(lowConfidence)).toBe(false);
    expect(isReportVerifiedDispatchable(lowConfidence)).toBe(false);

    const personSubject: Report = {
      ...baseRoadReport,
      id: 'selfie-1',
      person_is_main_subject: true,
    };
    expect(isReportVerifiedActive(personSubject)).toBe(false);
    expect(isReportVerifiedDispatchable(personSubject)).toBe(false);

    const indoorText: Report = {
      ...baseRoadReport,
      id: 'indoor-1',
      ai_description: 'The image shows people working with laptops indoors and is not related to any road issue.',
    };
    expect(descriptionMentionsHuman(indoorText.ai_description)).toBe(true);
    expect(isReportVerifiedActive(indoorText)).toBe(false);
    expect(isReportVerifiedDispatchable(indoorText)).toBe(false);
  });

  it('masks images whenever contains_person, null image_url, or human description is detected', () => {
    expect(hasHumanPrivacyRisk(baseRoadReport)).toBe(false);
    expect(hasHumanPrivacyRisk({ ...baseRoadReport, contains_person: true })).toBe(true);
    expect(hasHumanPrivacyRisk({ ...baseRoadReport, image_url: null })).toBe(true);
    expect(
      hasHumanPrivacyRisk({
        ...baseRoadReport,
        ai_description: 'A person standing indoors near a desk.',
      }),
    ).toBe(true);
  });

  it('collapses coincident overlapping pins within ~20 m into one clustered pin', () => {
    const overlapping: Report[] = Array.from({ length: 5 }, (_, idx) => ({
      ...baseRoadReport,
      id: `dup-${idx}`,
      lat: 12.2958 + idx * 0.00001,
      lng: 76.6394 + idx * 0.00001,
      priority: 30 + idx * 5,
    }));
    const distant: Report = {
      ...baseRoadReport,
      id: 'far-1',
      lat: 12.31,
      lng: 76.66,
      priority: 50,
    };

    const clustered = clusterCoincidentReports([...overlapping, distant], new Set(), null);
    expect(clustered).toHaveLength(2);
    const stacked = clustered.find((p) => p.count === 5);
    expect(stacked).toBeDefined();
    expect(stacked?.report.id).toBe('dup-4');
  });
});
