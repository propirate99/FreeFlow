import { createClient } from "@supabase/supabase-js";
import { getDepartmentForCategory } from "../config/categories";
import { computePriorityScore } from "../config/priority";
import type { ReportCategory, ReportType } from "../src/core/types";

interface DemoSeedItem {
  lat: number;
  lng: number;
  category: ReportCategory;
  type: ReportType;
  severity: 1 | 2 | 3 | 4 | 5;
  ai_description: string;
  nearHospital?: boolean;
}

const SEED_REPORTS: DemoSeedItem[] = [
  {
    lat: 12.3125,
    lng: 76.6488,
    category: "fallen_tree",
    type: "blockage",
    severity: 4,
    ai_description: "Fallen tree partially blocking K.R. Hospital access lane.",
    nearHospital: true,
  },
  {
    lat: 12.3052,
    lng: 76.641,
    category: "drainage",
    type: "cleanliness",
    severity: 3,
    ai_description: "Overflowing stormwater drain with roadside litter.",
  },
  {
    lat: 12.3088,
    lng: 76.6525,
    category: "construction",
    type: "blockage",
    severity: 3,
    ai_description: "Unmarked road excavation narrowing two-lane carriageway.",
  },
];

async function runSeed() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !key) {
    console.log("Supabase env vars not set; printing dry-run demo seed payload:");
    console.log(JSON.stringify(SEED_REPORTS, null, 2));
    return;
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const rows = SEED_REPORTS.map((item) => ({
    image_url: `https://placehold.co/640x480/0f172a/ffffff?text=${encodeURIComponent(item.category)}`,
    geom: `POINT(${item.lng} ${item.lat})`,
    gps_accuracy: 15,
    category: item.category,
    type: item.type,
    severity: item.severity,
    is_real: true,
    ai_description: item.ai_description,
    department: getDepartmentForCategory(item.category),
    priority: computePriorityScore({
      severity: item.severity,
      clusterCount: 1,
      nearHospital: item.nearHospital,
    }),
    status: "open",
  }));

  const { error } = await supabase.from("reports").insert(rows);
  if (error) {
    console.error("Failed to seed reports:", error.message);
    process.exit(1);
  }
  console.log(`Seeded ${rows.length} demo reports successfully.`);
}

runSeed();
