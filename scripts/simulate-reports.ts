import { createClient } from "@supabase/supabase-js";
import { getDepartmentForCategory } from "../config/categories";
import { computePriorityScore } from "../config/priority";
import type { ReportCategory, ReportType } from "../src/core/types";

const SIMULATED_EVENTS: Array<{
  lat: number;
  lng: number;
  category: ReportCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  description: string;
}> = [
  {
    lat: 12.3127,
    lng: 76.649,
    category: "fallen_tree",
    type: "blockage",
    severity: 5,
    description: "Second citizen report confirming fallen tree blocking ambulance bay.",
  },
  {
    lat: 12.3012,
    lng: 76.6442,
    category: "waste",
    type: "cleanliness",
    severity: 4,
    description: "Fresh illegal waste dump near corner market.",
  },
];

async function simulate() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;

  for (let i = 0; i < SIMULATED_EVENTS.length; i += 1) {
    const evt = SIMULATED_EVENTS[i];
    const payload = {
      image_url: `https://placehold.co/640x480/dc2626/ffffff?text=Live+Demo+${i + 1}`,
      geom: `POINT(${evt.lng} ${evt.lat})`,
      gps_accuracy: 10,
      category: evt.category,
      type: evt.type,
      severity: evt.severity,
      is_real: true,
      ai_description: evt.description,
      department: getDepartmentForCategory(evt.category),
      priority: computePriorityScore({ severity: evt.severity, clusterCount: i + 1 }),
      status: "open",
    };

    if (url && key) {
      const supabase = createClient(url, key, { auth: { persistSession: false } });
      const { error } = await supabase.from("reports").insert(payload);
      if (error) {
        console.error(`Simulation step ${i + 1} failed:`, error.message);
      } else {
        console.log(`Fired live simulated report #${i + 1}: ${evt.category}`);
      }
    } else {
      console.log(`[Dry-run] Simulated report #${i + 1}:`, payload);
    }

    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
}

simulate();
