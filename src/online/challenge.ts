// Challenges: a map many players try, each as often as they like until it ends, ranked by their best road. The
// season's map (weekly) is everyone's; a duel is one player's finished run, sent to friends as /c/<id>. The live board is hub.server.ts.
import { createServerFn } from '@tanstack/react-start';
import { currentUser } from '../auth/auth.server';
import { toTune, type Tune } from '../core/tune';
import { prisma } from '../db/prisma.server';
import { seasonEnd } from '../server/tuner';
import { SIM_VERSION } from '../sim/version';
import { report, standings } from './hub.server';
import { seasonMap } from './season';

/** One player on a challenge's board. */
export interface Standing {
  id: string;
  name: string;
  /** Their best road: a finished run's, or the one they are on. */
  road: number;
  wave: number;
  playing: boolean;
  /** Not verified (yet): a run being checked, or still going. */
  checking: boolean;
}
export interface Standings {
  players: number;
  rows: Standing[];
}

export interface Challenge {
  id: string;
  /** 'weekly': the season's map. */
  kind: 'weekly' | 'duel';
  /** The season whose numbers it is played with (the tuning set's id). */
  season: number;
  seed: number;
  tune: Tune;
  /** The rules it is played under: other rules make another game, so it closes when they change. */
  sim: string;
  ends: string;
  /** A duel: who sent it, and the run to beat. */
  by: string | null;
  score: { road: number; wave: number } | null;
  /** The shared picture of that run (/api/share/<id>.png). */
  picture: string | null;
  standings: Standings;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DUEL_MS = 7 * DAY_MS;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32, none that look alike
const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => LETTERS[b % 32]).join('');
// 'daily' maps are from before seasons had their own
const kindOf = (kind: string): Challenge['kind'] => (kind === 'duel' ? 'duel' : 'weekly');
const idOf = (d: unknown): string => String((d as { id?: unknown })?.id ?? '').slice(0, 32);

async function load(id: string): Promise<Challenge | null> {
  const c = await prisma.challenge.findUnique({
    where: { id },
    include: {
      tune: true,
      creator: { select: { displayName: true } },
      // the run it was made from is the first in it
      runs: { where: { verify: { in: ['ok', 'pending'] } }, orderBy: { id: 'asc' }, take: 1, select: { userId: true, road: true, wave: true, share: { select: { id: true } } } },
    },
  });
  const tune = c && toTune({ ...c.tune, coins: Number(c.tune.coins), hp: Number(c.tune.hp), hit: Number(c.tune.hit), guard: Number(c.tune.guard) });
  if (!c || !tune) return null;
  const run = c.kind === 'duel' && c.runs[0]?.userId === c.createdBy ? c.runs[0] : undefined;
  return {
    id: c.id, kind: kindOf(c.kind), season: c.tuneId, seed: c.seed, tune, sim: c.sim, ends: c.endsAt.toISOString(),
    by: c.creator?.displayName ?? null, score: run ? { road: run.road, wave: run.wave } : null, picture: run?.share?.id ?? null,
    standings: await standings(c.id),
  };
}

export const fetchChallenge = createServerFn({ method: 'GET' })
  .validator((d: unknown) => ({ id: idOf(d) }))
  .handler(({ data: { id } }) => load(id));

/**
 * The live season's map, made by the first player to ask for it: one per season and rules version (its id says which),
 * so a release that changes the rules mid-week starts a fresh one. Null when the database can't be reached, or in the
 * moment between a season's end and the next one's start (server/worker.ts).
 */
