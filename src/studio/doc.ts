// What a studio picture shows, as plain data, and how it is put on the game's map (core/state.ts), so the game's own
// drawing (render/scene.ts) draws it. Nothing here runs the game: a scene stands still.
import { LIVES, TOWER_HP, WALL_PER_LEVEL } from '../config/balance';
import { resetState, roadLength, S } from '../core/state';
import type { DepotBranch, EnemyType, Point, TerrainObject, TowerType } from '../core/types';
import { streams } from '../core/rng';
import { key } from '../core/util';
import { spawnEnemy } from '../enemies/spawn';
import { newHeli } from '../sim/heli';
import { TOWERS } from '../towers';
import { growRoad, roadPos } from '../world/road';

export type Level = 'reach' | 'power' | 'speed';
export interface TowerItem extends Point {
  type: TowerType;
  up: Record<Level, number>;
  /** Degrees; null: at the nearest enemy, or the road. */
  aim: number | null;
}
export interface EnemyItem {
  type: EnemyType;
  /** Cells along the road from the house. */
  at: number;
  /** 0..1 */
  health: number;
  frost: boolean;
}
export interface View extends Point {
  rise: number;
  turn: number;
  lens: number;
  span: number;
}
export interface Doc {
  /** Picks the house's plan and colours, and the land. */
  seed: number;
  land: boolean;
  /** From the house (0, 0) out, cell by cell. */
  road: Point[];
  house: { on: boolean; health: number; fly: boolean; up: Record<DepotBranch, number> };
  towers: TowerItem[];
  enemies: EnemyItem[];
  /** Towers firing at what they aim at. */
  shots: boolean;
  /** The dots of the build spots, as in edit mode. */
  dots: boolean;
  /** Which picture is being made, and each one's own camera. */
  format: string;
  views: Record<string, View>;
}

/** Cells in straight legs: 'R3 U5' is three to the right, then five up. */
function legs(path: string): Point[] {
  const at = { x: 0, y: 0 };
  const out = [{ ...at }];
  for (const [, way, n] of path.matchAll(/([RLUD])(\d+)/g))
    for (let i = 0; i < +n; i++) {
      at.x += way === 'R' ? 1 : way === 'L' ? -1 : 0;
      at.y += way === 'D' ? 1 : way === 'U' ? -1 : 0;
      out.push({ ...at });
    }
  return out;
}
const tower = (type: TowerType, x: number, y: number, power = 0, reach = 0): TowerItem => ({ type, x, y, up: { reach, power, speed: 0 }, aim: null });
const foe = (type: EnemyType, at: number, health = 1): EnemyItem => ({ type, at, health, frost: false });
const NONE: Partial<Record<Level, number>> = { reach: 0, power: 0, speed: 0 };
const START: View = { x: 0, y: -4, rise: 48, turn: 0, lens: 33, span: 13 };
const EMPTY: Doc = {
  seed: 7, land: false, road: legs('U6 R4 U6'), house: { on: true, health: 1, fly: false, up: { walls: 0, guard: 0, field: 0, heli: 0 } },
  towers: [], enemies: [], shots: false, dots: false, format: 'iphone', views: { iphone: START },
};

/** Scenes to start from. `icon` is the app's own icon, as it is published. */
export const STARTERS: Record<'icon' | 'battle' | 'empty', { name: string; doc: Doc }> = {
  icon: {
    name: 'App icon',
    doc: {
      ...EMPTY, format: 'icon', road: legs('R20 U20'), house: { ...EMPTY.house, on: false }, towers: [{ ...tower('gun', 19, 1), aim: -60 }],
      views: { icon: { x: 19.08, y: 0.68, rise: 35, turn: -40, lens: 45, span: 1.8 } },
    },
  },
  battle: {
    name: 'Battle',
    doc: {
      ...EMPTY, road: legs('U5 R4 U5 L7 U6 R9 U25'), shots: true,
      house: { on: true, health: 1, fly: true, up: { walls: 3, guard: 2, field: 0, heli: 2 } },
      towers: [tower('gun', 2, -4, 2), tower('frost', 5, -7, 1), tower('long', 2, -8, 3), tower('pulse', -1, -9, 1), tower('gun', -4, -12, 1), tower('healer', 0, -12), tower('gun', 3, -14, 3)],
      enemies: [foe('grunt', 11), foe('fast', 13), foe('tank', 16, 0.6), foe('grunt', 18.2), foe('swarm', 20), foe('swarm', 20.6), foe('swarm', 21.2), foe('armor', 24), foe('boss', 27.5), foe('mend', 30), foe('split', 32), foe('gunner', 34)],
      views: {
        iphone: { x: 1.1, y: -5.6, rise: 40, turn: -20, lens: 34, span: 7.6 }, ipad: { x: 0.9, y: -6, rise: 40, turn: -20, lens: 40, span: 11.5 },
        header: { x: 1.2, y: -6.2, rise: 36, turn: -62, lens: 26, span: 9.5 }, promo: { x: 1.4, y: -5.6, rise: 36, turn: -50, lens: 36, span: 9.5 },
      },
    },
  },
  empty: { name: 'Empty', doc: EMPTY },
};

