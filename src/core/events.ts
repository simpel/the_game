// The simulation never touches the DOM (or audio): it emits events and the UI and audio listen.
import type { EnemyType, TowerType } from './types';

interface GameEvents {
  /** Something the HUD shows changed (coins, lives, inventory…). */
  changed: [];
  banner: [title: string, sub?: string];
  depotHit: [];
  gameOver: [];

  // moments worth a sound (src/audio)
  /** A tower (or the depot's guard gun) fired or pulsed. */
  fire: [shooter: TowerType | 'guard'];
  /** A burst shell landed. */
  impact: [];
  kill: [type: EnemyType];
  /** A gunner's shot jammed a tower. */
  jammed: [];
  placed: [];
  removed: [];
  bought: [];
  upgradeDone: [];
  /** A kill goal was reached: an offer is ready. */
  goal: [];
  roadGrew: [];
  /** A digger dug one more cell. */
  dug: [];
  tunnelOpen: [];
  caveIn: [];
}

type Listener<K extends keyof GameEvents> = (...args: GameEvents[K]) => void;
const listeners = new Map<keyof GameEvents, ((...args: never[]) => void)[]>();

export function on<K extends keyof GameEvents>(name: K, fn: Listener<K>): void {
  if (!listeners.has(name)) listeners.set(name, []);
  listeners.get(name)!.push(fn as (...args: never[]) => void);
}

export function emit<K extends keyof GameEvents>(name: K, ...args: GameEvents[K]): void {
  for (const fn of listeners.get(name) ?? []) (fn as Listener<K>)(...args);
}
