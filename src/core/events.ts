// The simulation never touches the DOM: it emits events and the UI listens.

interface GameEvents {
  /** Something the HUD shows changed (coins, lives, inventory…). */
  changed: [];
  banner: [title: string, sub?: string];
  depotHit: [];
  gameOver: [];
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
