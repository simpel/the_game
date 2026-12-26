// The challenge being played, and any challenge's live board, in the browser. The server pushes the board
// (/api/challenge/<id>, server-sent events); the run being played reports back as it goes.
import { emit, on } from '../core/events';
import { apiUrl } from '../platform/env';
import { roadLength, S } from '../core/state';
import { SIM_VERSION } from '../sim/version';
import { reportRun, type Challenge, type Standing, type Standings } from './challenge';
import { online } from './client';

const BEAT_MS = 20_000;

/** The challenge the run on the map belongs to (null: an ordinary run), and its board as last heard. */
export const live = { challenge: null as Challenge | null, board: null as Standings | null };

/** Can a run start in it now: not over, and this game has its rules. */
export const playable = (c: Challenge): boolean => Date.now() < Date.parse(c.ends) && c.sim === SIM_VERSION;

/** Follows a challenge's board; returns the way to stop. */
export function follow(id: string, heard: (s: Standings) => void): () => void {
  const source = new EventSource(apiUrl(`/api/challenge/${id}`));
  source.onmessage = (e) => {
    try {
      heard(JSON.parse(e.data) as Standings);
    } catch {}
  };
  return () => source.close();
}

// ---- the run being played ----

let stop: (() => void) | null = null;
let sent = '';
/** The run reported on: a new one on the same map starts over. */
let run: object | null = null;

const report = (state: 'playing' | 'over' | 'left', id = live.challenge?.id): void => {
  if (!id || S.devUsed || !online.user) return; // runs with dev cheats are not posted, so not shown either
  void reportRun({ data: { id, road: roadLength(), wave: S.wave, state } }).catch(() => {}); // offline: the next one
};

/** Called with every fresh map (app/game.ts): the challenge it belongs to, if any. */
export function playIn(c: Challenge | null): void {
  const before = live.challenge;
  if (before && before.id !== c?.id) {
    report('left', before.id);
    stop?.();
    stop = null;
    live.board = null;
  }
  live.challenge = c;
  sent = '';
  run = S;
  if (!c) return;
  live.board ??= c.standings;
  stop ??= (() => {
    const unfollow = follow(c.id, (s) => {
      const old = live.board;
      live.board = s;
      overtaken(old, s);
      emit('changed');
    });
    const beat = setInterval(() => S.tick && S.phase === 'play' && report('playing'), BEAT_MS);
    return () => {
      unfollow();
      clearInterval(beat);
    };
  })();
}

/** Everyone else on the board, best first. */
const others = (b: Standings | null): Standing[] => b?.rows.filter((r) => r.id !== online.user?.id) ?? [];

let road = 0;
on('changed', () => {
  if (!live.challenge || run !== S) return;
  const now = roadLength();
  const key = `${now} ${S.wave} ${S.phase}`;
  if (key === sent || (!S.tick && S.phase === 'play')) return;
  if (S.phase === 'play' && sent && now > road) {
    // the road grew: who did that put behind?
    const passed = others(live.board).filter((r) => r.road >= road && r.road < now);
    if (passed.length) emit('banner', `You passed ${passed[0].name}`, place()!.text);
  }
  road = now;
  sent = key;
  report(S.phase === 'over' ? 'over' : 'playing');
});

/** Someone else, playing now, went past this run. */
function overtaken(old: Standings | null, now: Standings): void {
  if (!old || S.phase !== 'play' || !S.tick) return;
  const mine = roadLength();
  const before = new Map(old.rows.map((r) => [r.id, r.road]));
  const by = others(now).find((r) => r.playing && r.road > mine && (before.get(r.id) ?? 0) <= mine && before.has(r.id));
  if (by) emit('banner', `${by.name} passed you`, `their road is ${by.road}`);
}

const nth = (n: number): string => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));

export interface Place {
  rank: number;
  players: number;
  /** "2nd of 8" */
  text: string;
  /** The gap that matters: to the one ahead, or, in front, down to the one behind. "" alone on the board. */
  gap: string;
}

/** Where the run on the map stands: its road now against everyone else's best. */
export function place(): Place | null {
  const b = live.board;
  if (!live.challenge || !b) return null;
  const mine = roadLength();
  const rest = others(b);
  const ahead = rest.filter((r) => r.road > mine);
  const listed = b.rows.some((r) => r.id === online.user?.id);
  const players = Math.max(rest.length + 1, b.players + (listed ? 0 : 1));
  const rank = ahead.length + 1;
  const next = ahead.at(-1);
  const behind = rest[ahead.length];
  return {
    rank, players, text: `${nth(rank)} of ${players}`,
    gap: next ? `${next.road - mine} behind ${next.name}` : behind ? (behind.road === mine ? `level with ${behind.name}` : `${mine - behind.road} ahead of ${behind.name}`) : '',
  };
}

/** The board with this run in it, best first: the player's own row is the run being played, not their best. */
export function boardNow(): Standing[] {
  const me = online.user;
  const mine: Standing = { id: me?.id ?? 'me', name: online.profile?.display_name ?? 'You', road: roadLength(), wave: S.wave, playing: S.phase === 'play', checking: true };
  const rest = others(live.board);
  const at = rest.filter((r) => r.road > mine.road).length;
  return [...rest.slice(0, at), mine, ...rest.slice(at)];
}
