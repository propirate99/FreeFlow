import { describe, expect, it } from 'vitest';
import {
  CATEGORY_MAP,
  analyzeMock,
  getMockAnalysis,
  normalizeCategory,
} from '../supabase/functions/analyze-report/mock';

describe('analyze-report mock & category normalization', () => {
  it('normalizes canonical and legacy category aliases', () => {
    expect(normalizeCategory('tree')).toBe('tree');
    expect(normalizeCategory('fallen_tree')).toBe('tree');
    expect(normalizeCategory('property_damage')).toBe('damage');
    expect(normalizeCategory('festival')).toBe('event');
    expect(normalizeCategory('unknown_cat')).toBeNull();
  });

  it('marks blockage vs cleanliness defaults properly in analyzeMock', () => {
    const tree = analyzeMock('tree');
    expect(tree.category).toBe('tree');
    expect(tree.type).toBe('blockage');
    expect(tree.road_blocked).toBe(true);
    expect(tree.is_real_scene).toBe(true);
    expect(tree.ai_source).toBe('mock');

    const waste = analyzeMock('waste');
    expect(waste.category).toBe('waste');
    expect(waste.type).toBe('cleanliness');
    expect(waste.road_blocked).toBe(false);
    expect(CATEGORY_MAP.waste.department).toBe('Sanitation');
  });

  it('flags forced fake submissions with is_real_scene = false and severity 1', () => {
    const fake = analyzeMock('accident', true);
    expect(fake.is_real_scene).toBe(false);
    expect(fake.road_blocked).toBe(false);
    expect(fake.severity).toBe(1);
    expect(fake.ai_source).toBe('mock');
    expect(getMockAnalysis(undefined).category).toBe('tree');
  });
});
