// Shared data shapes. Everything the simulation keeps lives in `State` (see core/state.ts).

export interface Point {
  x: number;
  y: number;
}

export type TowerType = 'gun' | 'frost' | 'long' | 'healer' | 'tesla' | 'gate';
export type TowerBranch = 'reach' | 'power' | 'speed' | 'armor' | 'guns';
export type DepotBranch = 'walls' | 'guard' | 'field' | 'heli';
export type Branch = TowerBranch | DepotBranch;

export type EnemyType =
  | 'grunt' | 'fast' | 'swarm' | 'armor' | 'tank' | 'split' | 'mend' | 'mini' | 'boss' | 'gunner' | 'digger';

/** An upgrade in progress: the tower holds fire until `left` reaches 0. */
interface UpgradeJob {
  branch: Branch;
  left: number;
  duration: number;
  rebuild?: boolean; // a torn-down wall (the house's or a gate's) built up again at its level (no new level)
  restored?: number; // a gate's rebuild: steps of health given back so far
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
  /** S.clock when something last ran into it (a gate shudders). */
  hitAt?: number;
}

/**
 * The house's helicopter (its Helipad branch, sim/heli.ts), launched by hand from the pad beside the house: it lifts off, flies up the road (straight at a boss if there is
 * one) and fires until its ammo or fuel runs out, then flies home to rearm. Gunners can shoot it down.
 * `x`, `y` is the ground point under it; it flies `alt` × HELI_HEIGHT above that.
 */
export interface Heli {
  state: 'home' | 'up' | 'out' | 'back' | 'down';
  x: number;
  y: number;
  angle: number;
  /** 0 on the pad … 1 at flying height. */
  alt: number;
  ammo: number;
  /** Seconds of flight left. */
  fuel: number;
  hp: number;
  /** Seconds until it can fly again (rearming after a flight, or being rebuilt after a crash). */
  rearm: number;
  rearmMax: number;
  /** Patrolling: the road distance (cells from the house) it is heading for. */
  along: number;
  cooldown: number;
  kick: number;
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
  /** The guard gun's heading; its shots start on the roof (`gunTop` in world/house.ts). */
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
}

export interface Enemy {
  type: EnemyType;
  /** The wave it came with: damage to it pays into that wave's purse. */
  wave: number;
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
  /** The gate it has run into this frame (reset every frame). */
  atGate?: Tower | null;
  /** A digger at a gate: seconds pounded toward the next step it knocks off. */
  pound?: number;
  /** Turned back by a gate (only diggers force one): walking back out of its tunnel to the road. */
  backing?: boolean;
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
  /** Lightning: a zigzag line (`boltPoints` in render/effects.ts). */
  | { kind: 'bolt'; x1: number; y1: number; x2: number; y2: number; color: string; width: number; t: number; life: number }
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
} & (
  | {
      target: Enemy;
      damage: number;
      /** Whose damage it counts as (`S.worth`); none for the gate's and the helicopter's. */
      from?: 'missiles' | 'towers';
      /** The house's missiles: hurt everything within `splash` of where they land (half as much), and fly in an
       *  arc `peak` cells high at its middle; `flown` counts the ground covered (drawing only). */
      splash?: number;
      arc?: { peak: number; flown: number };
      /** Speed gained per second at full thrust (a missile ends fast)… */
      accel?: number;
      /** …reached once it has warmed up: seconds of warm-up left (thrust grows from nothing meanwhile). */
      warm?: number;
    }
  | { target: Tower; jam: number; damage: number }
  | { target: Heli; heli: true; damage: number }
);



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
