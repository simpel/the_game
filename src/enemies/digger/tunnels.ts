// Digger tunnels (shortcuts). A tunnel joins road index `entry` to road index `exit` (0 = straight into the
// depot). Diggers walk to the dig front and extend it; every digger works the one active dig, so more diggers
// dig faster. Finished tunnels are used by everyone (traffic alternates with the road).
import { DIG_IDLE, DIG_RATE, ROAD_UNDER, THREAT_COST, TUNNEL_KEEP, TUNNEL_TURN } from '../../config/balance';
import { emit } from '../../core/events';
import { S } from '../../core/state';
import type { Enemy, Point, Tunnel } from '../../core/types';
import { key, NEIGHBOURS_4, parseKey } from '../../core/util';
import { curveAt } from '../../geometry/polyline';
import { ring } from '../../sim/effects';
import { TOWERS } from '../../towers/index';
import { depotStats, towerStats } from '../../towers/stats';
import { refreshBuildSpots } from '../../world/buildSpots';
import { terrainAt } from '../../world/terrain';
import { atan2, hypot, sin } from '../../core/dmath';

/**
 * Cells a tunnel can't go through: towers, other tunnels, lakes, and the ground round the house (tunnels come
 * out on the road, never in the house). Mountains are fine; roads it passes under (at a cost).
 */
function blocked(k: string): boolean {
  if (S.towerAt.has(k) || S.tunnelCells.has(k)) return true;
  const p = parseKey(k);
  return p.x * p.x + p.y * p.y <= TUNNEL_KEEP * TUNNEL_KEEP || terrainAt(p.x, p.y) === 'lake';
}

/** Can a tunnel come out on road cell `j` at all: is any neighbour of it free to dig? */
function canExitAt(j: number): boolean {
  const c = S.road[j];
  return NEIGHBOURS_4.some(([dx, dy]) => {
    const k = key(c.x + dx, c.y + dy);
    return !blocked(k) && !S.roadSet.has(k);
  });
}

/** How strongly each cell is covered by towers (diggers avoid coverage). */
export function threatMap(): Map<string, number> {
  const m = new Map<string, number>();
  const cover = (cx: number, cy: number, R: number, w: number) => {
    const r = Math.ceil(R);
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++)
        if (dx * dx + dy * dy <= R * R) {
          const k = key(cx + dx, cy + dy);
          m.set(k, (m.get(k) || 0) + w);
        }
  };
  for (const t of S.towers) cover(t.x, t.y, towerStats(t).range, TOWERS[t.type].threat);
  if (S.depot.upgrades.guard) cover(0, 0, depotStats().guardRange, 1);
  return m;
}

/**
 * Cheapest tunnel from → to (Dijkstra), steering around coverage. Each turn costs `TUNNEL_TURN` extra, so
 * tunnels run in long straight stretches instead of staircases. Returns the cells between, or null.
 */
