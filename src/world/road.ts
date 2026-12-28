// The road: a self-avoiding walk from the depot (index 0) out to the enemy entry (last index).
// Every turn is cut at 45° (midpoint of the way in → midpoint of the way out), so staircases read as
// diagonals. Enemy positions (roadPos) and the drawn outline (roadOutline) share that geometry.
import { S } from "../core/state";
import type { Point } from "../core/types";
import { clamp, key, midpoint, NEIGHBOURS_4 } from "../core/util";
import type { PathPos } from "../geometry/polyline";
import { ROAD_KEEP, ROAD_MIN_RUN, ROAD_STRAIGHT } from "../config/balance";
import { terrainAt } from "./terrain";
import { atan2, hypot } from "../core/dmath";

function isTurn(i: number): boolean {
  const r = S.road;
  if (i <= 0 || i >= r.length - 1) return false;
  const a = r[i - 1];
  const b = r[i];
  const c = r[i + 1];
  return b.x - a.x !== c.x - b.x || b.y - a.y !== c.y - b.y;
}

/**
 * Where `d` cells along the road (from the depot) is. Heading points towards the depot.
 * Up to one cell past the end continues straight on: enemies start there, hidden under the road's end.
 */
export function roadPos(d: number): PathPos {
  const r = S.road;
  const n = r.length - 1;
  d = clamp(d, 0, n + 1);
  const c = Math.round(d);
  let a: Point;
  let b: Point;
  let f: number;
  if (isTurn(c) && Math.abs(d - c) <= 0.5) {
    // on the cut corner
    a = midpoint(r[c - 1], r[c]);
    b = midpoint(r[c], r[c + 1]);
    f = d - (c - 0.5);
  } else {
    const i = Math.min(n - 1, Math.floor(d));
    a = r[i];
    b = r[i + 1];
    f = d - i;
  }
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    angle: atan2(a.y - b.y, a.x - b.x),
  };
}

/**
 * World length of one unit of `d` at `d`. A cut corner is a diagonal of 1/√2 cells but takes one unit of `d`,
 * so movement has to divide its step by this or enemies would crawl through turns.
 */
export function pathScale(d: number): number {
  const c = Math.round(d);
  return isTurn(c) && Math.abs(d - c) <= 0.5 ? Math.SQRT1_2 : 1;
}

/** The road's centre line from the depot up to `D` cells out. */
export function roadOutline(D: number): Point[] {
  const r = S.road;
  const out: Point[] = [r[0]];
  for (let i = 1; i < r.length - 1 && i - 0.5 < D; i++) {
    if (!isTurn(i)) continue;
    out.push(midpoint(r[i - 1], r[i]));
    if (i + 0.5 <= D) out.push(midpoint(r[i], r[i + 1]));
  }
  const end = roadPos(D);
  out.push({ x: end.x, y: end.y });
  return out;
}

const nearHouse = (x: number, y: number): boolean =>
  Math.abs(x) <= ROAD_KEEP && Math.abs(y) <= ROAD_KEEP;

/**
 * Is the step from `tip` onto (x, y) shut by the house's own ground (its wall and yard)? The road only crosses it
 * straight out from the door; coming back in, it would run through the wall and under the house.
 */
function houseShuts(x: number, y: number, tip: Point): boolean {
  if (!nearHouse(x, y)) return false;
  const straightOut =
    nearHouse(tip.x, tip.y) &&
    ((x === 0 && tip.x === 0) || (y === 0 && tip.y === 0)) &&
    Math.abs(x) + Math.abs(y) > Math.abs(tip.x) + Math.abs(tip.y);
  return !straightOut;
}

/** Can the road step onto (x, y)? `strict` also keeps it from running alongside itself. */
function canStep(
  x: number,
  y: number,
  tip: Point,
  planned: Set<string>,
  strict: boolean,
): boolean {
  const k = key(x, y);
  if (terrainAt(x, y) || houseShuts(x, y, tip)) return false;
  if (
    planned.has(k) ||
    S.roadSet.has(k) ||
    S.towerAt.has(k) ||
    S.tunnelCells.has(k)
  )
    return false; // never crosses itself
  if (strict)
    for (const [dx, dy] of NEIGHBOURS_4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx === tip.x && ny === tip.y) continue;
      const nk = key(nx, ny);
      if (S.roadSet.has(nk) || planned.has(nk)) return false;
    }
  return true;
}

/** A pocket this big counts as open ground: the room check stops looking there. */
const ROOM_ENOUGH = 1200;

/**
 * A way out from the road's end at `tip` to open ground, past everything built or dug (with a margin), as the
 * cells from the tip's first step to the way out; null if the end is shut in. `blocked` adds cells taken on
 * top of road, towers, tunnels and terrain. Breadth-first in a fixed order, so it is deterministic.
 */
