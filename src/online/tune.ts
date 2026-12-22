// The live tuning on the client: the live set, fetched at start and kept in storage so offline runs play the
// last set seen. A run takes the set current when it starts (`newGame`); one fetched while the fresh map still
// waits behind the menu joins it at once, since nothing has been played yet.
import { DEFAULT_TUNE, toTune, type Tune } from '../core/tune';
import { S } from '../core/state';
import { store } from '../core/storage';
import { liveTune } from './api';
import { live } from './live';

const KEY = 'tune';

function cached(): Tune {
  try {
    return toTune(JSON.parse(store.getItem(KEY) || 'null')) ?? DEFAULT_TUNE;
  } catch {
    return DEFAULT_TUNE;
  }
}

let current: Tune | null = null;

/** The set a run starting now plays under. */
export const currentTune = (): Tune => (current ??= cached());

/** Fetches the live set; the waiting map picks it up if no step has been played. */
export async function fetchTune(): Promise<void> {
  const fresh = toTune(await liveTune());
  if (!fresh) return;
  current = fresh;
  try {
    store.setItem(KEY, JSON.stringify(fresh));
  } catch {}
  if (live.challenge) return; // a challenge keeps its own
  if (S && S.tick === 0 && !S.log.length) S.tune = { ...fresh };
}
