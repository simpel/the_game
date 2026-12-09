// Dev floater: a round button bottom right that opens a panel with game cheats (coins, health, waves, spawn
// any enemy), the account (sign in as a seeded local player, the sign-in sheet, sign out) and, in dev with a
// local stack, the backend (local ⇄ online). Shown on localhost and for profiles with role 'dev'; the D key
// opens and closes it. A run that used a game cheat is not posted to the leaderboard; account and backend
// actions don't count.
import { emit } from '../core/events';
import { S } from '../core/state';
import type { EnemyType } from '../core/types';
import { ENEMIES } from '../enemies';
import { spawnAtEntry } from '../enemies/spawn';
import { startWave } from '../sim/waves';
import { $ } from './dom';
import { store } from '../core/storage';
import { openAccount } from '../online/account';
import { backend, hasLocal, setBackend } from '../online/backend';
import { online, onUserChange } from '../online/client';

/** The seeded players' local password (supabase/seed.sql); only ever sent to the local stack. */
const LOCAL_PASSWORD = import.meta.env.DEV ? 'road-local' : ''; // dropped from production builds
const SEEDED = '00000000-0000-4000-8000-0000000000'; // + two digits: player 1..24
/** Who to sign in as on the local stack at load: a seeded player's id, or 'guest'. Player 1 (a dev) by default. */
const PICK = 'devLocalUser';

let allowedByProfile = false;
export const setDevRole = (isDev: boolean): void => {
  allowedByProfile = isDev;
  refreshDev();
};
export const devAllowed = (): boolean => allowedByProfile || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

let open = false;
let seeded: { id: string; display_name: string; best_road: number; role: string }[] | null = null;
let note = '';

function cheat(fn: () => void): void {
  if (S.phase !== 'play') return;
  S.devUsed = true;
  fn();
  emit('changed');
}

function spawn(type: EnemyType): void {
  cheat(() => {
    if (type === 'swarm') S.queue.push('swarm', 'swarm', 'swarm');
    spawnAtEntry(type);
  });
}

function button(parent: HTMLElement, label: string, fn: () => void, extra = ''): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = label;
  if (extra) b.className = extra;
  b.onclick = fn;
  parent.appendChild(b);
  return b;
}

function section(panel: HTMLElement, title: string): HTMLElement {
  panel.insertAdjacentHTML('beforeend', `<span class="lbl">${title}</span>`);
  const row = document.createElement('div');
  row.className = 'devRow';
  panel.appendChild(row);
  return row;
}

/** The seeded players on the local stack, best first (fetched once). */
async function loadSeeded(): Promise<void> {
  if (seeded || backend().name !== 'local' || !online.sb) return;
  const { data } = await online.sb.from('profiles').select('id,display_name,best_road,role')
    .gte('id', `${SEEDED}01`).lte('id', `${SEEDED}24`).order('best_road', { ascending: false });
  seeded = (data ?? []) as typeof seeded;
  render();
}

async function signInAs(id: string): Promise<void> {
  if (!online.sb || backend().name !== 'local') return;
  note = 'Signing in…';
  render();
  const email = `player${Number(id.slice(-2))}@example.test`;
  const { error } = await online.sb.auth.signInWithPassword({ email, password: LOCAL_PASSWORD });
  note = error ? `Sign-in failed: ${error.message}` : '';
  if (!error) store.setItem(PICK, id);
  render();
}

/**
 * Local stack only: with no session, sign in as the last player picked (player 1 by default), so every reload
 * and every fresh browser starts signed in. Signing out (here or in the account sheet) stays signed out.
 */
async function autoSignIn(): Promise<void> {
  const sb = online.sb;
  if (!import.meta.env.DEV || backend().name !== 'local' || !sb) return;
  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') store.setItem(PICK, 'guest');
  });
  const pick = store.getItem(PICK) ?? `${SEEDED}01`;
  const { data } = await sb.auth.getSession();
  if (data.session || pick === 'guest') return;
  await signInAs(pick);
}

async function signOut(): Promise<void> {
  if (!online.sb) return;
  await online.sb.auth.signOut();
  note = '';
  render();
}

function render(): void {
  const panel = $('devPanel');
  panel.hidden = !open;
  $('devFab').classList.toggle('on', open);
  if (!open) return;
  panel.innerHTML = '';

  const game = section(panel, 'game');
  button(game, '+10 coins', () => cheat(() => (S.coins += 10)));
  button(game, '+100 coins', () => cheat(() => (S.coins += 100)));
  button(game, '+50 health', () => cheat(() => (S.lives += 50)));
  button(game, 'win wave', () =>
    cheat(() => {
      if (S.waveState === 'break') startWave();
      S.plan = [];
      S.queue = [];
      S.enemies.forEach((e) => (e.hp = 0));
    }),
  );
  button(game, 'clear', () => cheat(() => S.enemies.forEach((e) => (e.hp = 0))));

  const enemies = section(panel, 'spawn');
  for (const def of Object.values(ENEMIES)) {
    if (def.type === 'mini') continue;
    button(enemies, `<i style="background:${def.color}"></i>${def.type}`, () => spawn(def.type));
  }

  const acct = section(panel, 'account');
  if (backend().name === 'local') {
    // local stack: every seeded player in one flat list; a tap signs in as them (or switches)
    if (!seeded) void loadSeeded();
    const list = document.createElement('div');
    list.className = 'devUsers';
    for (const p of seeded ?? []) {
      const me = online.user?.id === p.id;
      const row = button(list, `<span>${esc(p.display_name)}${p.role === 'dev' ? '<em>dev</em>' : ''}</span><b>${p.best_road}</b>`, () => !me && void signInAs(p.id), me ? 'sel' : '');
      row.title = `player${Number(p.id.slice(-2))}@example.test`;
    }
    if (!seeded) list.innerHTML = '<span class="devNote">Loading players…</span>';
    acct.appendChild(list);
    if (online.user && !seeded?.some((p) => p.id === online.user!.id))
      acct.insertAdjacentHTML('beforeend', `<span class="devWho">${esc(online.profile?.display_name ?? online.user.email ?? '')}</span>`);
    if (online.user) button(acct, 'Sign out', () => void signOut());
  } else {
    const who = online.user ? `${online.profile?.display_name ?? online.user.email}${online.profile?.role === 'dev' ? ' · dev' : ''}` : 'guest';
    acct.insertAdjacentHTML('beforeend', `<span class="devWho">${esc(who)}</span>`);
    if (online.user) button(acct, 'Sign out', () => void signOut());
    else button(acct, 'Sign in…', () => openAccount());
  }
  if (note) panel.insertAdjacentHTML('beforeend', `<p class="devNote">${esc(note)}</p>`);

  if (hasLocal) {
    const be = section(panel, 'backend');
    for (const name of ['local', 'online'] as const)
      button(be, name, () => backend().name !== name && setBackend(name), backend().name === name ? 'sel' : '');
  }
}

export function toggleDev(): void {
  if (!open && !devAllowed()) return;
  open = !open;
  render();
}

/** Shows the floater where dev access is allowed, and closes it if access was lost (signed out of a dev profile). */
export function refreshDev(): void {
  const allowed = devAllowed();
  $('dev').hidden = !allowed;
  if (!allowed && open) toggleDev();
}

export function bindDev(): void {
  $('devFab').onclick = toggleDev;
  onUserChange(() => open && render());
  refreshDev();
  void autoSignIn();
}
