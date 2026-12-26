// The apps' notifications, on the phone's side: which are on, asking for them (only when the player switches one on,
// never by itself) and keeping the server's copy with the account playing here.
import { useEffect, useSyncExternalStore } from 'react';
import { store } from '../core/storage';
import { device } from '../platform/device';
import { onUserChange, online } from './client';
import { pushWays, removeDevice, saveDevice, type Topics } from './devices';

export interface Push extends Topics {
  /** This phone and the server can: there is something to switch on. */
  can: boolean;
  /** Turned off for the whole app in the phone's settings. */
  blocked: boolean;
}

const KEY = 'push';
const OFF: Topics = { season: false, passed: false };
let state: Push = { ...OFF, can: false, blocked: false };
const NONE = state;
const listeners = new Set<() => void>();
const set = (s: Partial<Push>): void => {
  state = { ...state, ...s };
  listeners.forEach((fn) => fn());
};

interface Saved extends Topics {
  token: string;
}
function saved(): Saved | null {
  try {
    return JSON.parse(store.getItem(KEY) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

/** The account the server has this phone on. */
let savedFor = '';
async function register(topics: Topics): Promise<void> {
  const token = await device.app!.push!.token();
  const id = online.user?.id;
  if (!id) throw new Error('no account yet');
  await saveDevice({ data: { ...topics, token, platform: device.platform, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
  savedFor = id;
  const old = saved()?.token;
  if (old && old !== token) void removeDevice({ data: { token: old } }).catch(() => {});
  store.setItem(KEY, JSON.stringify({ ...topics, token }));
}

/** Switches one on or off; false when the phone says no. The first one on asks the phone for permission. */
export async function setPush(change: Partial<Topics>): Promise<boolean> {
  const push = device.app?.push;
  if (!push) return false;
  const { season, passed } = { season: state.season, passed: state.passed, ...change };
  if (!season && !passed) return forgetPhone().then(() => true);
  if ((await push.permission(true)) !== 'granted') {
    set({ blocked: true });
    return false;
  }
  await register({ season, passed });
  set({ season, passed, blocked: false });
  return true;
}

/** This phone is told nothing more: all switched off, or the player signs out. */
export async function forgetPhone(): Promise<void> {
  const old = saved();
  if (old) await removeDevice({ data: { token: old.token } });
  store.removeItem(KEY);
  savedFor = '';
  set(OFF);
}

/** Again with the account playing now, and the token the phone has now (they change). */
async function refresh(): Promise<void> {
  const on = saved();
  if (!on || !online.user || online.user.id === savedFor) return;
  const blocked = (await device.app!.push!.permission(false)) !== 'granted';
  set({ season: on.season, passed: on.passed, blocked });
  if (!blocked) await register({ season: on.season, passed: on.passed });
}

let asked: Promise<void> | null = null;
/** Can the server send here? Asked again later if it couldn't be reached. */
function askServer(): void {
  if (!device.app?.push || state.can) return;
  asked ??= pushWays()
    .then((ways) => void ((ways as string[]).includes(device.platform) && set({ can: true })), () => {})
    .finally(() => (asked = null));
}

let busy = false;
/** Once, as the app starts. */
export function startPush(): void {
  if (!device.app?.push) return;
  const go = (): void => {
    if (busy) return;
    busy = true;
    void refresh().catch((e) => console.warn('[push]', e)).finally(() => (busy = false)); // offline: at the next start
  };
  const on = saved();
  if (on) set({ season: on.season, passed: on.passed });
  onUserChange(go);
  go();
}

const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function usePush(): Push {
  useEffect(askServer, []);
  return useSyncExternalStore(subscribe, () => state, () => NONE);
}
