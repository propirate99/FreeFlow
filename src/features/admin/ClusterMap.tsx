import type { CivicReport } from "@core/types";

export function ClusterMap({ reports }: { reports: CivicReport[] }) {
  const clusters = new Map<string, { count: number; maxPriority: number; dept: string }>();

  for (const r of reports) {
    if (r.status === "resolved" || r.status === "rejected") continue;
    const key = r.cluster_id ?? r.id;
    const current = clusters.get(key) ?? {
      count: 0,
      maxPriority: 0,
      dept: r.department,
    };
    current.count += 1;
    current.maxPriority = Math.max(current.maxPriority, r.priority);
    clusters.set(key, current);
  }

  return (
    <div className="ff-card">
      <h3>Active Spatial Clusters ({clusters.size})</h3>
      <ul className="ff-cluster-list">
        {Array.from(clusters.entries()).map(([id, info]) => (
          <li key={id}>
            <strong>{info.dept}</strong> · {info.count} report(s) · Peak Priority {info.maxPriority}
          </li>
        ))}
      </ul>
    </div>
  );
}
