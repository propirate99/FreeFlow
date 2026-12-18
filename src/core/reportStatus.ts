import { isInvalidIndoorOrHumanReport } from './privacyFilter';
import type { AiStatus, ReportStatus } from './types';

export interface ReportVisibilityFields {
  status: ReportStatus;
  ai_status?: AiStatus | null;
  is_real?: boolean;
  confidence?: number | null;
  person_is_main_subject?: boolean | null;
  ai_description?: string | null;
}

/**
 * True only after AI verification (or legacy/seed completion) for unresolved
 * outdoor hazard reports that belong on live maps, route scoring, and alerts.
 */
export function isReportVerifiedActive(report: ReportVisibilityFields): boolean {
  if (report.is_real === false) return false;
  if (
    report.status === 'pending_ai' ||
    report.status === 'resolved' ||
    report.status === 'rejected'
  ) {
    return false;
  }
  if (
    report.ai_status === 'pending' ||
    report.ai_status === 'processing' ||
    report.ai_status === 'rejected'
  ) {
    return false;
  }
  if (isInvalidIndoorOrHumanReport(report)) {
    return false;
  }
  return true;
}

/**
 * True for AI-verified outdoor hazard reports across active and resolved
 * lifecycles (excludes pending_ai, fake/rejected, < 0.45 confidence, and indoor/human scenes).
 */
export function isReportVerifiedDispatchable(report: ReportVisibilityFields): boolean {
  if (report.is_real === false) return false;
  if (report.status === 'pending_ai' || report.status === 'rejected') {
    return false;
  }
  if (
    report.ai_status === 'pending' ||
    report.ai_status === 'processing' ||
    report.ai_status === 'rejected'
  ) {
    return false;
  }
  if (isInvalidIndoorOrHumanReport(report)) {
    return false;
  }
  return true;
}
