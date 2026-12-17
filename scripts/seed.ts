import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

export const DEMO_CENTER = {
  lat: 12.9716,
  lng: 77.5946,
};

const CATEGORIES = [
  { id: 'tree', type: 'blockage', dept: 'Parks', desc: 'Fallen branch blocking outer lane.' },
  { id: 'accident', type: 'blockage', dept: 'Traffic Police', desc: 'Two-wheeler & car collision near junction.' },
  { id: 'construction', type: 'blockage', dept: 'Public Works', desc: 'Unmarked excavation trench narrowing roadway.' },
  { id: 'event', type: 'blockage', dept: 'Police', desc: 'Street procession causing temporary bottleneck.' },
  { id: 'drainage', type: 'cleanliness', dept: 'Civic Maintenance', desc: 'Storm drain overflowing across walkway.' },
  { id: 'waste', type: 'cleanliness', dept: 'Sanitation', desc: 'Dumped bulk waste beside bus stop.' },
  { id: 'damage', type: 'blockage', dept: 'Public Works', desc: 'Deep pothole hazard after overnight rain.' },
] as const;

function offsetMeters(lat: number, lng: number, northM: number, eastM: number) {
  const dLat = northM / 111_320;
  const dLng = eastM / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { lat: lat + dLat, lng: lng + dLng };
}

export async function runSeed(): Promise<void> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error('Missing VITE_SUPABASE_URL/SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  }

  const supabase = createClient(url, serviceRoleKey);
  const now = Date.now();

  const reportRows = Array.from({ length: 18 }).map((_, idx) => {
    const cat = CATEGORIES[idx % CATEGORIES.length];
    const severity = ((idx * 2) % 5) + 1;

    // First 3 reports tightly clustered within 40 meters for cluster demo
    const isCluster = idx < 3;
    const northM = isCluster ? (idx - 1) * 14 : (Math.random() - 0.5) * 3200;
    const eastM = isCluster ? (idx - 1) * 12 : (Math.random() - 0.5) * 3200;
    const coords = offsetMeters(DEMO_CENTER.lat, DEMO_CENTER.lng, northM, eastM);

    let status: 'open' | 'assigned' | 'resolved' = 'open';
    if (idx >= 12 && idx < 15) status = 'assigned';
    if (idx >= 15) status = 'resolved';

    const createdMs = now - (idx + 1) * 45 * 60_000;
    const createdAt = new Date(createdMs).toISOString();
    const assignedAt =
      status !== 'open' ? new Date(createdMs + 20 * 60_000).toISOString() : null;
    const resolvedAt =
      status === 'resolved'
        ? new Date(createdMs + (1 + (idx % 5)) * 3_600_000).toISOString()
        : null;

    return {
      image_url: `https://picsum.photos/seed/freeflow-${idx + 1}/400/300`,
      geom: `SRID=4326;POINT(${coords.lng} ${coords.lat})`,
      gps_accuracy: 10 + (idx % 20),
      category: cat.id,
      type: cat.type,
      severity,
      ai_description: cat.desc,
      cluster_count: isCluster ? 3 : 1,
      priority: severity * 18 + (isCluster ? 12 : 4),
      department: status === 'open' ? null : cat.dept,
      status,
      created_at: createdAt,
      assigned_at: assignedAt,
      resolved_at: resolvedAt,
    };
  });

  const { error: repErr } = await supabase.from('reports').insert(reportRows);
  if (repErr) throw repErr;

  const shopOffsets = [
    { name: 'Third Wave Coffee', offer: '15% off iced brew during detour', code: 'FLOW15', n: 320, e: 210 },
    { name: 'GreenLeaf Pharmacy', offer: 'Free water bottle for responders', code: 'CAREFREE', n: -410, e: 290 },
    { name: 'Corner Fresh Mart', offer: '₹50 off quick pickup order', code: 'DETOUR50', n: 180, e: -340 },
  ];

  const shopRows = shopOffsets.map((shop) => {
    const pos = offsetMeters(DEMO_CENTER.lat, DEMO_CENTER.lng, shop.n, shop.e);
    return {
      name: shop.name,
      offer: shop.offer,
      offer_title: shop.offer,
      promo_code: shop.code,
      geom: `SRID=4326;POINT(${pos.lng} ${pos.lat})`,
    };
  });

  const { error: shopErr } = await supabase.from('shops').insert(shopRows);
  if (shopErr) {
    console.warn('Skipped shops seed (run 003_shops.sql + 009_shops_promo.sql first):', shopErr.message);
  }

  console.log(`Seeded ${reportRows.length} reports and ${shopRows.length} shops.`);
}

const isDirectRun = process.argv[1]?.endsWith('seed.ts');
if (isDirectRun) {
  runSeed().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
