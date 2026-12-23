import type {
  BuildSpots,
  Bullet,
  Depot,
  Effect,
  Enemy,
  EnemyType,
  Heli,
  Point,
  TerrainObject,
  TerrainSample,
  TerrainKind,
  Tower,
  TowerType,
  Tunnel,
} from "./types";
import { FIRST_BREAK, LIVES, START_COINS } from "../config/balance";
import { key } from "./util";
import { pickSeed, streams } from "./rng";
import type { Action } from "../sim/log";
import { DEFAULT_TUNE, type Tune } from "./tune";

export interface State {
  phase: "play" | "over";
  time: number;
  /** Like `time`, but keeps running while paused or in a menu: build animations (pop-ins) use it. */
  clock: number;
  paused: boolean;
  /** Simulation steps per frame: 1 normal, 2 fast. */
  speed: number;
  devUsed: boolean; // runs that used the dev menu are not posted
  /** Simulation steps done (each `STEP` s). Player actions are logged against it. */
  tick: number;
  /** Every player action that changed the game, in order: with the seed, it replays the run exactly. */
  log: Action[];
  /** Counted for the account's stats; posted with the run. */
  stats: RunStats;
  /** The live tuning this run plays under (core/tune.ts); kept with the run so the verifier replays it. */
  tune: Tune;

  /** The road from the depot (index 0) to the enemy entry (last index). */
  road: Point[];
  roadSet: Set<string>;
  /** How much of the road is drawn; new road animates out before enemies use it. */
  drawnLength: number;

  towers: Tower[];
  /** Tower types bought this run (towers/unlocks.ts). */
  unlocked: Set<TowerType>;
  towerAt: Map<string, Tower>;
  depot: Depot;
  buildSpots: BuildSpots;
  coins: number;

  enemies: Enemy[];
  bullets: Bullet[];
  effects: Effect[];
  spawnTimer: number;
  queue: EnemyType[]; // enemies due next (swarm followers, bosses, newcomers)
  seen: Set<EnemyType>;

  lives: number;
  maxLives: number;
  depotHit: number; // 1 on a hit, decays (shake)
  /** The house's wall: points left and its full strength (0 until Walls is bought). */
  wall: number;
  wallMax: number;
  alarmTimer: number; // seconds to the next alarm while lives are low

  /** The current wave's number, or the last one's during a break (0 before the first). */
  wave: number;
  waveState: "break" | "wave";
  /** Seconds left before the next wave starts by itself (counts once the last wave is all on the road). */
  breakLeft: number;
  /** Length of the countdown now running (for the time button's clock); 0 while a wave is still spawning. */
  breakTotal: number;
  /** Most enemies this wave had left at once: the progress ring counts down from it. */
  wavePeak: number;
  tier: number; // waves cleared: enemies grow stronger and new types join with it
  /** The coming wave, rolled ahead (when a break starts, or when a wave is sent on top of a running one). */
  next: WavePlan;
  /** Enemies still to spawn, in order; waves sent early queue up behind the running one. */
  plan: PlanEntry[];
  /** Tier and HP factor of the wave now spawning (each wave spawns at its own strength; breathers are softer). */
  spawnTier: number;
  waveHp: number;
  /** The wave now spawning: each enemy remembers it, so damage to it pays into that wave's purse. */
  spawnWave: number;
  /** One per wave on the road: its coins are paid out as its enemies' health comes off (sim/purse.ts). */
  purses: Purse[];
  /** Coins put into the house's missiles and into the damage towers (Dot, Long, Pulse), and the enemy health each
   *  took off: the verifier reads it after a replay, so the tuner can keep a missile coin worth about a tower coin. */
  worth: Record<Arm, { coins: number; damage: number }>;
  /** Heals used this run: each one costs a coin more. */
  heals: number;
  /** Tunnels finished this run (rebuilds count): each one is stronger than the last. */
  /** The wave whose diggers started the last new tunnel: at most one new tunnel per wave (rebuilds don't count). */
  digWave: number;
  /** A sonic bomb's shockwave on its way out from the house (`t` s in, out to `reach` cells), or null. */
  shock: { t: number; reach: number } | null;
  /** The house's helicopter, once a Helipad is built (sim/heli.ts). */
  heli: Heli | null;

