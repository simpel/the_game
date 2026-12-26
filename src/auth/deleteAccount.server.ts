// Deleting an account (server only): the user row takes the sessions, sign-ins, profile, runs and shared pictures
// with it. Challenges they sent stay for the friends playing them, without a name.
import { prisma } from '../db/prisma.server';
import { forgetPlayer } from '../online/hub.server';
import { revokeApple } from './socialProviders.server';

export async function deleteAccount(id: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id }, select: { email: true, accounts: { where: { providerId: 'apple' }, select: { refreshToken: true } } } });
  if (!user) return;
  await prisma.$transaction([
    prisma.verification.deleteMany({ where: { OR: [{ identifier: { endsWith: `-otp-${user.email}` } }, { value: { contains: JSON.stringify(user.email) } }] } }),
    prisma.user.delete({ where: { id } }),
  ]);
  forgetPlayer(id);
  // Apple asks that its side of the sign-in ends too; if it can't be reached, the player can end it in their settings
  for (const a of user.accounts) if (a.refreshToken) await revokeApple(a.refreshToken);
}
