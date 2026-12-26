// The live side of a challenge: who is playing it right now and how far they are, pushed to everyone watching.
// Kept in this process (there is one web server); the finished runs come from the database. What a player reports
// mid-run is their own word: it only moves the live board, and the verifier decides what stays on it.
import { START_ROAD } from '../config/balance';
import { prisma } from '../db/prisma.server';
import type { Standing, Standings } from './challenge';

/** Rows sent at most: a board longer than this is cut at the bottom. */
const MAX_ROWS = 200;
/** A player not heard from for this long has left (they report every 20 s). */
const GONE_MS = 90_000;
/** While someone watches, the database is asked this often (the verifier's verdicts land there). */
const POLL_MS = 10_000;
/** Changes are gathered this long, then sent as one update. */
const GATHER_MS = 400;
const MAX_WATCHERS = 2000;

interface Live {
  name: string;
  road: number;
  wave: number;
  playing: boolean;
  at: number;
}
interface Channel {
  watchers: Set<(s: Standings) => void>;
  live: Map<string, Live>;
  done: { rows: Standing[]; players: number } | null;
  sending: ReturnType<typeof setTimeout> | null;
  poll: ReturnType<typeof setInterval> | null;
}

const g = globalThis as unknown as { roadHub?: Map<string, Channel> }; // one across hot reloads in dev
const channels = (g.roadHub ??= new Map());

function channel(id: string): Channel {
  let c = channels.get(id);
  if (!c) channels.set(id, (c = { watchers: new Set(), live: new Map(), done: null, sending: null, poll: null }));
  return c;
}

/** Each player's best finished run in the challenge: verified, or still being checked. */
async function finished(id: string): Promise<{ rows: Standing[]; players: number }> {
  const rows = await prisma.$queryRaw<{ id: string; name: string; road: number; wave: number; verify: string; players: bigint }[]>`
    select b.user_id id, p.display_name name, b.road, b.wave, b.verify, count(*) over () players
    from (select distinct on (user_id) user_id, road, wave, verify, created_at from runs
          where challenge_id = ${id} and user_id is not null and verify in ('ok', 'pending')
          order by user_id, road desc, verify) b
    join profiles p on p.id = b.user_id
    order by b.road desc, b.created_at limit ${MAX_ROWS}`;
  return {
    players: Number(rows[0]?.players ?? 0),
    rows: rows.map((r) => ({ id: r.id, name: r.name, road: r.road, wave: r.wave, playing: false, checking: r.verify !== 'ok' })),
  };
}

/** The board now: everyone at their best, or at the run they are on if that is already further. */
function merge(c: Channel): Standings {
  const now = Date.now();
  const rows = new Map(c.done!.rows.map((r) => [r.id, { ...r }]));
  let players = c.done!.players;
  for (const [id, l] of c.live) {
    if (now - l.at > GONE_MS) {
      c.live.delete(id);
      continue;
    }
    const best = rows.get(id);
    if (!best) players++;
    if (!best || l.road > best.road) rows.set(id, { id, name: l.name, road: l.road, wave: l.wave, playing: l.playing, checking: true });
    else best.playing = l.playing;
  }
  return { players, rows: [...rows.values()].sort((a, b) => b.road - a.road).slice(0, MAX_ROWS) };
}

export async function standings(id: string): Promise<Standings> {
  const c = channels.get(id);
  const done = await finished(id);
  if (!c) return done;
  c.done = done;
  return merge(c);
}

/** Sends the board to everyone watching, once, a moment from now; `fresh` reads the finished runs again first. */
function push(id: string, fresh = false): void {
  const c = channels.get(id);
  if (!c) return;
  if (fresh) c.done = null;
  if (c.sending || !c.watchers.size) return;
  c.sending = setTimeout(async () => {
    c.sending = null;
    try {
      const done = c.done ?? (await finished(id));
      c.done = done;
      const s = merge(c);
      for (const send of c.watchers) send(s);
    } catch (e) {
      console.error('[challenge] standings:', e);
    }
  }, GATHER_MS);
}

/** Watches a challenge's board; returns the way to stop, or null when it is full. */
export function watch(id: string, send: (s: Standings) => void): (() => void) | null {
  const c = channel(id);
  if (c.watchers.size >= MAX_WATCHERS) return null;
  c.watchers.add(send);
  c.poll ??= setInterval(() => push(id, true), POLL_MS);
  push(id, true);
  return () => {
    c.watchers.delete(send);
    if (c.watchers.size) return;
    if (c.poll) clearInterval(c.poll);
    c.poll = null;
    if (!c.live.size) channels.delete(id);
  };
}

/** The longest road any play could have by this wave (sim/progression.ts `roadGain`): reports past it are cut to it. */
function longest(wave: number): number {
  let road = START_ROAD;
  for (let tier = 0; tier < wave; tier++) road += 3 + Math.min(5, Math.floor(tier / 2));
  return road;
}

/** A player's run as it stands; `state` 'left' takes it off the board. */
export function report(id: string, user: { id: string; name: string }, run: { road: number; wave: number; state: 'playing' | 'over' | 'left' }): void {
  const c = channel(id);
  if (run.state === 'left') c.live.delete(user.id);
  else {
    const wave = Math.min(1000, Math.max(0, run.wave));
    c.live.set(user.id, { name: user.name, wave, road: Math.min(longest(wave), Math.max(0, run.road)), playing: run.state === 'playing', at: Date.now() });
  }
  if (!c.watchers.size && !c.live.size) channels.delete(id);
  else push(id);
}

/** A finished run was posted: it takes over from what its player reported. */
export function posted(id: string, userId: string): void {
  channels.get(id)?.live.delete(userId);
  push(id, true);
}

/** Players' names, so a report needs no database: refreshed every few minutes (challenge.ts). */
export const names = new Map<string, { name: string; at: number }>();

/** An account is gone, or its name was reset: off the live boards now (still playing, they are back at their next report). */
export function forgetPlayer(userId: string): void {
  names.delete(userId);
  for (const [id, c] of channels) {
    c.live.delete(userId);
    push(id, true);
  }
}

/** Forgets players long gone in challenges nobody watches. */
setInterval(() => {
  const now = Date.now();
  for (const [id, c] of channels) {
    for (const [u, l] of c.live) if (now - l.at > GONE_MS) c.live.delete(u);
    if (!c.watchers.size && !c.live.size) channels.delete(id);
  }
}, 5 * 60_000).unref();
