export type CanonicalCategory =
  | 'tree'
  | 'accident'
  | 'construction'
  | 'event'
  | 'drainage'
  | 'waste'
  | 'damage';

export type ReportCategory = CanonicalCategory;
export type ReportType = 'blockage' | 'cleanliness';

export interface MockAnalysisResult {
  category: CanonicalCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  is_real_scene: boolean;
  road_blocked: boolean;
  description: string;
}

export interface AnalysisResult extends MockAnalysisResult {
  ai_source: 'gemini' | 'mock';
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

export const CATEGORY_MAP: Record<
  CanonicalCategory,
  {
    type: ReportType;
    department: string;
    defaultSeverity: 1 | 2 | 3 | 4 | 5;
    defaultDesc: string;
  }
> = {
  tree: {
    type: 'blockage',
    department: 'Parks',
    defaultSeverity: 4,
    defaultDesc: 'Fallen tree trunk blocking lanes of traffic near the curb.',
  },
  accident: {
    type: 'blockage',
    department: 'Traffic Police',
    defaultSeverity: 5,
    defaultDesc: 'Vehicle collision obstructing the main intersection.',
  },
  construction: {
    type: 'blockage',
    department: 'Public Works',
    defaultSeverity: 3,
    defaultDesc: 'Unmarked excavation trench and barriers narrowing the carriageway.',
  },
  event: {
    type: 'blockage',
    department: 'Police',
    defaultSeverity: 3,
    defaultDesc: 'Street gathering and temporary barricades closing vehicular access.',
  },
  drainage: {
    type: 'cleanliness',
    department: 'Civic Maintenance',
    defaultSeverity: 4,
    defaultDesc: 'Overflowing storm drain flooding the roadside and pedestrian walkway.',
  },
  waste: {
    type: 'cleanliness',
    department: 'Sanitation',
    defaultSeverity: 3,
    defaultDesc: 'Uncollected garbage pile spilling onto the road shoulder.',
  },
  damage: {
    type: 'blockage',
    department: 'Public Works',
    defaultSeverity: 4,
    defaultDesc: 'Deep pothole and collapsed asphalt edge forcing vehicles to swerve.',
  },
};

const CATEGORY_ALIASES: Record<string, CanonicalCategory> = {
  tree: 'tree',
  fallen_tree: 'tree',
  accident: 'accident',
  construction: 'construction',
  event: 'event',
  festival: 'event',
  event_festival: 'event',
  drainage: 'drainage',
  waste: 'waste',
  damage: 'damage',
  property_damage: 'damage',
};

export const MOCK_RESULTS: Record<CanonicalCategory, MockAnalysisResult> = {
  tree: {
    category: 'tree',
    type: CATEGORY_MAP.tree.type,
    severity: CATEGORY_MAP.tree.defaultSeverity,
    is_real_scene: true,
    road_blocked: true,
    description: CATEGORY_MAP.tree.defaultDesc,
  },
  accident: {
    category: 'accident',
    type: CATEGORY_MAP.accident.type,
    severity: CATEGORY_MAP.accident.defaultSeverity,
    is_real_scene: true,
    road_blocked: true,
    description: CATEGORY_MAP.accident.defaultDesc,
  },
  construction: {
    category: 'construction',
    type: CATEGORY_MAP.construction.type,
    severity: CATEGORY_MAP.construction.defaultSeverity,
    is_real_scene: true,
    road_blocked: true,
    description: CATEGORY_MAP.construction.defaultDesc,
  },
  event: {
    category: 'event',
    type: CATEGORY_MAP.event.type,
    severity: CATEGORY_MAP.event.defaultSeverity,
    is_real_scene: true,
    road_blocked: true,
    description: CATEGORY_MAP.event.defaultDesc,
  },
  drainage: {
    category: 'drainage',
    type: CATEGORY_MAP.drainage.type,
    severity: CATEGORY_MAP.drainage.defaultSeverity,
    is_real_scene: true,
    road_blocked: false,
    description: CATEGORY_MAP.drainage.defaultDesc,
  },
  waste: {
    category: 'waste',
    type: CATEGORY_MAP.waste.type,
    severity: CATEGORY_MAP.waste.defaultSeverity,
    is_real_scene: true,
    road_blocked: false,
    description: CATEGORY_MAP.waste.defaultDesc,
  },
  damage: {
    category: 'damage',
    type: CATEGORY_MAP.damage.type,
    severity: CATEGORY_MAP.damage.defaultSeverity,
    is_real_scene: true,
    road_blocked: true,
    description: CATEGORY_MAP.damage.defaultDesc,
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

export function analyzeMock(hintCategory?: string, forceFake = false): AnalysisResult {
  const fallback = getMockAnalysis(hintCategory);

  if (forceFake) {
    return {
      ...fallback,
      severity: 1,
      is_real_scene: false,
      road_blocked: false,
      description: 'Rejected: submitted image does not depict a real outdoor street scene.',
      ai_source: 'mock',
    };
  }

  return {
    ...fallback,
    ai_source: 'mock',
  };
}
