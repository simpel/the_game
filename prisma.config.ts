// Prisma: the schema, its migrations (plain SQL, applied by `prisma migrate deploy` in CI and at container start),
// and the seed for the local database.
import { config } from 'dotenv';
config({ path: ['.env.local', '.env'], quiet: true });
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.mjs',
  },
  datasource: {
    // unset while building images (`prisma generate` doesn't connect); set wherever migrations run
    url: process.env.DATABASE_URL ?? 'postgresql://unset',
  },
});
