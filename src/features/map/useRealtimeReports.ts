import { useEffect, useState } from "react";
import { eventBus } from "@core/eventBus";
import { supabase } from "@core/supabase";
import type { CivicReport } from "@core/types";

const INITIAL_DEMO_REPORTS: CivicReport[] = [
  {
    id: "demo-1",
    image_url: "",
    lat: 12.3125,
    lng: 76.6488,
    gps_accuracy: 12,
    category: "fallen_tree",
    type: "blockage",
    severity: 4,
    is_real: true,
    ai_description: "Fallen tree near K.R. Hospital corridor.",
    priority: 12,
    department: "Parks/Horticulture",
    status: "open",
    created_at: new Date().toISOString(),
  },
  {
    id: "demo-2",
    image_url: "",
    lat: 12.3052,
    lng: 76.641,
    gps_accuracy: 18,
    category: "drainage",
    type: "cleanliness",
    severity: 3,
    is_real: true,
    ai_description: "Blocked stormwater drain with litter accumulation.",
    priority: 6,
    department: "Sanitation",
    status: "assigned",
    created_at: new Date().toISOString(),
    assigned_at: new Date().toISOString(),
  },
];

export function useRealtimeReports() {
  const [reports, setReports] = useState<CivicReport[]>(INITIAL_DEMO_REPORTS);

  useEffect(() => {
    const unsubSubmit = eventBus.on("report:submitted", (report) => {
      setReports((prev) => [report, ...prev]);
    });
    const unsubUpdate = eventBus.on("report:updated", (updated) => {
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    });

    if (!supabase) {
      return () => {
        unsubSubmit();
        unsubUpdate();
      };
    }

    const channel = supabase
      .channel("live-reports")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reports" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const row = payload.new as Partial<CivicReport>;
            if (row.id) {
              setReports((prev) => [
                {
                  ...INITIAL_DEMO_REPORTS[0],
                  ...row,
                  id: row.id!,
                },
                ...prev.filter((r) => r.id !== row.id),
              ]);
            }
          }
        },
      )
      .subscribe();

    return () => {
      unsubSubmit();
      unsubUpdate();
      supabase?.removeChannel(channel);
    };
  }, []);

  return { reports, setReports };
}
