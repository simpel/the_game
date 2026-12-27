// Over-the-air updates (the apps only): the website serves the bundle of its own commit (/app/update.json, made by
// tools/appUpdate.ts), and the apps fetch it in the background, so their rules match the verifier's soon after a
// deploy. It takes over at the next start, or on the menu while nobody is touching it; never during a run. The native
// side checks the signature, and goes back to the bundle from the store if a new one doesn't get to its first frame
// (capacitor.config.ts, readyTimeout), never to try that one again.
import { App } from '@capacitor/app';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import type { Updates } from './device';
import { apiUrl } from './env';
import { UPDATE_KEY } from './updateKey';

/** /app/update.json, and /bundle.json inside each bundle (its `bundle` and `sim`). */
export interface UpdateInfo {
  /** A hash of the bundle's files: the same files are the same bundle, whatever was deployed. */
  bundle: string;
  /** The rules it plays by (sim/version.ts). */
  sim: string;
  /** The oldest store build it runs on (minNative.ts). */
  minNative: number;
  checksum: string;
  signature: string;
}

const EVERY_MS = 10 * 60_000;
const APPLIED = 'updateApplied'; // sessionStorage: lives as long as the app does
const OPEN_AT = 'updateOpenAt';

const listeners = new Set<() => void>();
let checked = -Infinity;
let checking: Promise<void> | null = null;

const say = (state: Updates['state'], sim: string): void => {
  if (updates.state === state && updates.sim === sim) return;
  updates.state = state;
  updates.sim = sim;
  listeners.forEach((f) => f());
};

const ask = async (url: string): Promise<UpdateInfo | null> => {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok || !r.headers.get('Content-Type')?.includes('json')) return null; // no update is served
  return (await r.json()) as UpdateInfo;
};

async function look(): Promise<void> {
  const [here, info] = await Promise.all([ask('/bundle.json'), ask(apiUrl('/app/update.json'))]);
  if (!here || !info || info.bundle === here.bundle || !/^[0-9a-f]{16}$/.test(info.bundle)) return;
  if (sessionStorage.getItem(APPLIED) === info.bundle) return; // tried since the app started: not round and round
  if (parseInt((await App.getInfo()).build, 10) < info.minNative) return say('store', info.sim);
  if ((await LiveUpdate.getBlockedBundles()).bundleIds.includes(info.bundle)) return; // it didn't start here before
  if (!(await LiveUpdate.getDownloadedBundles()).bundleIds.includes(info.bundle)) {
    const { bundle: bundleId, checksum, signature } = info;
    await LiveUpdate.downloadBundle({ artifactType: 'zip', bundleId, url: apiUrl(`/app/${bundleId}.zip`), checksum, signature });
  }
  await LiveUpdate.setNextBundle({ bundleId: info.bundle }); // from the next start on
  next = info.bundle;
  say('ready', info.sim);
}
let next = '';

export const updates: Updates = {
  state: 'none',
  sim: '',
  check(now = false) {
    if (!UPDATE_KEY) return;
    if (!now && performance.now() - checked < EVERY_MS) return;
    checked = performance.now();
    checking ??= look()
      .catch((e) => console.warn('[update]', e)) // offline, or refused: the next check tries again
      .finally(() => void (checking = null));
  },
  apply(path) {
    if (updates.state !== 'ready') return;
    updates.state = 'none'; // once
    sessionStorage.setItem(APPLIED, next);
    sessionStorage.setItem(OPEN_AT, path);
    void LiveUpdate.reload().catch((e) => console.warn('[update]', e));
  },
  openAt() {
    const path = sessionStorage.getItem(OPEN_AT);
    sessionStorage.removeItem(OPEN_AT);
    return path;
  },
  onChange(fn) {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  },
  started: () => void LiveUpdate.ready().catch((e) => console.warn('[update]', e)),
};
