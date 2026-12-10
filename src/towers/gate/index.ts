import { DEPOT_CLEAR, GATE_GAP, GATE_POUND, GATE_STOP } from '../../config/balance';
import { emit } from '../../core/events';
import { S } from '../../core/state';
import type { Enemy, Point, Tower, Tunnel, Upgradable } from '../../core/types';
import { key } from '../../core/util';
import { cellOpen, tunnelSpot } from '../../enemies/digger/tunnels';
import { ENEMIES } from '../../enemies/index';
import { shards } from '../../sim/effects';
import type { TowerDef } from '../types';
import { atan2, cos, hypot, sin } from '../../core/dmath';

/**
 * Gate: not a shooter. It goes only on a dug tunnel cell and shuts the tunnel there: only diggers force it,
 * running into it like into the house wall (gone, the gate a step lower); everything else turns back to the
 * road, and while it stands no new tunnel is started. Broken
 * (0 health) it stands open until repaired. Armor upgrades add steps; Guns build a gun on a foundation beside
 * it that shoots whatever comes near. Several can stand in one tunnel.
 */
/** Half the gate's width across the tunnel, to the centre of a pillar: past the tunnel's walls. */
export const GATE_SPAN = 0.52;
/** The gun's lookout post stands this far from the gate's centre, beyond a pillar with a gap between: on its own. */
export const GUN_OUT = GATE_SPAN + 0.66;

