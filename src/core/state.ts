import type {
  BuildSpots, Bullet, Depot, Effect, Enemy, EnemyType, Offer, Point, Shell, TerrainObject, TerrainSample,
  TerrainKind, Tower, TowerType, Tunnel,
} from './types';
import { key } from './util';

export interface State {
  phase: 'play' | 'over';
  time: number;
  /** Like `time`, but keeps running while paused or in a menu: build animations (pop-ins) use it. */
  clock: number;
  paused: boolean;
  devUsed: boolean; // runs that used the dev menu are not posted

  /** The road from the depot (index 0) to the enemy entry (last index). */
  road: Point[];
  roadSet: Set<string>;
  /** How much of the road is drawn; new road animates out before enemies use it. */
  drawnLength: number;

  towers: Tower[];
  towerAt: Map<string, Tower>;
  depot: Depot;
  buildSpots: BuildSpots;
  inventory: Record<TowerType, number>;
  coins: number;
  mods: { range: number; rate: number }; // global perks

  enemies: Enemy[];
  bullets: Bullet[];
  shells: Shell[];
  effects: Effect[];
  spawnTimer: number;
  queue: EnemyType[]; // enemies due next (swarm followers, bosses)
  seen: Set<EnemyType>;

  lives: number;
  maxLives: number;
  depotHit: number; // 1 on a hit, decays (shake)

  kills: number;
  goal: number;
  goalFrom: number;
  tier: number; // goals reached so far
  offersTaken: number;
  offer: Offer | null;
  pendingOffers: number;

  tunnels: Tunnel[];
  tunnelCells: Set<string>;
  activeDig: Tunnel | null;
  digRetryAt: number;

  seed: number;
  terrain: {
    raw: Map<string, TerrainSample>;
    smooth: Map<string, TerrainSample>;
    cells: Map<string, TerrainKind | 0>;
    regions: Map<string, TerrainObject | null>;
  };
}

/** The live game state. Reassigned by resetState(); importers see the new value (ES live binding). */
export let S: State;

export function resetState(): void {
  S = {
    phase: 'play',
    time: 0,
    clock: 0,
    paused: false,
    devUsed: false,
    road: [{ x: 0, y: 0 }],
    roadSet: new Set([key(0, 0)]),
    drawnLength: 0,
    towers: [],
    towerAt: new Map(),
    depot: {
      kind: 'depot', x: 0, y: 0, level: 1, spent: 0, cooldown: 0, born: 0, job: null,
      upgrades: { walls: 0, guard: 0, field: 0 },
    },
    buildSpots: { extra: new Set(), ok: () => false, has: () => false, add() {}, delete() {} },
    inventory: { gun: 4, burst: 0, frost: 0, long: 0, quake: 0 },
    coins: 0,
    mods: { range: 1, rate: 1 },
    enemies: [],
    bullets: [],
    shells: [],
    effects: [],
    spawnTimer: 2,
    queue: [],
    seen: new Set(['grunt']),
    lives: 10,
    maxLives: 10,
    depotHit: 0,
    kills: 0,
    goal: 10,
    goalFrom: 0,
    tier: 0,
    offersTaken: 0,
    offer: null,
    pendingOffers: 0,
    tunnels: [],
    tunnelCells: new Set(),
    activeDig: null,
    digRetryAt: 0,
    seed: (Math.random() * 1e6) | 0,
    terrain: { raw: new Map(), smooth: new Map(), cells: new Map(), regions: new Map() },
  };
}

/** Road length in cells (= score). */
export const roadLength = (): number => S.road.length - 1;
