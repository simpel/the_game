// Shared data shapes. Everything the simulation keeps lives in `State` (see core/state.ts).

export interface Point {
  x: number;
  y: number;
}

export type TowerType = 'gun' | 'burst' | 'frost' | 'long' | 'quake';
export type TowerBranch = 'reach' | 'power' | 'speed';
export type DepotBranch = 'walls' | 'guard' | 'field';
export type Branch = TowerBranch | DepotBranch;

export type EnemyType =
  | 'grunt' | 'fast' | 'swarm' | 'armor' | 'tank' | 'split' | 'mend' | 'mini' | 'boss' | 'gunner' | 'digger';

/** An upgrade in progress: the tower holds fire until `left` reaches 0. */
export interface UpgradeJob {
  branch: Branch;
  left: number;
  duration: number;
  rebuild?: boolean; // a torn-down wall built up again at its level (no new level)
}

export interface Tower {
  kind: 'tower';
  type: TowerType;
  x: number;
  y: number;
  cooldown: number;
  cooldownMax: number;
  kick: number; // recoil, 1 right after a shot, decays to 0
  level: number;
  upgrades: Record<TowerBranch, number>;
  spent: number; // coins paid for it, upgrades included (half comes back when removed)
  angle: number;
  born: number; // S.clock when placed / last upgraded (pop-in animation)
  job: UpgradeJob | null;
  jam: number; // seconds left jammed by a gunner
  /** Health: gunners shoot it down; at 0 it is broken (holds fire) until repaired. */
  hp: number;
  maxHp: number;
  /** One-shot towers (quake bombs): seconds left until they go off. */
  fuse?: number;
}

export interface Depot {
  kind: 'depot';
  x: 0;
  y: 0;
  level: number;
  spent: number;
  upgrades: Record<DepotBranch, number>;
  cooldown: number;
  born: number;
  job: UpgradeJob | null;
  /** The guard gun: it stands on the roof, so its shots start up there. `gun` is set by the house's look. */
  gun: Point;
  angle: number;
  kick: number;
}

export type Upgradable = Tower | Depot;

/**
 * A digger tunnel joining road index `entry` (upstream) to road index `exit` (closer to the depot).
 * `points` = [road[entry], ...cells, road[exit]]; the first `dug` cells are open.
 */
export interface Tunnel {
  entry: number;
  exit: number;
  cells: Point[];
  points: Point[];
  dug: number;
  progress: number; // fraction of the next cell dug
  done: boolean;
  born: number;
  lastWorked?: number;
  takenCount: number; // enemies alternate between tunnel and road
  /** Quake wear per cell, 0..1 (missing = 0): a worn cell narrows and slows traffic; at 1 that stretch collapses. */
  wear: number[];
  /** While `rubble`: the gap to re-dig runs from `dug` up to this cell index; past it the tunnel still stands. */
  rebuildTo: number;
  /** Quakes it takes to collapse (each blast does 1 / strength); every tunnel finished makes the next harder. */
  strength: number;
  /** Collapsed into rubble: diggers come to rebuild it (re-dug from the entry, faster than fresh ground). */
  rubble: boolean;
}

export interface Enemy {
  type: EnemyType;
  hp: number;
  maxHp: number;
  /** Position along the road, in cells from the depot (falls as the enemy advances). */
  dist: number;
  tunnel: Tunnel | null;
  tunnelPos: number; // position along tunnel.points while in a tunnel
  remaining: number; // cells left to the depot, whichever way it goes
  speed: number;
  slow: number; // seconds left slowed
  x: number;
  y: number;
  angle: number;
  age: number;
  flash: number;
  armor: number;
  regen: number;
  digging: boolean;
  gone: boolean; // reached the depot (no death effects)
  popped: boolean; // death effects done
  tunnelChoice: Map<Tunnel, boolean>;
  shootCooldown?: number;
  aim?: number;
}

export type Effect =
  | { kind: 'ring'; x: number; y: number; r0: number; r1: number; color: string; t: number; life: number }
  | { kind: 'shard'; x: number; y: number; vx: number; vy: number; rot: number; color: string; size: number; t: number; life: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; color: string; width: number; t: number; life: number }
  | { kind: 'pop'; x: number; y: number; color: string; t: number; life: number };

/** A straight shot. Enemy gunners shoot towers: each hit takes health and jams it a moment. */
export type Bullet = {
  x: number;
  y: number;
  px: number;
  py: number;
  speed: number;
  color: string;
  done: boolean;
} & ({ target: Enemy; damage: number } | { target: Tower; jam: number; damage: number });

/** A lobbed burst shell: lands after `duration` and hurts everything within `area`. */
export interface Shell {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  duration: number;
  damage: number;
  area: number;
  color: string;
  done: boolean;
}


/** Lakes and mountains block the road and building; grass is just greener ground (no effect on play). */
export type TerrainKind = 'lake' | 'mtn' | 'grass';
/** One half-cell terrain sample: kind and level (1..3), or 0 for open ground. */
export type TerrainSample = { kind: TerrainKind; level: number } | 0;
/**
 * A calm terrain shape: a box with its four corners cut at 45° (so at most 8 sides, straight or diagonal).
 * `cut` is how far each corner's cut runs along both sides: top-left, top-right, bottom-right, bottom-left.
 */
export interface Octagon {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  cut: [number, number, number, number];
}
export interface TerrainObject {
  kind: TerrainKind;
  /** One octagon per level (1..3), each inset from the one before; deeper levels may be missing. */
  levels: Octagon[];
  outlines?: Point[][][]; // per level, closed loops (cached)
}

/** Where towers may go. Set-like so drag code can temporarily allow a tower's own cell. */
export interface BuildSpots {
  extra: Set<string>;
  ok(x: number, y: number): boolean;
  has(key: string): boolean;
  add(key: string): void;
  delete(key: string): void;
}