function wayOut(tip: Point, blocked: Set<string>): Point[] | null {
  let x0 = tip.x, x1 = tip.x, y0 = tip.y, y1 = tip.y;
  const grow = (x: number, y: number) => {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  };
  for (const c of S.road) grow(c.x, c.y);
  for (const t of S.towers) grow(t.x, t.y);
  for (const k of [...S.tunnelCells, ...blocked]) {
    const i = k.indexOf(",");
    grow(+k.slice(0, i), +k.slice(i + 1));
  }
  const M = 2; // margin: past this, terrain alone (separate convex objects) can't close a pocket
  const free = (x: number, y: number, k: string) =>
    !terrainAt(x, y) && !S.roadSet.has(k) && !blocked.has(k) && !S.towerAt.has(k) && !S.tunnelCells.has(k);
  const from = new Map<string, Point | null>([[key(tip.x, tip.y), null]]);
  const back = (p: Point): Point[] => {
    const path: Point[] = [];
    for (let c: Point | null = p; c && (c.x !== tip.x || c.y !== tip.y); c = from.get(key(c.x, c.y)) ?? null)
      path.unshift(c);
    return path;
  };
  const queue: Point[] = [tip];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    for (const [dx, dy] of NEIGHBOURS_4) {
      const x = c.x + dx;
      const y = c.y + dy;
      const k = key(x, y);
      if (from.has(k) || !free(x, y, k) || houseShuts(x, y, c)) continue;
      from.set(k, c);
      const p = { x, y };
      // out past everything, or a pocket so big it is open ground for good
      if (x < x0 - M || x > x1 + M || y < y0 - M || y > y1 + M || from.size > ROOM_ENOUGH) return back(p);
      queue.push(p);
    }
  }
  return null;
}

/** Whether the road's end at `tip` still has a way out to open ground: the road must always be able to grow. */
const hasRoom = (tip: Point, blocked: Set<string>): boolean => wayOut(tip, blocked) !== null;

/**
 * Would a tower on `k` shut the road's end in, so it could never grow again? (If the end is already shut in,
 * the tower is no worse: allowed.)
 */
export function sealsRoad(k: string): boolean {
  const tip = S.road[S.road.length - 1];
  if (!tip || S.roadSet.has(k)) return false;
  return hasRoom(tip, new Set()) && !hasRoom(tip, new Set([k]));
}

/** Every cell a tower would shut the road's end in on (each lies on any way out, so only one way out is tried). */
export function roadSeals(): Set<string> {
  const out = new Set<string>();
  const tip = S.road[S.road.length - 1];
  const path = tip ? wayOut(tip, new Set()) : null;
  for (const c of path ?? []) {
    const k = key(c.x, c.y);
    if (!hasRoom(tip, new Set([k]))) out.add(k);
  }
  return out;
}

/** How many cells the road's last stretch has run straight. */
function currentRun(): number {
  const r = S.road;
  if (r.length < 2) return 0; // leaving the house: a full straight run first, so it doesn't turn right at the door
  const dx = r[r.length - 1].x - r[r.length - 2].x;
  const dy = r[r.length - 1].y - r[r.length - 2].y;
  let run = 1;
  for (
    let i = r.length - 2;
    i > 0 && r[i].x - r[i - 1].x === dx && r[i].y - r[i - 1].y === dy;
    i--
  )
    run++;
  return run;
}

/**
 * Extends the road by `n` cells with a randomised depth-first walk: it runs straight for at least ROAD_MIN_RUN
 * cells, then may turn, leaning away from the depot. Tries without touching itself first, then allows
 * running alongside. Every step keeps a way out to open ground (`hasRoom`), so the road never grows into a
 * dead end. Returns false if boxed in (the road never crosses itself).
 */
export function growRoad(n: number): boolean {
  const depot = S.road[0];
  for (const strict of [true, false]) {
    const planned = new Set<string>();
    const added: Point[] = [];
    let budget = 4000;
    const walk = (
      tip: Point,
      dir: [number, number],
      steps: number,
      run: number,
    ): boolean => {
      if (steps === n) return !S.roadSet.has(key(tip.x, tip.y));
      if (--budget < 0) return false;
      const here = hypot(tip.x - depot.x, tip.y - depot.y) || 1;
      const away = (x: number, y: number) =>
        hypot(x - depot.x, y - depot.y) / here;
      const turns = (
        [
          [dir[1], -dir[0]],
          [-dir[1], dir[0]],
        ] as [number, number][]
      )
        .map((d) => ({
          d,
          score: S.rng.road() + away(tip.x + d[0], tip.y + d[1]) * 0.6,
        }))
        .sort((a, b) => b.score - a.score)
        .map((o) => o.d);
      // straight first while the run is short; afterwards it mostly keeps going, so turns stay few
      const goOn = run < ROAD_MIN_RUN || S.rng.road() < ROAD_STRAIGHT;
      const order = goOn ? [dir, ...turns] : [...turns, dir];
      for (const d of order) {
        const x = tip.x + d[0];
        const y = tip.y + d[1];
        if (!canStep(x, y, tip, planned, strict)) continue;
        planned.add(key(x, y));
        // never into a pocket: from every new end there must still be a way out, so the road can always grow
        if (!hasRoom({ x, y }, planned)) {
          planned.delete(key(x, y));
          continue;
        }
        added.push({ x, y });
        if (walk({ x, y }, d, steps + 1, d === dir ? run + 1 : 1)) return true;
        planned.delete(key(x, y));
        added.pop();
      }
      return false;
    };
    const tip = S.road[S.road.length - 1];
    const prev = S.road[S.road.length - 2];
    const start = prev
      ? ([tip.x - prev.x, tip.y - prev.y] as [number, number])
      : ([...NEIGHBOURS_4[Math.floor(S.rng.road() * 4)]] as [number, number]);
    if (walk(tip, start, 0, currentRun())) {
      for (const c of added) {
        S.road.push(c);
        S.roadSet.add(key(c.x, c.y));
      }
      return true;
    }
  }
  return false;
}
