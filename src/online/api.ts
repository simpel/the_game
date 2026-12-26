// The game's server functions: everything the browser reads from or writes to the database goes through here,
// checked against the signed-in session (the browser never talks to the database itself).
import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { auth, collecting, currentUser } from '../auth/auth.server';
import { deleteAccount } from '../auth/deleteAccount.server';
import { sendSignInEmail } from '../auth/email.server';
import type { Provider } from '../auth/signInIds';
import { appleToken, signInWith } from '../auth/socialProviders.server';
import type { RunStats } from '../core/state';
import { prisma } from '../db/prisma.server';
import type { Prisma } from '../generated/prisma/client';
import { LATE_MS } from './challenge';
import { names, posted as postedRun } from './hub.server';
import { cleanName, nameAllowed } from './names.server';

const EMAIL = /^\S+@\S+\.\S+$/;

// ---- sign-in ----

/** Last sign-in email per address: one a minute, so the form can't be used to flood an inbox. */
const lastSent = new Map<string, number>();

/** The ways to sign in besides email that this server is set up for. */
export const signInWays = createServerFn({ method: 'GET' }).handler(async (): Promise<Provider[]> => signInWith);

/** Asks Better Auth for a sign-in link and a code, and sends both in one email. */
export const requestSignIn = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const email = String((d as { email?: unknown })?.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email) || email.length > 254) throw new Error('Enter a valid email');
    return { email };
  })
  .handler(async ({ data: { email } }): Promise<{ ok: true } | { error: string }> => {
    const now = Date.now();
    if (now - (lastSent.get(email) ?? 0) < 60_000) return { error: 'An email is on its way: check your inbox (and spam) first' };
    lastSent.set(email, now);
    const bag: { url?: string; otp?: string } = {};
    collecting.set(email, bag);
    try {
      const headers = getRequestHeaders();
      // the link lands on the profile, signed in; a used or expired one back on the sign-in sheet
      await auth.api.signInMagicLink({ body: { email, callbackURL: '/profile', errorCallbackURL: '/sign-in?expired=1' }, headers });
      await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' }, headers });
    } finally {
      collecting.delete(email);
    }
    await sendSignInEmail(email, bag);
    return { ok: true };
  });

// ---- profile ----

export const saveName = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const name = cleanName((d as { name?: unknown })?.name);
    if (!name) throw new Error('Pick a name');
    return { name };
  })
  .handler(async ({ data: { name } }): Promise<{ name: string } | { error: string }> => {
    const user = await currentUser();
    if (!user) throw new Error('Not signed in');
    if (!(await nameAllowed(name))) return { error: 'That name can’t be used. Pick another.' };
    await prisma.profile.update({ where: { id: user.id }, data: { displayName: name } });
    names.delete(user.id);
    return { name };
  });

/** Deletes the player's account and everything on it, and ends this session. */
export const deleteMyAccount = createServerFn({ method: 'POST' }).handler(async () => {
  const user = await currentUser();
  if (!user) throw new Error('Not signed in');
  await deleteAccount(user.id);
  await auth.api.signOut({ headers: getRequestHeaders() }).catch(() => {}); // the cookies; the session is gone already
  return { ok: true };
});

/** After signing in with Apple on an iPhone: keeps what ends that sign-in when the account is deleted. */
export const keepAppleCode = createServerFn({ method: 'POST' })
  .validator((d: unknown) => ({ code: String((d as { code?: unknown })?.code ?? '').slice(0, 2000) }))
  .handler(async ({ data: { code } }) => {
    const user = await currentUser();
    const got = user && code ? await appleToken(code) : null;
    if (user && got) await prisma.account.updateMany({ where: { userId: user.id, providerId: 'apple', accountId: got.sub }, data: { refreshToken: got.token } });
    return { ok: !!got };
  });

/** The player has finished or skipped the tutorial: not again, on any device. */
export const markOnboarded = createServerFn({ method: 'POST' }).handler(async () => {
  const user = await currentUser();
  if (!user) return { ok: false };
  await prisma.profile.updateMany({ where: { id: user.id, onboardedAt: null }, data: { onboardedAt: new Date() } });
  return { ok: true };
});

// ---- runs ----