export const viewOf = (d: Doc): View => d.views[d.format] ?? Object.values(d.views)[0] ?? START;

/** Taken from another device or an older studio: what is missing gets its usual value; null if it is no scene. */
export function readDoc(text: string | null): Doc | null {
  try {
    const d = JSON.parse(text ?? '') as Doc;
    if (!Array.isArray(d.road) || d.road.length < 2 || !Array.isArray(d.towers) || !Array.isArray(d.enemies)) return null;
    return {
      ...EMPTY, ...d, house: { ...EMPTY.house, ...d.house, up: { ...EMPTY.house.up, ...d.house?.up } },
      towers: d.towers.filter((t) => t.type in TOWERS && t.type !== 'gate').map((t) => ({ ...t, up: { ...NONE, ...t.up } })),
    };
  } catch {
    return null;
  }
}

/** Land where there is none. */
class Bare extends Map<string, TerrainObject | null> {
  override get(): null {
    return null;
  }
}

const OLD = 100; // seconds: everything put on the map has long finished popping up
let put: { seed: number; land: boolean; way: string } | null = null;

/** Puts the scene on the map. The house is picked anew only when something about it changes. */
export function apply(d: Doc): void {
  const way = key(d.road[1].x, d.road[1].y);
  if (!put || put.seed !== d.seed || put.land !== d.land || put.way !== way) {
    resetState(d.seed);
    S.clock = S.time = OLD;
    if (!d.land) S.terrain.regions = new Bare();
    put = { seed: d.seed, land: d.land, way };
  }
  S.road = d.road.map((p) => ({ ...p }));
  S.roadSet = new Set(S.road.map((p) => key(p.x, p.y)));
  S.drawnLength = roadLength();

  const { on, health, fly, up } = d.house;
  const depot = S.depot;
  depot.upgrades = on ? { ...up } : { walls: 0, guard: 0, field: 0, heli: 0 };
  S.maxLives = LIVES;
  S.lives = health * LIVES;
  S.wall = S.wallMax = depot.upgrades.walls * WALL_PER_LEVEL;

  S.enemies = [];
  for (const e of d.enemies) {
    const o = spawnEnemy(e.type, e.health, Math.min(e.at, roadLength()), 10);
    o.maxHp = 1;
    o.slow = e.frost ? 1 : 0;
  }
  /** The way from (x, y) to the nearest enemy, else to the road. */
  const toward = (x: number, y: number): { angle: number; enemy: (typeof S.enemies)[number] | null } => {
    const near = <T extends Point>(all: T[]) => all.reduce<T | null>((a, b) => (a && Math.hypot(a.x - x, a.y - y) <= Math.hypot(b.x - x, b.y - y) ? a : b), null);
    const enemy = near(S.enemies);
    const at = enemy ?? near(S.road.slice(1))!;
    return { angle: Math.atan2(at.y - y, at.x - x), enemy };
  };
  depot.angle = toward(0, 0).angle;

  S.bullets = [];
  // the same towers stay the same objects, so an upgrade grows its new floor as in the game
  S.towers = d.towers.map((t, i) => {
    const old = S.towers[i];
    const same = old?.type === t.type && old.x === t.x && old.y === t.y;
    const to = toward(t.x, t.y);
    const angle = t.aim === null ? to.angle : (t.aim * Math.PI) / 180;
    const now = {
      kind: 'tower' as const, type: t.type, x: t.x, y: t.y, cooldown: 0, cooldownMax: 1, kick: 0, spent: 0, job: null, jam: 0,
      level: 1 + t.up.reach + t.up.power + t.up.speed, upgrades: { ...t.up, armor: 0, guns: 0 }, angle, born: same ? old.born : S.clock, hp: TOWER_HP, maxHp: TOWER_HP,
    };
    const def = TOWERS[t.type];
    if (d.shots && def.turret && t.aim === null && to.enemy) {
      const far = Math.hypot(to.enemy.x - t.x, to.enemy.y - t.y);
      const along = (k: number) => ({ x: t.x + Math.cos(angle) * k, y: t.y + Math.sin(angle) * k });
      const [a, b] = [along(far * 0.55 - 0.3), along(far * 0.55)];
      if (far > 0.9) S.bullets.push({ x: b.x, y: b.y, px: a.x, py: a.y, speed: 0, color: def.color, done: false, target: to.enemy, damage: 0 });
    }
    return same ? Object.assign(old, now) : now;
  });
  S.towerAt = new Map(S.towers.map((t) => [key(t.x, t.y), t]));

  S.heli = depot.upgrades.heli ? newHeli() : null;
  if (S.heli && fly) {
    const p = roadPos(Math.min(roadLength(), 6));
    Object.assign(S.heli, { state: 'out', alt: 1, x: p.x, y: p.y, angle: toward(p.x, p.y).angle });
  }

  S.buildSpots = {
    extra: new Set(), ok: () => true, add() {}, delete() {},
    has: (k: string) => !S.roadSet.has(k) && !S.towerAt.has(k) && !(on && atHouse(k)),
  };
}

