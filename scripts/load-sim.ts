/**
 * Staging load & behaviour simulator for FreeFlow.
 * Usage (staging project ONLY):
 *   LOAD_USERS=300 LOAD_SECONDS=30 npm run load:sim
 */
import './loadEnv';
import { createClient } from '@supabase/supabase-js';
import { coarse, neighbourKeys } from '../src/core/tiles';
import { DEMO_CENTER } from './seed';

const USER_COUNT = Number(process.env.LOAD_USERS ?? 300);
const DURATION_SEC = Number(process.env.LOAD_SECONDS ?? 30);

async function runLoadSim() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Set STAGING VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local');
  }

  console.log(`Staging Load Sim: ${USER_COUNT} virtual users for ${DURATION_SEC}s`);
  const supabase = createClient(url, key);

  const latencies: number[] = [];
  let writes = 0;
  let realtimeMsgs = 0;
  let errors = 0;

  const sampleTiles = neighbourKeys(DEMO_CENTER.lat, DEMO_CENTER.lng);
  const channel = supabase
    .channel('load-sim-observer')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'reports' },
      (payload) => {
        realtimeMsgs += 1;
        const created = new Date(String(payload.new.created_at ?? '')).getTime();
        if (created > 0) latencies.push(Date.now() - created);
      },
    )
    .subscribe();

  const users = Array.from({ length: USER_COUNT }).map((_, i) => ({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    lat: DEMO_CENTER.lat + (Math.random() - 0.5) * 0.02,
    lng: DEMO_CENTER.lng + (Math.random() - 0.5) * 0.02,
    speedMps: [1.4, 8.3, 16.6][i % 3], // 5, 30, 60 km/h
    tiles: sampleTiles,
  }));

  const startedAt = Date.now();
  while ((Date.now() - startedAt) / 1000 < DURATION_SEC) {
    const batch = users.slice(0, 30);
    await Promise.all(
      batch.map(async (u) => {
        u.lat += (Math.random() - 0.5) * 0.0012;
        u.lng += (Math.random() - 0.5) * 0.0012;
        const { error } = await supabase.rpc('upsert_location', {
          p_user: u.id,
          p_lat: coarse(u.lat),
          p_lng: coarse(u.lng),
          p_heading: Math.random() * 360,
          p_speed: u.speedMps,
        });
        writes += 1;
        if (error) errors += 1;
      }),
    );
    await new Promise((r) => setTimeout(r, 1000));
  }

  await supabase.removeChannel(channel);
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const rps = (writes / DURATION_SEC).toFixed(1);

  console.table({
    virtual_users: USER_COUNT,
    total_writes: writes,
    write_rate_per_sec: rps,
    realtime_msgs: realtimeMsgs,
    latency_p50_ms: p50,
    latency_p95_ms: p95,
    errors,
  });

  if (USER_COUNT > 180) {
    console.warn('Approaching Supabase Free tier 200 concurrent Realtime limit — use Pro + Web Push fanout.');
  }
}

runLoadSim().catch((err) => {
  console.error(err);
  process.exit(1);
});