/** A run as the device posts it (core/history.ts), with its replay for the verifier. */
export interface PostedRun {
  client_id: string;
  road: number;
  wave: number;
  created_at: string;
  stats: RunStats | null;
  seed: number | null;
  sim: string | null;
  ticks: number | null;
  log: unknown[] | null;
  tune_id: number | null;
  /** The challenge it was played in. */
  challenge_id: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const int = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);

/** Runs posted without an account, per address over the last ten minutes: enough for real play, not for a flood. */
const guestPosts = new Map<string, { at: number; n: number }>();
const GUEST_RUNS = 60;
function guestAllowed(n: number): boolean {
  const ip = (getRequestHeaders().get('x-forwarded-for') ?? '').split(',')[0].trim() || 'local';
  const now = Date.now();
  const seen = guestPosts.get(ip);
  const cur = seen && now - seen.at < 10 * 60_000 ? seen : { at: now, n: 0 };
  if (cur.n + n > GUEST_RUNS) return false;
  cur.n += n;
  guestPosts.set(ip, cur);
  if (guestPosts.size > 10_000) guestPosts.clear();
  return true;
}

/**
 * Posts runs played on this device, on the player's account (a guest account counts: its runs reach the board).
 * Runs posted with no account at all (before guest accounts, or when making one failed) are stored without one
 * and the next account claims them by their client ids (`claim`). A run already posted (same client id) is skipped, so a retry after a lost reply is
 * harmless. The verdict is never taken from the client: every run starts 'pending'.
 */
export const postRuns = createServerFn({ method: 'POST' })
  .validator((d: unknown): { runs: PostedRun[]; claim: string[] } => {
    const list = (d as { runs?: unknown })?.runs;
    const claim = (d as { claim?: unknown })?.claim ?? [];
    if (!Array.isArray(list) || list.length > 500 || !Array.isArray(claim) || claim.length > 500) throw new Error('Bad runs');
    return {
      runs: list.filter((r) => r && UUID.test(r.client_id) && int(r.road) != null && int(r.wave) != null) as PostedRun[],
      claim: claim.filter((id): id is string => typeof id === 'string' && UUID.test(id)),
    };
  })
  .handler(async ({ data: { runs, claim } }) => {
    const user = await currentUser();
    if (!user && runs.length && !guestAllowed(runs.length)) throw new Error('Too many runs');
    let posted = 0;
    if (runs.length) {
      // a set the database doesn't know (another backend's cache, say) replays with the first set
      const tunes = new Set((await prisma.tune.findMany({ select: { id: true } })).map((t) => t.id));
      // a run counts in a challenge only on its map, numbers and rules, and before it is over
      const asked = [...new Set(runs.map((r) => r.challenge_id).filter((id): id is string => typeof id === 'string'))];
      const open = new Map((asked.length ? await prisma.challenge.findMany({ where: { id: { in: asked }, endsAt: { gt: new Date(Date.now() - LATE_MS) } } }) : []).map((c) => [c.id, c]));
      const challengeOf = (r: PostedRun): string | null => {
        const c = r.challenge_id ? open.get(r.challenge_id) : undefined;
        return c && c.seed === r.seed && c.tuneId === r.tune_id && c.sim === r.sim ? c.id : null;
      };
      ({ count: posted } = await prisma.run.createMany({
        skipDuplicates: true,
        data: runs.map((r) => ({
          userId: user?.id ?? null,
          clientId: r.client_id,
          road: r.road,
          wave: r.wave,
          createdAt: new Date(Date.parse(r.created_at) || Date.now()),
          stats: (r.stats ?? undefined) as Prisma.InputJsonValue | undefined,
          seed: int(r.seed),
          sim: typeof r.sim === 'string' ? r.sim.slice(0, 32) : null,
          ticks: int(r.ticks),
          log: Array.isArray(r.log) ? (r.log as Prisma.InputJsonValue) : undefined,
          verify: Array.isArray(r.log) ? 'pending' : 'nolog',
          tuneId: r.tune_id != null && tunes.has(r.tune_id) ? r.tune_id : null,
          challengeId: challengeOf(r),
        })),
      }));
      if (user) for (const id of new Set(runs.map(challengeOf))) if (id) postedRun(id, user.id);
    }
    // this device's runs still without an account join it
    if (user) {
      const ids = [...claim, ...runs.map((r) => r.client_id)];
      if (ids.length) await prisma.run.updateMany({ where: { clientId: { in: ids }, userId: null }, data: { userId: user.id } });
    }
    return { posted };
  });

