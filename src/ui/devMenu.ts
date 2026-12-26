// Dev floater: a round button bottom right that opens a panel with game cheats (coins, health, waves, spawn
// any enemy) and the account (in dev: sign in as any seeded player, no email; else the sign-in sheet; sign out). Shown on localhost and for profiles with role 'dev'; the D key
// opens and closes it. A run that used a game cheat is not posted to the leaderboard; account actions don't count. This is its state and actions; the panel is React (game/DevMenu.tsx).
import { emit } from '../core/events';
import { S } from '../core/state';
import type { EnemyType } from '../core/types';
import { spawnAtEntry } from '../enemies/spawn';
import { startWave } from '../sim/waves';
import { store } from '../core/storage';
import { isApp } from '../platform/env';
import { devPlayers, devSignIn } from '../online/api';
import { online, onUserChange, refreshSession, signOut as accountSignOut } from '../online/client';

const SEEDED = '00000000-0000-4000-8000-0000000000'; // + two digits: player 1..24 (prisma/seed.sql)
/** Who to sign in as in dev at load: a seeded player's id, or 'guest'. Player 1 (a dev) by default. */
const PICK = 'devLocalUser';

export interface Seeded {
  id: string;
  display_name: string;
  best_road: number;
  role: string;
}

export const dev = {
  open: false,
  seeded: null as Seeded[] | null,
  note: '',
};
const changed = (): void => emit('changed');

export const devAllowed = (): boolean => online.profile?.role === 'dev' || (!isApp && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)); // the apps' own pages are at localhost too

export function cheat(fn: () => void): void {
  if (S.phase !== 'play') return;
  S.devUsed = true;
  fn();
  changed();
}

export function spawn(type: EnemyType): void {
  cheat(() => {
    if (type === 'swarm') S.queue.push('swarm', 'swarm', 'swarm');
    spawnAtEntry(type);
  });
}

export function winWave(): void {
  cheat(() => {
    if (S.waveState === 'break') startWave();
    S.plan = [];
    S.queue = [];
    S.enemies.forEach((e) => (e.hp = 0));
  });
}

/** The seeded players, best first (fetched once; dev only). */
export async function loadSeeded(): Promise<void> {
  if (dev.seeded || !import.meta.env.DEV) return;
  dev.seeded = (await devPlayers().catch(() => [])) as Seeded[];
  changed();
}

export const seededEmail = (id: string): string => `player${Number(id.slice(-2))}@example.test`;

/** Dev only: signs in as a seeded player, no email. */
export async function signInAs(id: string): Promise<void> {
  if (!import.meta.env.DEV) return;
  dev.note = 'Signing in…';
  changed();
  try {
    await devSignIn({ data: { id } });
    await refreshSession();
    store.setItem(PICK, id);
    dev.note = '';
  } catch (e) {
    dev.note = `Sign-in failed: ${(e as Error).message}`;
  }
  changed();
}

export async function signOut(): Promise<void> {
  await accountSignOut();
  dev.note = '';
  changed();
}

/**
 * Dev only: with no session, sign in as the last player picked (player 1 by default), so every reload and every
 * fresh browser starts signed in. Signing out (here or in the user menu) stays signed out.
 */
export async function autoSignIn(): Promise<void> {
  if (!import.meta.env.DEV) return;
  wasIn = signedIn();
  const pick = store.getItem(PICK) ?? `${SEEDED}01`;
  if (signedIn() || pick === 'guest') return; // a guest account signs in on top of itself (and folds into it)
  await signInAs(pick);
}

export function toggleDev(): void {
  if (!dev.open && !devAllowed()) return;
  dev.open = !dev.open;
  changed();
}

/** Signed in by email (or as a seeded player), not just a guest account. */
const signedIn = (): boolean => !!online.user && !online.user.guest;

// signed out (of a dev profile: the panel closes); in dev, stay signed out (a guest) after reloads
let wasIn = false;
onUserChange(() => {
  if (wasIn && !signedIn() && import.meta.env.DEV) store.setItem(PICK, 'guest');
  wasIn = signedIn();
  if (dev.open && !devAllowed()) dev.open = false;
  changed();
});
