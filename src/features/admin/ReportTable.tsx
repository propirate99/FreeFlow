import type { CivicReport } from "@core/types";
import { Button } from "@ui/Button";
import { AssignDropdown } from "./AssignDropdown";

interface ReportTableProps {
  reports: CivicReport[];
  onAssign: (reportId: string, department: string) => void;
  onResolve: (reportId: string) => void;
}

export function ReportTable({ reports, onAssign, onResolve }: ReportTableProps) {
  const sorted = [...reports].sort((a, b) => b.priority - a.priority);

  return (
    <div className="ff-table-wrap">
      <table className="ff-table">
        <thead>
          <tr>
            <th>Category</th>
            <th>Priority</th>
            <th>Department</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((report) => (
            <tr key={report.id}>
              <td>
                <strong>{report.category}</strong>
                <div className="ff-muted">{report.ai_description}</div>
              </td>
              <td>{report.priority}</td>
              <td>
                <AssignDropdown
                  value={report.department}
                  onChange={(dept) => onAssign(report.id, dept)}
                />
              </td>
              <td>{report.status}</td>
              <td>
                {report.status !== "resolved" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => onResolve(report.id)}
                  >
                    Mark Resolved
                  </Button>
                ) : (
                  <span>✓ Cleared</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
