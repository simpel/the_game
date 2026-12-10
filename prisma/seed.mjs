// Loads prisma/seed.sql into the local database (`prisma db seed`, run by `pnpm db:start` and `pnpm db:reset`).
import { readFileSync } from 'node:fs';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: ['.env.local', '.env'], quiet: true });
if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? '')) throw new Error('seed: DATABASE_URL is not a local database');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(readFileSync(new URL('./seed.sql', import.meta.url), 'utf8'));
await client.end();
console.log('seeded: 24 players, 6 tuning sets, verified runs');
