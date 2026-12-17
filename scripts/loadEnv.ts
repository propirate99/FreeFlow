import dotenv from 'dotenv';

for (const envFile of ['.env.seed', '.env.local', '.env']) {
  dotenv.config({ path: envFile });
}
