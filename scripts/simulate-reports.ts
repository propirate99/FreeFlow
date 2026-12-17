import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { DEMO_CENTER } from './seed';

const CATEGORIES = [
  { id: 'tree', type: 'blockage', desc: 'Freshly snapped tree branch obstructing lane.' },
  { id: 'accident', type: 'blockage', desc: 'Minor traffic collision slowing crossroad.' },
  { id: 'drainage', type: 'cleanliness', desc: 'Burst curb pipe pooling water onto asphalt.' },
  { id: 'waste', type: 'cleanliness', desc: 'Illegal dumping spotted near intersection.' },
] as const;

async function insertOneReport() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error('Missing VITE_SUPABASE_URL/SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  }

  const supabase = createClient(url, serviceRoleKey);
  const pick = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
  const severity = Math.floor(Math.random() * 4) + 2;

  // Keep within ~700m so 1km alert banner triggers reliably during stage demo
  const lat = DEMO_CENTER.lat + (Math.random() - 0.5) * 0.008;
  const lng = DEMO_CENTER.lng + (Math.random() - 0.5) * 0.008;

  const { data, error } = await supabase
    .from('reports')
    .insert({
      image_url: `https://picsum.photos/seed/sim-${Date.now()}/400/300`,
      geom: `SRID=4326;POINT(${lng} ${lat})`,
      gps_accuracy: 12,
      category: pick.id,
      type: pick.type,
      severity,
      ai_description: pick.desc,
      cluster_count: 1,
      priority: severity * 19,
      status: 'open',
    })
    .select('id, category, severity')
    .single();

  if (error) throw error;
  console.log(`[SIM] Inserted ${data.category} (S${data.severity}) -> ${data.id}`);
}

const loopFlagIndex = process.argv.indexOf('--loop');
const nextArg = loopFlagIndex !== -1 ? process.argv[loopFlagIndex + 1] : undefined;
const parsedLoop =
  nextArg && !nextArg.startsWith('-') ? Number(nextArg) : 6;
const loopSeconds =
  loopFlagIndex !== -1
    ? Number.isFinite(parsedLoop) && parsedLoop > 0
      ? parsedLoop
      : 6
    : 0;

if (loopSeconds > 0) {
  console.log(`Simulating one live report every ${loopSeconds}s... (Ctrl+C to stop)`);
  void insertOneReport().catch(console.error);
  setInterval(() => {
    void insertOneReport().catch(console.error);
  }, loopSeconds * 1000);
} else {
  insertOneReport().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
