// Digger tunnels (shortcuts). A tunnel joins road index `entry` to road index `exit` (0 = straight into the
// depot). Diggers walk to the dig front and extend it; every digger works the one active dig, so more diggers
// dig faster. Finished tunnels are used by everyone (traffic alternates with the road).
import { DIG_IDLE, DIG_RATE, REBUILD_CREW, REBUILD_RATE, SHORTCUT_EXIT, THREAT_COST, TUNNEL_HARDEN, TUNNEL_TURN } from '../../config/tuning';
import { emit } from '../../core/events';
import { S } from '../../core/state';
import type { Enemy, Point, Tunnel } from '../../core/types';
import { key, NEIGHBOURS_4, parseKey } from '../../core/util';
import { ring } from '../../sim/effects';
import { TOWERS } from '../../towers/index';
import { depotStats, towerStats } from '../../towers/stats';
import { refreshBuildSpots } from '../../world/buildSpots';
import { terrainAt } from '../../world/terrain';
import { hypot } from '../../core/dmath';

/** Cells a tunnel can't go through: towers, road, other tunnels, lakes. Mountains are fine. */
function blocked(k: string): boolean {
  if (S.towerAt.has(k) || S.roadSet.has(k) || S.tunnelCells.has(k)) return true;
  const p = parseKey(k);
  return terrainAt(p.x, p.y) === 'lake';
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
      const nc = c0 + 1 + THREAT_COST * (threat.get(k) || 0) + (cd >= 0 && d !== cd ? TUNNEL_TURN : 0);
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

const overlapsExisting = (entry: number, exit: number) => S.tunnels.some((s) => !(entry <= s.exit || exit >= s.entry));

/**
 * Picks the tunnel that skips the most tower coverage (and road), even if it is longer than the road,
 * starting no further out than `maxEntry` and coming out on the road no nearer the house than `minExit`
 * (0: it may break into the house). Returns the new active dig, or null. At most one new tunnel per wave.
 */
export function planDig(maxEntry = Infinity, minExit = 0): Tunnel | null {
  if (S.digWave === S.wave) return null;
  const r = S.road;
  const n = Math.min(r.length - 1, Math.floor(maxEntry) + 2);
  const threat = threatMap();
  const covered = [0]; // coverage summed along the road
  for (let k = 1; k <= n; k++) covered[k] = covered[k - 1] + (threat.get(key(r[k].x, r[k].y)) || 0);
  const value = (saved: number, avoided: number) => saved + THREAT_COST * avoided;

  const candidates: { entry: number; exit: number; estimate: number }[] = [];
  for (let i = n - 2; i >= 6; i--)
    for (let j = minExit; j < i - 3; j++) {
      const span = Math.abs(r[i].x - r[j].x) + Math.abs(r[i].y - r[j].y);
      const v = value(i - j - span, covered[i - 1] - covered[j]);
      if (span >= 2 && v > 0) candidates.push({ entry: i, exit: j, estimate: v - (overlapsExisting(i, j) ? 100 : 0) });
    }
  candidates.sort((a, b) => b.estimate - a.estimate);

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
  if (!best) return null;

  const tunnel: Tunnel = {
    entry: best.entry, exit: best.exit, cells: best.cells, points: [r[best.entry], ...best.cells, r[best.exit]],
    dug: 0, progress: 0, done: false, born: S.time, takenCount: 0, wear: [], rebuildTo: 0, rubble: false, strength: 1,
  };
  for (const c of tunnel.cells) S.tunnelCells.add(key(c.x, c.y));
  S.tunnels.push(tunnel);
  S.digWave = S.wave;
  refreshBuildSpots();
  emit('banner', 'Diggers!', best.exit < SHORTCUT_EXIT ? 'they are tunnelling toward your house' : 'they are cutting a shortcut');
  return tunnel;
}

/** Removes a tunnel; anyone inside goes back to the road at its entry. */
function removeTunnel(tunnel: Tunnel): void {
  S.tunnels = S.tunnels.filter((o) => o !== tunnel);
  for (const c of tunnel.cells) S.tunnelCells.delete(key(c.x, c.y));
  for (const e of S.enemies)
    if (e.tunnel === tunnel) {
      e.tunnel = null;
      e.dist = tunnel.entry;
    }
  if (S.activeDig === tunnel) S.activeDig = null;
  refreshBuildSpots();
}

/** Is cell `c` of the tunnel open (dug and standing)? A collapsed gap is not; the stretch past it still is. */
export const cellOpen = (t: Tunnel, c: number): boolean => t.done || c < t.dug || (t.rubble && c >= t.rebuildTo);

/** Quake wear where an enemy is in the tunnel (`pos` along its points), 0..1. */
export const wearAt = (t: Tunnel, pos: number): number => t.wear[Math.min(t.cells.length - 1, Math.max(0, Math.floor(pos)))] ?? 0;

/**
 * Cells `a`..`b` of a tunnel give way. The tunnel is shut until diggers re-dig that gap (only the gap: the rest
 * still stands); anyone inside goes back to the road at its entry.
 */
function collapse(tunnel: Tunnel, a: number, b: number): void {
  const fresh = tunnel.done;
  if (fresh) {
    tunnel.done = false;
    tunnel.rubble = true;
    tunnel.dug = a;
    tunnel.rebuildTo = b + 1;
  } else {
    tunnel.dug = Math.min(tunnel.dug, a);
    tunnel.rebuildTo = Math.max(tunnel.rebuildTo, b + 1);
  }
  for (let c = a; c <= b; c++) tunnel.wear[c] = 0; // dug again, it starts sound
  tunnel.progress = 0;
  tunnel.lastWorked = S.time; // the idle clock starts now: no diggers in time, and it is gone for good
  for (const e of S.enemies)
    if (e.tunnel === tunnel) {
      e.tunnel = null;
      e.dist = tunnel.entry;
    }
  if (!S.activeDig) S.activeDig = tunnel;
  const m = tunnel.cells[Math.floor((a + b) / 2)];
  ring(m.x, m.y, 0.3, 1.6, '#8a6a45', 0.8);
  if (fresh) {
    if (S.waveState === 'wave') for (let i = 0; i < REBUILD_CREW; i++) S.queue.push('digger');
    emit('banner', 'Tunnel collapsed', S.waveState === 'wave' ? 'diggers are coming to dig it out' : 'it will be gone unless diggers come');
  }
  refreshBuildSpots();
}

/** Nobody left to dig: the half-dug tunnel caves in, so the next digger plans a fresh route. */
export function abandonIdleDig(): void {
  if (S.enemies.some((e) => e.type === 'digger' && e.hp > 0)) return;
  // the active dig, and any rubble left waiting: unworked for DIG_IDLE, it is gone for good
  for (const t of [...S.tunnels])
    if ((t === S.activeDig || t.rubble) && S.time - (t.lastWorked ?? t.born) > DIG_IDLE) removeTunnel(t);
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
  for (const c of dig.cells) S.tunnelCells.add(key(c.x, c.y));
  refreshBuildSpots();
  return !!rest;
}

/**
 * A quake blast: every standing tunnel cell within `range` of (x, y) wears by 1 / the tunnel's strength
 * (narrower, slower). Cells worn through collapse, only that stretch; diggers come to dig it out again.
 * A fresh dig in progress is knocked back to just before the first shaken cell. Returns true if anything was hit.
 */
export function collapseTunnelsNear(x: number, y: number, range: number): boolean {
  let caved = false;
  const near = (c: Point) => hypot(c.x - x, c.y - y) <= range;
  for (const tunnel of [...S.tunnels]) {
    const hit = tunnel.cells.map((c, i) => i).filter((i) => cellOpen(tunnel, i) && near(tunnel.cells[i]));
    if (!hit.length) continue;
    if (!caved) emit('caveIn');
    caved = true;
    const mid = tunnel.cells[hit[Math.floor(hit.length / 2)]];
    ring(mid.x, mid.y, 0.2, 1.2, '#b8a688', 0.6);
    if (!tunnel.done && !tunnel.rubble) {
      // a fresh dig: knocked back
      tunnel.dug = hit[0];
      tunnel.progress = 0;
      for (const e of S.enemies) if (e.tunnel === tunnel) e.tunnelPos = Math.min(e.tunnelPos, hit[0]);
      refreshBuildSpots();
      continue;
    }
    const through: number[] = [];
    for (const i of hit) {
      tunnel.wear[i] = Math.min(1, (tunnel.wear[i] ?? 0) + 1 / tunnel.strength);
      if (tunnel.wear[i] >= 1 - 1e-6) through.push(i);
    }
    if (through.length) collapse(tunnel, through[0], through[through.length - 1]);
  }
  return caved;
}

/** A digger at the front of the active dig extends it. */
export function digAt(e: Enemy, dt: number): void {
  const dig = e.tunnel;
  if (!e.digging || !dig || S.activeDig !== dig) return;
  dig.progress += DIG_RATE * (dig.rubble ? REBUILD_RATE : 1) * dt;
  dig.lastWorked = S.time;
  if (Math.random() < dt * 10)
    S.effects.push({
      kind: 'shard', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, rot: 0,
      color: '#b8a688', size: 0.04, t: 0, life: 0.4,
    });
  while (dig.progress >= 1 && !dig.done) {
    dig.progress -= 1;
    dig.dug++;
    if (dig.rubble && dig.dug >= dig.rebuildTo) dig.dug = dig.cells.length; // the gap is dug out; the rest still stood
    emit('dug');
    refreshBuildSpots();
    if (dig.dug >= dig.cells.length) {
      dig.done = true;
      S.activeDig = null;
      dig.strength = 1 + TUNNEL_HARDEN * S.tunnelsBuilt++; // diggers learn: every tunnel is harder than the last
      const quakes = Math.ceil(dig.strength - 1e-6);
      emit('banner', dig.rubble ? 'Tunnel rebuilt' : 'Shortcut open', `${quakes} quake${quakes > 1 ? 's' : ''} to collapse it`);
      dig.rubble = false;
      emit('tunnelOpen');
      const m = dig.points[Math.floor(dig.points.length / 2)];
      ring(m.x, m.y, 0.3, 2, '#b8a688', 0.8);
    }
  }
}
