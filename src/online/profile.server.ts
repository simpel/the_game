// A player's profile as the client sees it (server only).
import { prisma } from '../db/prisma.server';
import type { Profile } from './session';

export async function profileOf(id: string): Promise<Profile | null> {
  const p = await prisma.profile.findUnique({ where: { id }, select: { displayName: true, bestRoad: true, role: true, onboardedAt: true } });
  return p && { display_name: p.displayName, best_road: p.bestRoad, role: p.role, onboarded: !!p.onboardedAt };
}
