/**
 * Shared human/indoor privacy & rejection heuristics used across DB views,
 * realtime filters, notification alerts, and UI image components.
 */

export function descriptionMentionsHuman(text: string | null | undefined): boolean {
  if (!text) return false;
  return /\b(person|people|human|face|selfie|portrait|indoors|indoor|laptop|not related to any road)\b/i.test(
    text,
  );
}

export function isInvalidIndoorOrHumanReport(report: {
  confidence?: number | null;
  person_is_main_subject?: boolean | null;
  ai_description?: string | null;
}): boolean {
  if (report.person_is_main_subject === true) return true;
  if (typeof report.confidence === 'number' && report.confidence < 0.45) return true;
  return descriptionMentionsHuman(report.ai_description);
}

export function hasHumanPrivacyRisk(report: {
  contains_person?: boolean | null;
  person_is_main_subject?: boolean | null;
  image_url?: string | null;
  ai_description?: string | null;
}): boolean {
  return (
    Boolean(report.contains_person) ||
    Boolean(report.person_is_main_subject) ||
    !report.image_url ||
    descriptionMentionsHuman(report.ai_description)
  );
}
