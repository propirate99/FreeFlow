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
export type LanesBlocked = 'none' | 'partial' | 'full' | 'unknown';
export type ExtentSize = 'small' | 'medium' | 'large';

export interface MockAnalysisResult {
  category: CanonicalCategory;
  type: ReportType;
  lanes_blocked: LanesBlocked;
  extent: ExtentSize;
  severity: 1 | 2 | 3 | 4 | 5;
  confidence: number;
  is_real_scene: boolean;
  contains_person: boolean;
  person_is_main_subject: boolean;
  likely_temporary: boolean;
  needs_confirmation: boolean;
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
    lanes_blocked: 'partial',
    extent: 'medium',
    severity: CATEGORY_MAP.tree.defaultSeverity,
    confidence: 0.78,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: false,
    needs_confirmation: false,
    road_blocked: true,
    description: CATEGORY_MAP.tree.defaultDesc,
  },
  accident: {
    category: 'accident',
    type: CATEGORY_MAP.accident.type,
    lanes_blocked: 'full',
    extent: 'large',
    severity: CATEGORY_MAP.accident.defaultSeverity,
    confidence: 0.84,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: true,
    needs_confirmation: false,
    road_blocked: true,
    description: CATEGORY_MAP.accident.defaultDesc,
  },
  construction: {
    category: 'construction',
    type: CATEGORY_MAP.construction.type,
    lanes_blocked: 'partial',
    extent: 'medium',
    severity: CATEGORY_MAP.construction.defaultSeverity,
    confidence: 0.8,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: false,
    needs_confirmation: false,
    road_blocked: true,
    description: CATEGORY_MAP.construction.defaultDesc,
  },
  event: {
    category: 'event',
    type: CATEGORY_MAP.event.type,
    lanes_blocked: 'full',
    extent: 'large',
    severity: CATEGORY_MAP.event.defaultSeverity,
    confidence: 0.75,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: true,
    needs_confirmation: false,
    road_blocked: true,
    description: CATEGORY_MAP.event.defaultDesc,
  },
  drainage: {
    category: 'drainage',
    type: CATEGORY_MAP.drainage.type,
    lanes_blocked: 'none',
    extent: 'medium',
    severity: CATEGORY_MAP.drainage.defaultSeverity,
    confidence: 0.74,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: false,
    needs_confirmation: false,
    road_blocked: false,
    description: CATEGORY_MAP.drainage.defaultDesc,
  },
  waste: {
    category: 'waste',
    type: CATEGORY_MAP.waste.type,
    lanes_blocked: 'none',
    extent: 'small',
    severity: CATEGORY_MAP.waste.defaultSeverity,
    confidence: 0.81,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: false,
    needs_confirmation: false,
    road_blocked: false,
    description: CATEGORY_MAP.waste.defaultDesc,
  },
  damage: {
    category: 'damage',
    type: CATEGORY_MAP.damage.type,
    lanes_blocked: 'partial',
    extent: 'medium',
    severity: CATEGORY_MAP.damage.defaultSeverity,
    confidence: 0.72,
    is_real_scene: true,
    contains_person: false,
    person_is_main_subject: false,
    likely_temporary: false,
    needs_confirmation: false,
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

export function analyzeMock(
  hintCategory?: string,
  forceFake = false,
  userLanesBlocked?: LanesBlocked,
): AnalysisResult {
  const fallback = getMockAnalysis(hintCategory);

  if (forceFake) {
    return {
      ...fallback,
      lanes_blocked: 'none',
      extent: 'small',
      severity: 1,
      confidence: 0.15,
      is_real_scene: false,
      contains_person: false,
      person_is_main_subject: false,
      likely_temporary: false,
      needs_confirmation: true,
      road_blocked: false,
      description: 'Rejected: submitted image does not depict a real outdoor street scene.',
      ai_source: 'mock',
    };
  }

  let confidence = fallback.confidence;
  let needs_confirmation = fallback.needs_confirmation;
  if (
    userLanesBlocked &&
    userLanesBlocked !== 'unknown' &&
    fallback.lanes_blocked !== 'unknown' &&
    userLanesBlocked !== fallback.lanes_blocked
  ) {
    confidence = Math.max(0, Number((confidence - 0.2).toFixed(2)));
    needs_confirmation = true;
  }

  return {
    ...fallback,
    confidence,
    needs_confirmation,
    ai_source: 'mock',
  };
}
