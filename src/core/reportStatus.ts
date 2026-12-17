import type { AiStatus, ReportStatus } from './types';

export interface ReportVisibilityFields {
  status: ReportStatus;
  ai_status?: AiStatus | null;
  is_real?: boolean;
}

/**
 * True only after AI verification (or legacy/seed completion) for unresolved
 * reports that belong on live maps, route scoring, and nearby 1 km alerts.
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
  return true;
}

/**
 * True for AI-verified reports across both active and resolved lifecycles
 * (excludes still-queued `pending_ai` captures and fake `rejected` items).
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
  return true;
}
