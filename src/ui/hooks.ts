// React's view of the game and the account: components re-render when the sim says `changed` (and read `S`
// directly), or when the signed-in player or their profile changes.
import { createContext, useContext, useSyncExternalStore } from 'react';
import { on } from '../core/events';
import { online, onlineVersion, onUserChange } from '../online/client';
import type { SessionData } from '../online/session';

let tick = 0;
const subs = new Set<() => void>();
let bound = false;
function subscribe(fn: () => void): () => void {
  if (!bound) {
    bound = true;
    on('changed', () => {
      tick++;
      subs.forEach((f) => f());
    });
  }
  subs.add(fn);
  return () => void subs.delete(fn);
}

/** Re-renders the caller on every `changed`; read `S` after calling it. */
export const useGameTick = (): number => useSyncExternalStore(subscribe, () => tick, () => 0);

/** The session the page was rendered with (the root route's loader). */
export const SessionContext = createContext<SessionData>({ user: null, profile: null, best: 0 });

/**
 * The account, kept current: in the browser the live store (`online`), on the server the request's own session
 * (module state there is shared by every request, so it is never written).
 */
export function useOnline(): Pick<typeof online, 'user' | 'profile'> {
  const seed = useContext(SessionContext);
  useSyncExternalStore(onUserChange, onlineVersion, onlineVersion);
  if (typeof window === 'undefined') return { user: seed.user, profile: seed.profile };
  return online;
}
