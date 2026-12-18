export type LanesBlocked = 'none' | 'partial' | 'full' | 'unknown';
export type ExtentSize = 'small' | 'medium' | 'large';
export type CanonicalReportCategory =
  | 'tree'
  | 'accident'
  | 'construction'
  | 'event'
  | 'drainage'
  | 'waste'
  | 'damage';

export interface ConservativeAssessment {
  category: CanonicalReportCategory;
  type: 'blockage' | 'cleanliness';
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
  ai_source: 'gemini' | 'mock';
}

const VALID_CATS: readonly CanonicalReportCategory[] = [
  'tree',
  'accident',
  'construction',
  'event',
  'drainage',
  'waste',
  'damage',
];

const VALID_LANES: readonly LanesBlocked[] = ['none', 'partial', 'full', 'unknown'];
const VALID_EXTENTS: readonly ExtentSize[] = ['small', 'medium', 'large'];

export function validateAndClampAssessment(
  raw: Record<string, unknown>,
  userLanesBlocked?: LanesBlocked,
  source: 'gemini' | 'mock' = 'gemini',
): ConservativeAssessment {
  const rawCat = String(raw.category ?? '').trim().toLowerCase();
  if (!VALID_CATS.includes(rawCat as CanonicalReportCategory)) {
    throw new Error(`Invalid category: ${rawCat}`);
  }

  const category = rawCat as CanonicalReportCategory;
  const type = raw.type === 'cleanliness' ? 'cleanliness' : 'blockage';

  const lanes_blocked: LanesBlocked = VALID_LANES.includes(
    raw.lanes_blocked as LanesBlocked,
  )
    ? (raw.lanes_blocked as LanesBlocked)
    : 'unknown';

  const extent: ExtentSize = VALID_EXTENTS.includes(raw.extent as ExtentSize)
    ? (raw.extent as ExtentSize)
    : 'medium';

  const numSev = Number(raw.severity ?? 3);
  const severity = (
    Number.isFinite(numSev) ? Math.min(5, Math.max(1, Math.round(numSev))) : 3
  ) as 1 | 2 | 3 | 4 | 5;

  const numConf = Number(raw.confidence ?? 0.6);
  let confidence = Number.isFinite(numConf)
    ? Math.min(1, Math.max(0, numConf))
    : 0.6;

  let needs_confirmation = Boolean(raw.needs_confirmation ?? confidence < 0.7);

  // Lower confidence and flag for crowd confirmation if citizen answer & AI assessment disagree
  if (
    userLanesBlocked &&
    userLanesBlocked !== 'unknown' &&
    lanes_blocked !== 'unknown' &&
    userLanesBlocked !== lanes_blocked
  ) {
    confidence = Math.max(0, Number((confidence - 0.2).toFixed(2)));
    needs_confirmation = true;
  }

  const road_blocked =
    typeof raw.road_blocked === 'boolean'
      ? raw.road_blocked
      : lanes_blocked === 'full' || lanes_blocked === 'partial';

  const rawIsReal =
    typeof raw.is_real_scene === 'boolean'
      ? raw.is_real_scene
      : typeof raw.is_real === 'boolean'
        ? raw.is_real
        : true;

  const description = String(raw.description ?? '').trim() || 'Reported street issue.';
  const indoorOrHuman = /\b(indoors|indoor|laptop|selfie|portrait|not related to any road)\b/i.test(
    description,
  );
  const mentionsPerson = /\b(person|people|human|face|selfie|portrait)\b/i.test(description);
  const person_is_main_subject = Boolean(raw.person_is_main_subject) || indoorOrHuman;
  const contains_person =
    Boolean(raw.contains_person) || person_is_main_subject || mentionsPerson;
  const is_real_scene = rawIsReal && !person_is_main_subject;

  const likely_temporary = Boolean(
    raw.likely_temporary ?? (category === 'event' || category === 'accident'),
  );

  return {
    category,
    type,
    lanes_blocked,
    extent,
    severity,
    confidence,
    is_real_scene,
    contains_person,
    person_is_main_subject,
    likely_temporary,
    needs_confirmation,
    road_blocked,
    description,
    ai_source: source,
  };
}