/** One of the signed-in player's runs, as the Stats view shows it. */
export interface ServerRun {
  road: number;
  wave: number;
  at: string;
  stats: RunStats | null;
  client_id: string | null;
  verify: string;
}

/** The account's latest runs (newest first), its run count and its place on the board (0 if not on it). */
export const myRuns = createServerFn({ method: 'GET' }).handler(async (): Promise<{ runs: ServerRun[]; total: number; rank: number } | null> => {
  const user = await currentUser();
  if (!user) return null;
  const [rows, total, profile] = await Promise.all([
    prisma.run.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 200, select: { road: true, wave: true, createdAt: true, stats: true, clientId: true, verify: true } }),
    prisma.run.count({ where: { userId: user.id } }),
    prisma.profile.findUnique({ where: { id: user.id }, select: { bestRoad: true } }),
  ]);
  const rank = profile && profile.bestRoad > 0 ? (await prisma.profile.count({ where: { bestRoad: { gt: profile.bestRoad } } })) + 1 : 0;
  return {
    runs: rows.map((r) => ({ road: r.road, wave: r.wave, at: r.createdAt.toISOString(), stats: r.stats as RunStats | null, client_id: r.clientId, verify: r.verify })),
    total,
    rank,
  };
});

/** Where the player stands among all players, per stat (verified runs); null with no account. */
export interface Ranks {
  players: number;
  /** Place by the average of every stat's place. */
  overall: number;
  runs: number;
  avg_road: number;
  best_wave: number;
  kills: number;
  clean: number;
  longest: number;
}

export const myRanks = createServerFn({ method: 'GET' }).handler(async (): Promise<Ranks | null> => {
  const user = await currentUser();
  if (!user) return null;
  const rows = await prisma.$queryRaw<Record<string, bigint>[]>`select * from player_ranks(${user.id})`;
  return rows[0] ? (Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k, Number(v)])) as unknown as Ranks) : null;
});

/** The profile's best road (written by the database once runs are verified). */
export const myBest = createServerFn({ method: 'GET' }).handler(async (): Promise<number | null> => {
  const user = await currentUser();
  if (!user) return null;
  return (await prisma.profile.findUnique({ where: { id: user.id }, select: { bestRoad: true } }))?.bestRoad ?? null;
});

// ---- live tuning ----

/** The live tuning set. */
export const liveTune = createServerFn({ method: 'GET' }).handler(async () => {
  const t = await prisma.tune.findFirst({ where: { retiredAt: null }, orderBy: { id: 'desc' }, select: { id: true, coins: true, hp: true, hit: true, guard: true } });
  return t && { id: t.id, coins: Number(t.coins), hp: Number(t.hp), hit: Number(t.hit), guard: Number(t.guard) };
});

// ---- dev (local database only) ----

const SEEDED = '00000000-0000-4000-8000-0000000000'; // + two digits: player 1..24 (prisma/seed.sql)

/** The seeded players, best first: the dev floater's account list. Empty outside dev. */
export const devPlayers = createServerFn({ method: 'GET' }).handler(async () => {
  if (!import.meta.env.DEV) return [];
  const rows = await prisma.profile.findMany({ where: { id: { startsWith: SEEDED } }, orderBy: { bestRoad: 'desc' }, select: { id: true, displayName: true, bestRoad: true, role: true } });
  return rows.map((p) => ({ id: p.id, display_name: p.displayName, best_road: p.bestRoad, role: p.role }));
});

/** Dev only: signs in as a seeded player without an email (a code made and used on the spot). */
export const devSignIn = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const id = String((d as { id?: unknown })?.id ?? '');
    if (!id.startsWith(SEEDED)) throw new Error('Not a seeded player');
    return { id };
  })
  .handler(async ({ data: { id } }) => {
    if (!import.meta.env.DEV) throw new Error('Dev only');
    const email = `player${Number(id.slice(-2))}@example.test`;
    const bag: { otp?: string } = {};
    collecting.set(email, bag);
    try {
      await auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' } });
    } finally {
      collecting.delete(email);
    }
    if (!bag.otp) throw new Error('No code');
    await auth.api.signInEmailOTP({ body: { email, otp: bag.otp }, headers: getRequestHeaders() });
    return { ok: true };
  });