const atHouse = (k: string): boolean => {
  const [x, y] = k.split(',').map(Number);
  return Math.abs(x) <= 1 && Math.abs(y) <= 1;
};
/** May a tower stand here? */
export const free = (d: Doc, x: number, y: number): boolean =>
  !d.road.some((p) => p.x === x && p.y === y) && !d.towers.some((t) => t.x === x && t.y === y) && !(d.house.on && atHouse(key(x, y)));

/** The road drawn on toward a cell, one cell at a time, as far as it can go. A cell it already runs through: cut back to there. */
export function drawRoad(d: Doc, to: Point, cut: boolean): Point[] {
  const at = d.road.findIndex((p) => p.x === to.x && p.y === to.y);
  if (at >= 0) return at >= 1 && (cut || at >= d.road.length - 4) ? d.road.slice(0, at + 1) : d.road;
  const road = [...d.road];
  for (let guard = 0; guard < 200; guard++) {
    const tip = road.at(-1)!;
    const [dx, dy] = [to.x - tip.x, to.y - tip.y];
    if (!dx && !dy) break;
    const steps = [{ x: tip.x + Math.sign(dx), y: tip.y }, { x: tip.x, y: tip.y + Math.sign(dy) }];
    if (Math.abs(dy) > Math.abs(dx)) steps.reverse();
    const next = steps.find((p) => (p.x !== tip.x || p.y !== tip.y) && !road.some((q) => q.x === p.x && q.y === p.y) && !d.towers.some((t) => t.x === p.x && t.y === p.y));
    if (!next) break;
    road.push(next);
  }
  return road;
}

/** The road `n` cells longer, the way the game grows it. */
export function longer(d: Doc, n: number): Point[] {
  apply(d);
  S.rng = streams(Math.floor(Math.random() * 1e9));
  growRoad(n);
  return S.road.map((p) => ({ ...p }));
}

/** How far from the point looked at anything stands that throws a shadow. */
export function reachOf(d: Doc, v: View): number {
  if (d.land) return 30;
  const all: Point[] = [...S.towers, ...S.enemies, ...(d.house.on ? [{ x: 3, y: 3 }, { x: -3, y: -3 }, { x: 3, y: -3 }, { x: -3, y: 3 }] : []), ...(S.heli ? [S.heli] : [])];
  const most = all.reduce((m, p) => Math.max(m, Math.hypot(p.x - v.x, p.y - v.y)), 2);
  return Math.min(30, Math.ceil(most + 2));
}
