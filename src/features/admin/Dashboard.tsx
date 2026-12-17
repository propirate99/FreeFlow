import { eventBus } from "@core/eventBus";
import type { CivicReport } from "@core/types";
import { useRealtimeReports } from "@features/map";
import { ClusterMap } from "./ClusterMap";
import { Metrics } from "./Metrics";
import { ReportTable } from "./ReportTable";

export function Dashboard({ reportsOverride }: { reportsOverride?: CivicReport[] }) {
  const { reports, setReports } = useRealtimeReports();
  const activeList = reportsOverride ?? reports;

  const handleAssign = (reportId: string, department: string) => {
    const now = new Date().toISOString();
    setReports((prev) =>
      prev.map((r) => {
        if (r.id !== reportId) return r;
        const updated: CivicReport = {
          ...r,
          department,
          status: "assigned",
          assigned_at: r.assigned_at ?? now,
        };
        eventBus.emit("report:updated", updated);
        return updated;
      }),
    );
  };

  const handleResolve = (reportId: string) => {
    const now = new Date().toISOString();
    setReports((prev) =>
      prev.map((r) => {
        if (r.id !== reportId) return r;
        const updated: CivicReport = {
          ...r,
          status: "resolved",
          resolved_at: now,
        };
        eventBus.emit("report:updated", updated);
        return updated;
      }),
    );
    eventBus.emit("toast:show", {
      message: "Incident marked resolved and clearance time recorded.",
      kind: "success",
    });
  };

  return (
    <div className="ff-admin">
      <h2>Municipal Officer Dashboard</h2>
      <Metrics reports={activeList} />
      <ClusterMap reports={activeList} />
      <ReportTable
        reports={activeList}
        onAssign={handleAssign}
        onResolve={handleResolve}
      />
    </div>
  );
}
