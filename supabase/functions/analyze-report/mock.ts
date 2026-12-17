export type CanonicalCategory =
  | 'tree'
  | 'accident'
  | 'construction'
  | 'event'
  | 'drainage'
  | 'waste'
  | 'damage';

export type ReportType = 'blockage' | 'cleanliness';

export interface MockAnalysisResult {
  category: CanonicalCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  is_real_scene: boolean;
  description: string;
}

export const ALLOWED_CATEGORIES: readonly CanonicalCategory[] = [
  'tree',
  'accident',
  'construction',
  'event',
  'drainage',
  'waste',
  'damage',
];

const CATEGORY_ALIASES: Record<string, CanonicalCategory> = {
  tree: 'tree',
  fallen_tree: 'tree',
  accident: 'accident',
  construction: 'construction',
  event: 'event',
  festival: 'event',
  drainage: 'drainage',
  waste: 'waste',
  damage: 'damage',
  property_damage: 'damage',
};

export const MOCK_RESULTS: Record<CanonicalCategory, MockAnalysisResult> = {
  tree: {
    category: 'tree',
    type: 'blockage',
    severity: 4,
    is_real_scene: true,
    description: 'Fallen tree trunk blocking both lanes of traffic near the curb.',
  },
  accident: {
    category: 'accident',
    type: 'blockage',
    severity: 5,
    is_real_scene: true,
    description: 'Two-vehicle collision obstructing the main intersection.',
  },
  construction: {
    category: 'construction',
    type: 'blockage',
    severity: 3,
    is_real_scene: true,
    description: 'Unmarked excavation trench and barriers narrowing the carriageway.',
  },
  event: {
    category: 'event',
    type: 'blockage',
    severity: 3,
    is_real_scene: true,
    description: 'Street gathering and temporary barricades closing vehicular access.',
  },
  drainage: {
    category: 'drainage',
    type: 'cleanliness',
    severity: 4,
    is_real_scene: true,
    description: 'Overflowing storm drain flooding the roadside and pedestrian walkway.',
  },
  waste: {
    category: 'waste',
    type: 'cleanliness',
    severity: 3,
    is_real_scene: true,
    description: 'Uncollected garbage pile spilling onto the road shoulder.',
  },
  damage: {
    category: 'damage',
    type: 'blockage',
    severity: 4,
    is_real_scene: true,
    description: 'Deep pothole and collapsed asphalt edge forcing vehicles to swerve.',
  },
};

export function normalizeCategory(value: unknown): CanonicalCategory | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  return CATEGORY_ALIASES[key] ?? null;
}

export function isValidCategory(value: unknown): value is CanonicalCategory {
  return typeof value === 'string' && ALLOWED_CATEGORIES.includes(value as CanonicalCategory);
}

export function getMockAnalysis(category?: unknown): MockAnalysisResult {
  const normalized = normalizeCategory(category);
  if (normalized) {
    return MOCK_RESULTS[normalized];
  }
  return MOCK_RESULTS.tree;
}