function route(from: Point, to: Point, threat: Map<string, number>, alsoBlocked?: Set<string>): Point[] | null {
  const goal = key(to.x, to.y);
  // a search state is a cell plus the direction we came in on (-1 at the start: the first step is free)
  const state = (k: string, d: number) => `${k}|${d}`;
  const start = state(key(from.x, from.y), -1);
  const cost = new Map([[start, 0]]);
  const prev = new Map<string, string | null>([[start, null]]);
  const limit = Math.abs(from.x - to.x) + Math.abs(from.y - to.y) + 24;
  // binary heap of [cost, x, y, direction]
  const heap: [number, number, number, number][] = [[0, from.x, from.y, -1]];
  const push = (e: [number, number, number, number]) => {
    heap.push(e);
    let i = heap.length - 1;
    while (i) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  let found: string | null = null; // the state next to the goal, first reached at least cost
  while (heap.length) {
    const [c0, cx, cy, cd] = pop();
    const cs = state(key(cx, cy), cd);
    if (c0 > cost.get(cs)!) continue;
    NEIGHBOURS_4.forEach(([dx, dy], d) => {
      const x = cx + dx;
      const y = cy + dy;
      const k = key(x, y);
      if (k === goal) {
        found ??= cs;
        return;
      }
      if (blocked(k) || alsoBlocked?.has(k)) return;
      if (Math.abs(x - from.x) + Math.abs(y - from.y) + Math.abs(x - to.x) + Math.abs(y - to.y) > limit) return;
      const nc = c0 + 1 + THREAT_COST * (threat.get(k) || 0) + (S.roadSet.has(k) ? ROAD_UNDER : 0) + (cd >= 0 && d !== cd ? TUNNEL_TURN : 0);
      const ns = state(k, d);
      if (nc >= (cost.get(ns) ?? Infinity)) return;
      cost.set(ns, nc);
      prev.set(ns, cs);
      push([nc, x, y, d]);
    });
    if (found) {
      const out: Point[] = [];
      for (let p: string | null = found; p && p !== start; p = prev.get(p) ?? null) out.unshift(parseKey(p.split('|')[0]));
      return out;
    }
  }
  return null;
}

/** Claims a tunnel's cells; the stretches under a road stay road (the road keeps them, nothing builds there anyway). */
function markCells(cells: Point[]): void {
  for (const c of cells) {
    const k = key(c.x, c.y);
    if (!S.roadSet.has(k)) S.tunnelCells.add(k);
  }
}

/**
 * The tunnel as it is walked and drawn: its grid points, smoothed so it bends and runs at a slant instead of
 * stepping along the grid, with a slight wobble. Same number of points as `points` (one per cell), so cell
 * indices (dug, wear) still line up; the ends stay on the road. Cached per points array (a reroute makes a new one).
 */
const curves = new WeakMap<Point[], Point[]>();
export function tunnelCurve(t: Tunnel): Point[] {
  let c = curves.get(t.points);
  if (c) return c;
  c = t.points.map((p) => ({ x: p.x, y: p.y }));
  const n = c.length - 1;
  for (let pass = 0; pass < 10; pass++) {
    const prev = c.map((p) => ({ ...p }));
    for (let i = 1; i < n; i++) {
      c[i].x = (prev[i - 1].x + 2 * prev[i].x + prev[i + 1].x) / 4;
      c[i].y = (prev[i - 1].y + 2 * prev[i].y + prev[i + 1].y) / 4;
    }
  }
  // a gentle wobble across the way, fading out at the ends
  const seed = t.entry * 1.7 + t.exit * 0.61;
  for (let i = 1; i < n; i++) {
    const a = c[i - 1];
    const b = c[i + 1];
    const len = hypot(b.x - a.x, b.y - a.y) || 1;
    const w = 0.09 * sin(i * 0.55 + seed) * Math.min(1, i / 3, (n - i) / 3);
    c[i].x += (-(b.y - a.y) / len) * w;
    c[i].y += ((b.x - a.x) / len) * w;
  }
  curves.set(t.points, c);
  return c;
}

/** Where cell i of a tunnel lies on its drawn curve, and the way the tunnel runs there (radians). */
export function tunnelSpot(t: Tunnel, i: number): { x: number; y: number; angle: number } {
  const q = curveAt(tunnelCurve(t), i + 1, 0);
  return { x: q.x, y: q.y, angle: atan2(q.ty, q.tx) };
}

const overlapsExisting = (entry: number, exit: number) => S.tunnels.some((s) => !(entry <= s.exit || exit >= s.entry));

/** May a new tunnel be started now? One per wave, and none while a gate stands in a tunnel. */
export const mayDig = (): boolean => S.digWave !== S.wave && !S.towers.some((t) => t.type === 'gate');

/**
 * Picks the tunnel that skips the most tower coverage (and road), even if it is longer than the road,
 * starting no further out than `maxEntry`. `minExit` > 0: a shortcut, coming back out on the road no nearer
 * the house than that. `minExit` 0: toward the house, coming out on the road as near the house as a tunnel
 * can reach (never into the house itself). Returns the new active dig, or null. At most one new tunnel per
 * wave, and none while a gate stands in a tunnel.
 */
export function planDig(maxEntry = Infinity, minExit = 0): Tunnel | null {
  if (!mayDig()) return null;
  const r = S.road;
  const n = Math.min(r.length - 1, Math.floor(maxEntry) + 2);
  const threat = threatMap();
  const covered = [0]; // coverage summed along the road
  for (let k = 1; k <= n; k++) covered[k] = covered[k - 1] + (threat.get(key(r[k].x, r[k].y)) || 0);
  const value = (saved: number, avoided: number) => saved + THREAT_COST * avoided;

  /** Candidates (entry, exit) for these exits, by estimated worth. */
  const candidatesFor = (exits: number[]) => {
    const out: { entry: number; exit: number; estimate: number }[] = [];
    for (let i = n - 2; i >= 6; i--)
      for (const j of exits) {
        if (j >= i - 3) continue;
        const span = Math.abs(r[i].x - r[j].x) + Math.abs(r[i].y - r[j].y);
        const v = value(i - j - span, covered[i - 1] - covered[j]);
        if (span >= 2 && v > 0) out.push({ entry: i, exit: j, estimate: v - (overlapsExisting(i, j) ? 100 : 0) });
      }
    return out.sort((a, b) => b.estimate - a.estimate);
  };
  /** Routes the best few candidates; the one worth most, or null. */
  const pick = (candidates: { entry: number; exit: number }[]) => {
    let best: { entry: number; exit: number; cells: Point[]; v: number } | null = null;
    for (const c of candidates.slice(0, 30)) {
      const cells = route(r[c.entry], r[c.exit], threat);
      if (!cells?.length) continue;
      const saved = c.entry - c.exit - (cells.length + 1);
      const avoided = covered[c.entry - 1] - covered[c.exit] - cells.reduce((s, q) => s + (threat.get(key(q.x, q.y)) || 0), 0);
      const v = value(saved, avoided);
      const ranked = v - (overlapsExisting(c.entry, c.exit) ? 100 : 0); // overlapping only as a last resort
      if (v > 0 && (!best || ranked > best.v)) best = { entry: c.entry, exit: c.exit, cells, v: ranked };
    }
    return best;
  };

  const toHouse = minExit <= 0;
  let best: ReturnType<typeof pick> = null;
  if (!toHouse) {
    const exits: number[] = [];
    for (let j = minExit; j < n; j++) exits.push(j);
    best = pick(candidatesFor(exits));
  } else {
    // toward the house: the nearest road cell to it a tunnel can come out on that still pays
    for (let j = 1, tries = 0; j < n - 9 && tries < 6 && !best; j++) {
      if (!canExitAt(j)) continue;
      tries++;
      best = pick(candidatesFor([j]));
    }
  }
  if (!best) return null;

  const tunnel: Tunnel = {
    entry: best.entry, exit: best.exit, cells: best.cells, points: [r[best.entry], ...best.cells, r[best.exit]],
    dug: 0, progress: 0, done: false, born: S.time, takenCount: 0,
  };
  markCells(tunnel.cells);
  S.tunnels.push(tunnel);
  S.digWave = S.wave;
  refreshBuildSpots();
  emit('banner', 'Diggers!', toHouse ? 'they are tunnelling toward your house' : 'they are cutting a shortcut');
  return tunnel;
}

/** Removes a tunnel; anyone inside goes back to the road at its entry. */
function removeTunnel(tunnel: Tunnel): void {
  S.tunnels = S.tunnels.filter((o) => o !== tunnel);
  for (const c of tunnel.cells) S.tunnelCells.delete(key(c.x, c.y));
  for (const e of S.enemies)
    if (e.tunnel === tunnel) {
      e.tunnel = null;
      e.backing = false;
      e.dist = tunnel.entry;
    }
  if (S.activeDig === tunnel) S.activeDig = null;
  // gates on it go with it: their job is done, so everything paid comes back
  const cells = new Set(tunnel.cells.map((c) => key(c.x, c.y)));
  for (const t of S.towers.filter((t) => t.type === 'gate' && cells.has(key(t.x, t.y)))) {
    S.towers = S.towers.filter((o) => o !== t);
    S.towerAt.delete(key(t.x, t.y));
    S.coins += t.spent;
    emit('changed');
  }
  refreshBuildSpots();
}

/** Is cell `c` of the tunnel open (dug)? */
export const cellOpen = (t: Tunnel, c: number): boolean => t.done || c < t.dug;

/** Nobody left to dig: the half-dug tunnel caves in, so the next digger plans a fresh route. */
export function abandonIdleDig(): void {
  if (S.enemies.some((e) => e.type === 'digger' && e.hp > 0)) return;
  const t = S.activeDig;
  if (t && S.time - (t.lastWorked ?? t.born) > DIG_IDLE) removeTunnel(t);
}

/**
 * A tower is about to go on cell `k`. If that is a planned (undug) cell of the active dig, re-route the rest
 * of the dig around it. Returns false if the tower can't go there (dug tunnel, or no way round).
 */
export function rerouteAround(k: string): boolean {
  const dig = S.activeDig;
  if (!dig || !S.tunnelCells.has(k)) return true;
  const idx = dig.cells.findIndex((c) => key(c.x, c.y) === k);
  if (idx < dig.dug) return idx < 0; // dug cells are open road; other tunnels' cells: fine
  const front = dig.dug ? dig.cells[dig.dug - 1] : S.road[dig.entry];
  for (const c of dig.cells.slice(dig.dug)) S.tunnelCells.delete(key(c.x, c.y));
  const rest = route(front, S.road[dig.exit], threatMap(), new Set([k]));
  dig.cells = [...dig.cells.slice(0, dig.dug), ...(rest ?? dig.cells.slice(dig.dug))];
  dig.points = [S.road[dig.entry], ...dig.cells, S.road[dig.exit]];
  markCells(dig.cells);
  refreshBuildSpots();
  return !!rest;
}

/** A digger at the front of the active dig extends it. */
export function digAt(e: Enemy, dt: number): void {
  const dig = e.tunnel;
  if (!e.digging || !dig || S.activeDig !== dig) return;
  dig.progress += DIG_RATE * dt;
  dig.lastWorked = S.time;
  if (Math.random() < dt * 10)
    S.effects.push({
      kind: 'shard', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, rot: 0,
      color: '#b8a688', size: 0.04, t: 0, life: 0.4,
    });
  while (dig.progress >= 1 && !dig.done) {
    dig.progress -= 1;
    dig.dug++;
    emit('dug');
    refreshBuildSpots();
    if (dig.dug >= dig.cells.length) {
      dig.done = true;
      S.activeDig = null;
      emit('banner', 'Shortcut open', 'put a gate on it to block it');
      emit('tunnelOpen');
      const m = dig.points[Math.floor(dig.points.length / 2)];
      ring(m.x, m.y, 0.3, 2, '#b8a688', 0.8);
    }
  }
}
