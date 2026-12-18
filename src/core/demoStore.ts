import { SEED_REPORTS } from './seedReports';
import type { Department, Report, ReportStatus } from './types';

type Listener = () => void;

let reports: Report[] = [...SEED_REPORTS].sort(sortByPriorityThenDate);
const listeners = new Set<Listener>();

function sortByPriorityThenDate(a: Report, b: Report): number {
  if (b.priority !== a.priority) return b.priority - a.priority;
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeDemoReports(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDemoReports(): Report[] {
  return reports;
}

export function addDemoReport(newReport: Report): void {
  reports = [newReport, ...reports].sort(sortByPriorityThenDate);
  notify();
}

export function updateDemoReport(
  id: string,
  patch: Partial<
    Pick<
      Report,
      | 'department'
      | 'status'
      | 'ai_status'
      | 'user_hint_category'
      | 'analyzed_at'
      | 'notified_at'
      | 'alert_radius_m'
      | 'category'
      | 'type'
      | 'severity'
      | 'priority'
      | 'ai_description'
      | 'ai_source'
      | 'is_real'
      | 'contains_person'
      | 'person_is_main_subject'
      | 'image_url'
      | 'road_blocked'
      | 'reward_points'
      | 'worker_payout_inr'
      | 'confidence'
      | 'lanes_blocked'
      | 'extent'
      | 'likely_temporary'
      | 'needs_confirmation'
      | 'expires_at'
      | 'last_confirmed_at'
      | 'confirm_count'
      | 'deny_count'
      | 'verified'
      | 'resolution_source'
      | 'assigned_at'
      | 'resolved_at'
      | 'after_image_url'
      | 'payout_status'
    >
  >,
): Report | null {
  let updated: Report | null = null;
  reports = reports
    .map((r) => {
      if (r.id !== id) return r;
      updated = { ...r, ...patch };
      return updated;
    })
    .sort(sortByPriorityThenDate);
  notify();
  return updated;
}

export function updateDemoDepartment(id: string, department: Department): Report | null {
  return updateDemoReport(id, {
    department,
    status: 'assigned',
    assigned_at: new Date().toISOString(),
  });
}

export function updateDemoStatus(id: string, status: ReportStatus): Report | null {
  return updateDemoReport(id, {
    status,
    resolved_at: status === 'resolved' ? new Date().toISOString() : null,
    ...(status === 'resolved' ? { payout_status: 'paid' as const } : {}),
  });
}
