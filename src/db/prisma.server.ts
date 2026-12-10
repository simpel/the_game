import { config } from 'dotenv';
config({ path: ['.env.local', '.env'], quiet: true }); // local dev (production sets real environment variables)
// The one Prisma client (server only), over node-postgres. Reused across hot reloads in dev.
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

const g = globalThis as unknown as { prisma?: PrismaClient };

function create(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

export const prisma = (g.prisma ??= create());
