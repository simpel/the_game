import { currentUser } from '../auth/auth.server';
import { prisma } from '../db/prisma.server';

/** Throws unless the request comes from a dev (profile role 'dev'). */
export async function requireDev(): Promise<void> {
  const user = await currentUser();
  const p = user && (await prisma.profile.findUnique({ where: { id: user.id }, select: { role: true } }));
  if (p?.role !== 'dev') throw new Error('Not allowed');
}