export const gate: TowerDef = {
  type: 'gate',
  name: 'Gate',
  desc: 'shuts a tunnel: only diggers can force it',
  cost: 3,
  shape: 'gate',
  color: '#6f7885',
  range: 0,
  rate: 1,
  damage: 0,
  turret: false,
  threat: 0, // it stands in a tunnel already dug: new digs route round it anyway (its cell is taken)
  act(t, stats, dt) {
    if (!stats.range) return; // no guns yet
    // from where it stands on the tunnel, at the frontmost enemy in reach
    const at = standAt(t);
    let target: Enemy | null = null;
    for (const e of S.enemies)
      if (e.hp > 0 && hypot(e.x - at.x, e.y - at.y) < stats.range && (!target || e.remaining < target.remaining)) target = e;
    if (!target) return;
    const want = atan2(target.y - at.y, target.x - at.x);
    t.angle += ((((want - t.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 14));
    if (t.cooldown > 0) return;
    t.cooldown = t.cooldownMax = 1 / stats.rate;
    t.kick = 1;
    const from = gunMount(t);
    S.bullets.push({
      x: from.x + cos(t.angle) * 0.2, y: from.y + sin(t.angle) * 0.2, px: from.x, py: from.y,
      speed: 14, color: '#3a3a40', done: false, target, damage: stats.damage,
    });
  },
};

/** Where a gate stands: its tunnel and the cell index in it, or null (its tunnel is gone). */
export function gateCell(t: Tower): { tunnel: Tunnel; i: number } | null {
  const k = key(t.x, t.y);
  for (const tunnel of S.tunnels) {
    const i = tunnel.cells.findIndex((c) => key(c.x, c.y) === k);
    if (i >= 0) return { tunnel, i };
  }
  return null;
}

/**
 * Where an item stands on the map. A gate sits on its tunnel's drawn curve, which bends off the cell centres
 * (the cell stays its key); everything else stands on its cell. Taps, the menu and the camera use this.
 */
export function standAt(t: Pick<Upgradable, 'x' | 'y'> & { type?: string }): Point {
  if (t.type !== 'gate') return { x: t.x, y: t.y };
  const g = gateCell(t as Tower);
  return g ? tunnelSpot(g.tunnel, g.i) : { x: t.x, y: t.y };
}

/** The gate's centre on its tunnel, and the unit vector across the tunnel there. */
function across(t: Pick<Tower, 'x' | 'y' | 'type'>): { x: number; y: number; nx: number; ny: number } {
  const g = gateCell(t as Tower);
  const p = g ? tunnelSpot(g.tunnel, g.i) : { x: t.x, y: t.y, angle: Math.PI / 2 };
  return { x: p.x, y: p.y, nx: -sin(p.angle), ny: cos(p.angle) };
}

/** The gate's two pillars, one each side of the tunnel, on the ground. */
export function gatePosts(t: Pick<Tower, 'x' | 'y' | 'type'>): Point[] {
  const a = across(t);
  return [-1, 1].map((k) => ({ x: a.x + a.nx * GATE_SPAN * k, y: a.y + a.ny * GATE_SPAN * k }));
}

/**
 * Where the gun's lookout post stands: freestanding beside the wall, left or right of it, picked by a hash of
 * the gate's cell (random-looking, but the same every frame and after a reload). The other side if that one
 * is taken: on the road, on another tower, or against another gate.
 */
export function gunMount(t: Pick<Tower, 'x' | 'y' | 'type'>): Point {
  const a = across(t);
  const side = [-1, 1].map((k) => ({ x: a.x + a.nx * GUN_OUT * k, y: a.y + a.ny * GUN_OUT * k }));
  const pick = (Math.imul(t.x, 73856093) ^ Math.imul(t.y, 19349663)) & 1;
  const taken = (q: Point) => {
    const k = key(Math.round(q.x), Math.round(q.y));
    if (S.roadSet.has(k)) return true;
    const o = S.towerAt.get(k);
    if (o && (o.x !== t.x || o.y !== t.y)) return true;
    return S.towers.some((g) => g.type === 'gate' && (g.x !== t.x || g.y !== t.y) && near(standAt(g), q, GATE_SPAN + 0.4));
  };
  return taken(side[pick]) && !taken(side[1 - pick]) ? side[1 - pick] : side[pick];
}

const near = (p: Point, q: Point, d: number): boolean => hypot(p.x - q.x, p.y - q.y) < d;

/** Cells kept clear round a gate for its post (whether or not it has guns yet), so no tower is built into it. */
export function gateReserved(x: number, y: number): boolean {
  return S.towers.some((g) => g.type === 'gate' && near(gunMount(g), { x, y }, 0.75));
}

/** Is there anywhere to put a gate: a dug tunnel cell off the road and clear of the house? (The tray shows it only then.) */
export function gateAvailable(): boolean {
  return S.tunnels.some((t) =>
    t.cells.some((c, i) => cellOpen(t, i) && !S.roadSet.has(key(c.x, c.y)) && c.x * c.x + c.y * c.y > DEPOT_CLEAR * DEPOT_CLEAR),
  );
}

/**
 * Can a gate go on (x, y)? Only on a dug tunnel cell that is free (not under the road, not by the house), at
 * least GATE_GAP from every other gate (`ignore`: a gate being moved doesn't block itself).
 */
export function gateSpot(x: number, y: number, ignore?: Tower): boolean {
  const k = key(x, y);
  if (S.roadSet.has(k) || x * x + y * y <= DEPOT_CLEAR * DEPOT_CLEAR) return false; // clear of the house, like towers
  const here = S.towerAt.get(k);
  if (here && here !== ignore) return false;
  return S.tunnels.some((t) => {
    const i = t.cells.findIndex((c) => c.x === x && c.y === y);
    if (i < 0 || !cellOpen(t, i)) return false;
    const at = tunnelSpot(t, i);
    return !S.towers.some((g) => g.type === 'gate' && g !== ignore && near(standAt(g), at, GATE_GAP));
  });
}

/**
 * The first standing gate ahead of `pos` (a position along the tunnel's points) and where walkers stop for it.
 * Cell i lies at point i + 1; a gate placed behind a walker doesn't stop it.
 */
export function gateAhead(tunnel: Tunnel, pos: number): { gate: Tower; at: number } | null {
  let best: { gate: Tower; at: number } | null = null;
  for (const t of S.towers) {
    if (t.type !== 'gate' || t.hp <= 0) continue;
    const g = gateCell(t);
    if (g?.tunnel !== tunnel) continue;
    const at = g.i + 1 - GATE_STOP;
    if (at >= pos - 1e-6 && (!best || at < best.at)) best = { gate: t, at };
  }
  return best;
}

/**
 * A digger at a gate pounds it: a step lower every GATE_POUND seconds it keeps at it (each digger there
 * pounds on its own). It stands still meanwhile, in the open, so the gate's guns and nearby towers can kill it
 * first. Once the gate is torn down the digger walks on through.
 */
export function poundGate(e: Enemy, t: Tower, dt: number): void {
  e.pound = (e.pound ?? 0) + dt;
  if (e.pound < GATE_POUND) return;
  e.pound -= GATE_POUND;
  const def = ENEMIES[e.type];
  const lost = 1; // like the house wall: one step lower per blow
  t.hp -= lost;
  t.hitAt = S.clock; // it shudders
  const at = standAt(t);
  shards(at.x, at.y, '#6f7885', 3, def.size * 0.7);
  emit('hurt', at.x, at.y, 0.4, lost, t);
  emit('gateHit');
  if (t.hp <= 0) {
    t.hp = 0;
    emit('towerBroken');
    emit('banner', 'Gate torn down', 'rebuild it from its menu');
  }
  emit('changed');
}