export const fetchSeason = createServerFn({ method: 'GET' }).handler(async (): Promise<Challenge | null> => {
  try {
    const live = await prisma.tune.findFirst({ where: { retiredAt: null }, select: { id: true, createdAt: true } });
    if (!live) return null;
    const endsAt = seasonEnd(live.createdAt);
    if (endsAt.getTime() <= Date.now()) return null;
    const id = seasonMap(live.id);
    const c = await load(id);
    if (c) return c;
    const seed = 1 + (crypto.getRandomValues(new Uint32Array(1))[0] % 999_999);
    // two first players at once: one row
    await prisma.challenge.createMany({ data: [{ id, kind: 'weekly', seed, tuneId: live.id, sim: SIM_VERSION, endsAt }], skipDuplicates: true });
    return await load(id);
  } catch (e) {
    console.error('[season]', e);
    return null;
  }
});

/**
 * Makes a finished run of the player's into a challenge; a run already in one gives that one. Knowing the run's client
 * id is not enough here: the run must be on their account. Null when it can't be: not posted, refused, or old rules.
 */
export const createDuel = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const id = (d as { client_id?: unknown })?.client_id;
    if (typeof id !== 'string' || !UUID.test(id)) throw new Error('Bad run');
    return { client_id: id };
  })
  .handler(async ({ data: { client_id } }): Promise<{ id: string; kind: Challenge['kind'] } | null> => {
    const user = await currentUser();
    if (!user) return null;
    return prisma.$transaction(async (tx) => {
      // held until the end, so two taps make one challenge
      await tx.$queryRaw`select id from runs where client_id = ${client_id}::uuid for update`;
      const run = await tx.run.findUnique({ where: { clientId: client_id }, include: { challenge: true } });
      if (!run || run.userId !== user.id || !['ok', 'pending'].includes(run.verify)) return null;
      if (run.challenge) return { id: run.challenge.id, kind: kindOf(run.challenge.kind) };
      if (run.seed == null || run.tuneId == null || run.sim !== SIM_VERSION) return null;
      const id = newId();
      await tx.challenge.create({ data: { id, kind: 'duel', seed: run.seed, tuneId: run.tuneId, sim: run.sim, createdBy: user.id, endsAt: new Date(Date.now() + DUEL_MS) } });
      await tx.run.update({ where: { id: run.id }, data: { challengeId: id } });
      return { id, kind: 'duel' as const };
    });
  });

/** Players' names and challenges' ends, so a report needs no database: refreshed every few minutes. */
const names = new Map<string, { name: string; at: number }>();
const ends = new Map<string, number>();
const NAME_MS = 5 * 60_000;

/** The run a player is on, as it goes: sent on every wave and road change, and every 20 s. */
export const reportRun = createServerFn({ method: 'POST' })
  .validator((d: unknown) => {
    const { road, wave, state } = (d ?? {}) as Record<string, unknown>;
    if (!Number.isInteger(road) || !Number.isInteger(wave) || (state !== 'playing' && state !== 'over' && state !== 'left')) throw new Error('Bad report');
    return { id: idOf(d), road: road as number, wave: wave as number, state: state as 'playing' | 'over' | 'left' };
  })
  .handler(async ({ data }) => {
    const user = await currentUser();
    if (!user) return { ok: false };
    if (!ends.has(data.id)) {
      const c = await prisma.challenge.findUnique({ where: { id: data.id }, select: { endsAt: true } });
      if (!c) return { ok: false };
      if (ends.size > 5000) ends.clear();
      ends.set(data.id, c.endsAt.getTime());
    }
    if (ends.get(data.id)! + LATE_MS < Date.now()) return { ok: false };
    let known = names.get(user.id);
    if (!known || Date.now() - known.at > NAME_MS) {
      const p = await prisma.profile.findUnique({ where: { id: user.id }, select: { displayName: true } });
      if (!p) return { ok: false };
      if (names.size > 5000) names.clear();
      names.set(user.id, (known = { name: p.displayName, at: Date.now() }));
    }
    report(data.id, { id: user.id, name: known.name }, data);
    return { ok: true };
  });

/** A run started before the end may finish after it: it still counts this long. */
export const LATE_MS = 2 * 60 * 60 * 1000;
