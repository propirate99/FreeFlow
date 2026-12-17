import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { runSeed } from './seed';

async function resetDemoDatabase(): Promise<void> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error('Missing VITE_SUPABASE_URL/SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  }

  const supabase = createClient(url, serviceRoleKey);

  const { error: repDeleteErr } = await supabase
    .from('reports')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');

  if (repDeleteErr) {
    throw repDeleteErr;
  }

  const { error: shopDeleteErr } = await supabase
    .from('shops')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');

  if (shopDeleteErr) {
    console.warn('Skipped clearing shops table:', shopDeleteErr.message);
  }

  await runSeed();
  console.log('Reset complete: cleared previous demo rows and re-seeded baseline dataset.');
}

resetDemoDatabase().catch((err) => {
  console.error(err);
  process.exit(1);
});
