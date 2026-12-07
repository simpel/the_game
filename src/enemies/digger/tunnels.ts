// Digger tunnels (shortcuts). A tunnel joins road index `entry` to road index `exit` (0 = straight into the
// depot). Diggers walk to the dig front and extend it; every digger works the one active dig, so more diggers
// dig faster. Finished tunnels are used by everyone (traffic alternates with the road).
import { DIG_IDLE, DIG_RATE, THREAT_COST } from '../../config/tuning';
import { emit } from '../../core/events';
import { S } from '../../core/state';
import type { Enemy, Point, Tunnel } from '../../core/types';
import { key, NEIGHBOURS_4, parseKey } from '../../core/util';
import { ring } from '../../sim/effects';
import { TOWERS } from '../../towers/index';
import { depotStats, towerStats } from '../../towers/stats';
import { refreshBuildSpots } from '../../world/buildSpots';
import { terrainAt } from '../../world/terrain';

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

/** Cheapest tunnel from → to (Dijkstra), steering around coverage. Returns the cells between, or null. */
function route(from: Point, to: Point, threat: Map<string, number>, alsoBlocked?: Set<string>): Point[] | null {
  const goal = key(to.x, to.y);
  const start = key(from.x, from.y);
  const cost = new Map([[start, 0]]);
  const prev = new Map<string, string | null>([[start, null]]);
  const limit = Math.abs(from.x - to.x) + Math.abs(from.y - to.y) + 24;
  // binary heap of [cost, x, y]
  const heap: [number, number, number][] = [[0, from.x, from.y]];
  const push = (e: [number, number, number]) => {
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

  while (heap.length) {
    const [c0, cx, cy] = pop();
    const ck = key(cx, cy);
    if (c0 > cost.get(ck)!) continue;
    for (const [dx, dy] of NEIGHBOURS_4) {
      const x = cx + dx;
      const y = cy + dy;
      const k = key(x, y);
      if (k === goal) {
        const out: Point[] = [];
        for (let p: string | null = ck; p && p !== start; p = prev.get(p) ?? null) out.unshift(parseKey(p));
        return out;
      }
      if (blocked(k) || alsoBlocked?.has(k)) continue;
      if (Math.abs(x - from.x) + Math.abs(y - from.y) + Math.abs(x - to.x) + Math.abs(y - to.y) > limit) continue;
      const nc = c0 + 1 + THREAT_COST * (threat.get(k) || 0);
      if (nc >= (cost.get(k) ?? Infinity)) continue;
      cost.set(k, nc);
      prev.set(k, ck);
      push([nc, x, y]);
    }
  }
  return null;
}

const overlapsExisting = (entry: number, exit: number) => S.tunnels.some((s) => !(entry <= s.exit || exit >= s.entry));

/**
 * Picks the tunnel that skips the most tower coverage (and road), even if it is longer than the road,
 * starting no further out than `maxEntry`. Returns the new active dig, or null.
 */
export function planDig(maxEntry = Infinity): Tunnel | null {
  const r = S.road;
  const n = Math.min(r.length - 1, Math.floor(maxEntry) + 2);
  const threat = threatMap();
  const covered = [0]; // coverage summed along the road
  for (let k = 1; k <= n; k++) covered[k] = covered[k - 1] + (threat.get(key(r[k].x, r[k].y)) || 0);
  const value = (saved: number, avoided: number) => saved + THREAT_COST * avoided;

  const candidates: { entry: number; exit: number; estimate: number }[] = [];
  for (let i = n - 2; i >= 6; i--)
    for (let j = 0; j < i - 3; j++) {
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
    dug: 0, progress: 0, done: false, born: S.time, takenCount: 0,
  };
  for (const c of tunnel.cells) S.tunnelCells.add(key(c.x, c.y));
  S.tunnels.push(tunnel);
  refreshBuildSpots();
  emit('banner', 'Diggers!', 'they are tunnelling a shortcut');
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

/** Nobody left to dig: the half-dug tunnel caves in, so the next digger plans a fresh route. */
export function abandonIdleDig(): void {
  const dig = S.activeDig;
  if (!dig || S.time - (dig.lastWorked ?? dig.born) <= DIG_IDLE) return;
  if (S.enemies.some((e) => e.type === 'digger' && e.hp > 0)) return;
  removeTunnel(dig);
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
 * Quake towers: caves in dug tunnel cells within `range` of (x, y). A finished tunnel collapses completely;
 * the active dig is knocked back to just before the first caved cell. Returns true if anything caved in.
 */
export function collapseTunnelsNear(x: number, y: number, range: number): boolean {
  let caved = false;
  for (const tunnel of [...S.tunnels]) {
    const open = tunnel.done ? tunnel.cells.length : tunnel.dug;
    const first = tunnel.cells.slice(0, open).findIndex((c) => Math.hypot(c.x - x, c.y - y) <= range);
    if (first < 0) continue;
    if (!caved) emit('caveIn');
    caved = true;
    const mid = tunnel.cells[first];
    ring(mid.x, mid.y, 0.2, 1.2, '#b8a688', 0.6);
    if (tunnel.done) {
      removeTunnel(tunnel);
      continue;
    }
    tunnel.dug = first;
    tunnel.progress = 0;
    for (const e of S.enemies) if (e.tunnel === tunnel) e.tunnelPos = Math.min(e.tunnelPos, first);
    refreshBuildSpots();
  }
  return caved;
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
      emit('banner', 'Shortcut open', 'enemies now cut through');
      emit('tunnelOpen');
      const m = dig.points[Math.floor(dig.points.length / 2)];
      ring(m.x, m.y, 0.3, 2, '#b8a688', 0.8);
    }
  }
}