  tunnels: Tunnel[];
  tunnelCells: Set<string>;
  activeDig: Tunnel | null;
  digRetryAt: number;

  seed: number;
  rng: ReturnType<typeof streams>;
  terrain: {
    raw: Map<string, TerrainSample>;
    cells: Map<string, TerrainKind | 0>;
    regions: Map<string, TerrainObject | null>;
  };
}

/** The two arms whose worth per coin is compared (`S.worth`). */
export type Arm = "missiles" | "towers";

/** What a run did, for the account's stats. */
export interface RunStats {
  kills: number;
  /** Towers placed, by type. */
  placed: Partial<Record<TowerType, number>>;
  /** Waves cleared with nothing reaching the house. */
  clean: number;
  /** Seconds survived (`S.time`), set at game over. */
  secs: number;
}

/** One enemy still to spawn, and which wave it belongs to. */
/** A wave's coins, paid as its health comes off: `paid` = floor(`coins` × `removed` / `total`), at most `coins`. */
export interface Purse {
  wave: number;
  coins: number;
  /** The wave's health at launch (every planned enemy and the followers it brings). */
  total: number;
  removed: number;
  paid: number;
  /** Something of this wave reached the house (a clean wave pays a bonus). */
  leaked: boolean;
  /** Coins promised for sending this wave early, paid once it is cleared (lost if you fall). */
  premium: number;
}

export interface PlanEntry {
  type: EnemyType;
  wave: number;
  hp: number; // the wave's HP factor
}

/** A wave rolled ahead of time: its enemies in spawn order, and what kind of wave it is. */
export interface WavePlan {
  wave: number;
  kind: "normal" | "rush" | "breather" | "boss";
  theme: EnemyType | null; // a rush is mostly this type
  types: EnemyType[];
}

/** The live game state. Reassigned by resetState(); importers see the new value (ES live binding). */
export let S: State;

/** A fresh game; `seed` replays a known run (the verifier), otherwise one is picked. */
export function resetState(seed = pickSeed(), tune: Tune = DEFAULT_TUNE): void {
  S = {
    phase: "play",
    time: 0,
    clock: 0,
    paused: false,
    speed: 1,
    devUsed: false,
    tick: 0,
    log: [],
    stats: { kills: 0, placed: {}, clean: 0, secs: 0 },
    tune: { ...tune },
    road: [{ x: 0, y: 0 }],
    roadSet: new Set([key(0, 0)]),
    drawnLength: 0,
    towers: [],
    unlocked: new Set(),
    towerAt: new Map(),
    depot: {
      kind: "depot",
      x: 0,
      y: 0,
      level: 1,
      spent: 0,
      cooldown: 0,
      born: 0,
      job: null,
      upgrades: { walls: 0, guard: 0, field: 0, heli: 0 },
      angle: -Math.PI / 2,
      kick: 0,
    },
    buildSpots: {
      extra: new Set(),
      ok: () => false,
      has: () => false,
      add() {},
      delete() {},
    },
    coins: START_COINS,
    enemies: [],
    bullets: [],
    effects: [],
    spawnTimer: 0,
    queue: [],
    seen: new Set(["grunt"]),
    lives: LIVES,
    maxLives: LIVES,
    depotHit: 0,
    wall: 0,
    wallMax: 0,
    alarmTimer: 0,
    wave: 0,
    waveState: "break",
    breakLeft: FIRST_BREAK,
    breakTotal: FIRST_BREAK,
    wavePeak: 0,
    tier: 0,
    next: { wave: 0, kind: "normal", theme: null, types: [] },
    plan: [],
    spawnTier: 0,
    waveHp: 1,
    spawnWave: 0,
    purses: [],
    worth: { missiles: { coins: 0, damage: 0 }, towers: { coins: 0, damage: 0 } },
    heals: 0,
    digWave: -1,
    shock: null,
    heli: null,
    tunnels: [],
    tunnelCells: new Set(),
    activeDig: null,
    digRetryAt: 0,
    seed,
    rng: streams(seed),
    terrain: { raw: new Map(), cells: new Map(), regions: new Map() },
  };
}

/** Road length in cells (= score). */
export const roadLength = (): number => S.road.length - 1;
