// Better Auth (server only): email sign-in by link or code, sessions in cookies, stored in Postgres via Prisma.
// The routes live at /api/auth/* (routes/api/auth/$.ts); the game's own server functions read the session with
// `currentUser()`.
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { emailOTP, magicLink } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { prisma } from '../db/prisma.server';
import { sendSignInEmail } from './email.server';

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

/** A name to start with, until the player picks one: "Driver 3f2a". */
const starterName = (): string => `Driver ${Math.random().toString(16).slice(2, 6)}`;

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  // stay signed in: a year, renewed daily while you play; the cookie cache spares the database on most requests
  session: { expiresIn: 60 * 60 * 24 * 365, updateAge: 60 * 60 * 24, cookieCache: { enabled: true, maxAge: 5 * 60 } },
  databaseHooks: {
    user: {
      create: {
        // every account gets a profile: the name on the board, best road 0
        after: async (user) => {
          await prisma.profile.upsert({ where: { id: user.id }, create: { id: user.id, displayName: starterName() }, update: {} });
        },
      },
    },
  },
  plugins: [
    magicLink({ expiresIn: TEN_MINUTES, sendMagicLink: async ({ email, url }) => deliver(email, { url }) }),
    emailOTP({ otpLength: 6, expiresIn: TEN_MINUTES, sendVerificationOTP: async ({ email, otp }) => deliver(email, { otp }) }),
    tanstackStartCookies(), // last: forwards Better Auth's cookies to TanStack Start's response
  ],
});

/** The signed-in user for this request (verified from the session cookie), or null. */
export async function currentUser(): Promise<{ id: string; email: string } | null> {
  const session = await auth.api.getSession({ headers: getRequestHeaders() });
  return session ? { id: session.user.id, email: session.user.email } : null;
}
