// Better Auth (server only): every player has an account, a guest one made silently on the device's first visit
// (anonymous plugin), so guests have a name and a place on the board too. Signing in (by email, link or code, or with
// Apple or Google, which join the account with the same email) only adds playing on several devices: it folds the guest into that account (`mergeGuest`). Sessions in cookies, stored
// in Postgres via Prisma.
// The routes live at /api/auth/* (routes/api/auth/$.ts); the game's own server functions read the session with
// `currentUser()`.
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { anonymous, bearer, emailOTP, magicLink } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { prisma } from '../db/prisma.server';
import { APP_ORIGINS } from '../platform/origins';
import { starterName } from '../online/names.server';
import type { SessionUser } from '../online/session';
import { sendSignInEmail } from './email.server';
import { socialProviders } from './socialProviders.server';

const TEN_MINUTES = 600;

/**
 * Sign-in emails being put together: `requestSignIn` asks Better Auth for a link and a code, collects both here
 * (the plugins hand them over synchronously, inside the call), then sends one email. A request that reaches the
 * plugins any other way (straight to /api/auth) gets its own email.
 */
export const collecting = new Map<string, { url?: string; otp?: string }>();

function deliver(email: string, part: { url?: string; otp?: string }): void {
  const bag = collecting.get(email.toLowerCase());
  if (bag) Object.assign(bag, part);
  else void sendSignInEmail(email, part); // not awaited: the reply shouldn't reveal how long sending took
}

/**
 * A guest signed in by email: what it played joins that account before Better Auth deletes the guest (which would
 * take its runs with it). Runs move over (the database raises the account's best road from the verified ones);
 * an account with no runs of its own yet takes the guest's name, and the tutorial counts as seen if either saw it.
 */
async function mergeGuest(guestId: string, userId: string): Promise<void> {
  if (guestId === userId) return;
  await prisma.$transaction(async (tx) => {
    const [guest, own] = await Promise.all([
      tx.profile.findUnique({ where: { id: guestId } }),
      tx.run.count({ where: { userId } }),
    ]);
    await tx.device.updateMany({ where: { userId: guestId }, data: { userId } });
    await tx.nameReport.updateMany({ where: { profileId: guestId }, data: { profileId: userId } });
    await tx.run.updateMany({ where: { userId: guestId }, data: { userId } });
    await tx.challenge.updateMany({ where: { createdBy: guestId }, data: { createdBy: userId } });
    if (!guest) return;
    const account = await tx.profile.findUnique({ where: { id: userId } });
    await tx.profile.update({
      where: { id: userId },
      data: {
        ...(own === 0 ? { displayName: guest.displayName } : {}),
        ...(!account?.onboardedAt && guest.onboardedAt ? { onboardedAt: guest.onboardedAt } : {}),
      },
    });
  });
}

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  // stay signed in: a year, renewed daily while you play; the cookie cache spares the database on most requests
  session: { expiresIn: 60 * 60 * 24 * 365, updateAge: 60 * 60 * 24, cookieCache: { enabled: true, maxAge: 5 * 60 } },
  socialProviders,
  account: { updateAccountOnSignIn: false },
  databaseHooks: {
    // who someone is to Apple or Google is kept, their tokens aren't, but for the one that ends Apple's side when the
    // account is deleted (deleteAccount.server.ts)
    account: { create: { before: async (a) => ({ data: { ...a, accessToken: null, refreshToken: a.providerId === 'apple' ? a.refreshToken : null, idToken: null } }) } },
    user: {
      create: {
        // every account gets a profile: the name on the board, best road 0
        after: async (user) => {
          await prisma.profile.upsert({ where: { id: user.id }, create: { id: user.id, displayName: starterName() }, update: {} });
        },
      },
    },
  },
  trustedOrigins: [...APP_ORIGINS, 'https://appleid.apple.com'], // Apple posts its answer from there
  plugins: [
    bearer({ requireSignature: true }), // the iOS and Android apps: a token instead of the cookie (platform/token.ts)
    // a guest: no email of their own (Better Auth fills in a placeholder), a profile like everyone's
    anonymous({ onLinkAccount: ({ anonymousUser, newUser }) => mergeGuest(anonymousUser.user.id, newUser.user.id) }),
    magicLink({ expiresIn: TEN_MINUTES, sendMagicLink: async ({ email, url }) => deliver(email, { url }) }),
    emailOTP({ otpLength: 6, expiresIn: TEN_MINUTES, sendVerificationOTP: async ({ email, otp }) => deliver(email, { otp }) }),
    tanstackStartCookies(), // last: forwards Better Auth's cookies to TanStack Start's response
  ],
});

/** How recent a sign-in still counts as new, for the visitor statistics. */
const JUST_NOW = 10 * 60_000;

/** The player for this request (verified from the session cookie), guest or signed in by email, or null. */
export async function currentUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  if (!session) return null;
  const guest = !!session.user.isAnonymous;
  const at = new Date(session.session.createdAt).getTime();
  // a first sign-in makes the account and its session in one request; a later one (the link, after the code) doesn't
  const created = at - new Date(session.user.createdAt).getTime() < 2000;
  const signIn = !guest && Date.now() - at < JUST_NOW ? { at, created } : null;
  return { id: session.user.id, email: guest ? null : session.user.email, guest, signIn };
}
