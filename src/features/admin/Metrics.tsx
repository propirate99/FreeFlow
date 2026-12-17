import { PRIORITY_CONFIG } from "@config/priority";
import type { CivicReport } from "@core/types";

export function Metrics({ reports }: { reports: CivicReport[] }) {
  const openReports = reports.filter((r) => r.status !== "resolved" && r.status !== "rejected");
  const resolved = reports.filter((r) => r.status === "resolved" && r.resolved_at);

  const avgClearanceMinutes =
    resolved.length === 0
      ? 0
      : Math.round(
          resolved.reduce((acc, r) => {
            const diff =
              new Date(r.resolved_at!).getTime() - new Date(r.created_at).getTime();
            return acc + Math.max(0, diff / 60000);
          }, 0) / resolved.length,
        );

  const now = Date.now();
  const slaBreaches = openReports.filter((r) => {
    const slaHours = PRIORITY_CONFIG.slaHoursBySeverity[r.severity] ?? 24;
    const ageHours = (now - new Date(r.created_at).getTime()) / 3600000;
    return ageHours > slaHours;
  }).length;

  return (
    <div className="ff-metrics-grid">
      <div className="ff-metric">
        <span>Active Queue</span>
        <strong>{openReports.length}</strong>
      </div>
      <div className="ff-metric">
        <span>Verified Reports</span>
        <strong>{reports.filter((r) => r.is_real).length}</strong>
      </div>
      <div className="ff-metric">
        <span>Avg Clearance</span>
        <strong>{avgClearanceMinutes} min</strong>
      </div>
      <div className="ff-metric">
        <span>SLA Breaches</span>
        <strong>{slaBreaches}</strong>
      </div>
    </div>
  );
}
