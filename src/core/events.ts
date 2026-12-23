// The simulation never touches the DOM (or audio): it emits events and the UI and audio listen.
import type { EnemyType, TowerType } from './types';

interface GameEvents {
  /** Something the HUD shows changed (coins, lives, wave…). */
  changed: [];
  banner: [title: string, sub?: string];
  /** `danger`: share of lives lost, 0 (full) to 1 (none left). */
  depotHit: [danger: number];
  /** Repeats while lives are low; faster and higher as `danger` rises. */
  alarm: [danger: number];
  gameOver: [];

  // moments worth a sound (src/audio)
  /** A tower (or the depot's guard gun) fired or pulsed. */
  fire: [shooter: TowerType | 'guard' | 'heli'];
  kill: [type: EnemyType];
  /** A gunner's shot jammed a tower. */
  jammed: [];
  /** A tower or the house lost health: where (world centre and radius), how much, and which one. */
  hurt: [x: number, y: number, r: number, amount: number, who: object];
  /** A tower was shot down to 0 health. */
  towerBroken: [];
  placed: [];
  /** A tower type was bought: it can be built from now on. */
  unlocked: [];
  removed: [];
  upgradeDone: [];
  /** The house was healed. */
  healed: [];
  /** A wave's purse paid `coins` as damage landed on an enemy at (x, y) (sim/purse.ts). */
  earned: [x: number, y: number, coins: number];
  /** A wave was cleared (coins paid, road grown). */
  goal: [];
  waveStart: [];
  roadGrew: [];
  /** A digger dug one more cell. */
  dug: [];
  tunnelOpen: [];
  /** An enemy ran into a gate. */
  gateHit: [];
  /** A missile from the house landed. */
  boom: [];
  /** The helicopter lifted off. */
  heliUp: [];
  /** The house set off a sonic bomb. */
  sonic: [];
}

type Listener<K extends keyof GameEvents> = (...args: GameEvents[K]) => void;
const listeners = new Map<keyof GameEvents, ((...args: never[]) => void)[]>();

/** Listens to `name`; returns the unsubscribe (React components let go when they unmount). */
export function on<K extends keyof GameEvents>(name: K, fn: Listener<K>): () => void {
  if (!listeners.has(name)) listeners.set(name, []);
  const list = listeners.get(name)!;
  list.push(fn as (...args: never[]) => void);
  return () => {
    const i = list.indexOf(fn as (...args: never[]) => void);
    if (i >= 0) list.splice(i, 1);
  };
}

export function emit<K extends keyof GameEvents>(name: K, ...args: GameEvents[K]): void {
  for (const fn of listeners.get(name) ?? []) (fn as Listener<K>)(...args);
}
