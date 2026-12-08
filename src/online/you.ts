// The signed-in "You" view in the account sheet: best road and rank, a few stat tiles, and the last runs as bars.
import { TOWERS } from '../towers';
import type { TowerType } from '../core/types';
import { setCount } from '../ui/counter';
import { $, escapeHtml } from '../ui/dom';
import { history } from '../core/history';
import { fetchMine, online, type MyRun } from './client';

const DAY = 864e5;
const dayOf = (iso: string): number => {
  const d = new Date(iso);
  return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / DAY);
};

/** Consecutive days with a run, ending today (or yesterday: the streak is still alive until tonight). */
function streak(runs: MyRun[]): number {
  const days = new Set(runs.map((r) => dayOf(r.at)));
  let d = dayOf(new Date().toISOString());
  if (!days.has(d)) d--;
  let n = 0;
  while (days.has(d--)) n++;
  return n;
}

/** Whether a signed-in run counts on the board: only runs the server replayed do. */
const board = (r: MyRun): string =>
  !online.user || r.verify === 'ok' ? '' : !r.verify || r.verify === 'pending' ? ' · checking' : ' · not on the board';

const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function ago(iso: string): string {
  const d = dayOf(new Date().toISOString()) - dayOf(iso);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

interface Tile {
  label: string;
  value: number | string;
}

export function tiles(runs: MyRun[], total: number): Tile[] {
  const withStats = runs.filter((r) => r.stats);
  const sum = (f: (r: MyRun) => number): number => withStats.reduce((a, r) => a + f(r), 0);
  const placed: Partial<Record<TowerType, number>> = {};
  for (const r of withStats) for (const [t, n] of Object.entries(r.stats!.placed)) placed[t as TowerType] = (placed[t as TowerType] ?? 0) + (n ?? 0);
  const fav = (Object.entries(placed) as [TowerType, number][]).sort((a, b) => b[1] - a[1])[0];
  const longest = Math.max(0, ...withStats.map((r) => r.stats!.secs));
  return [
    { label: 'runs', value: total },
    { label: 'average road', value: runs.length ? Math.round(runs.reduce((a, r) => a + r.road, 0) / runs.length) : 0 },
    { label: 'best wave', value: Math.max(0, ...runs.map((r) => r.wave)) },
    { label: 'day streak', value: streak(runs) },
    { label: 'kills', value: withStats.length ? sum((r) => r.stats!.kills) : '–' },
    { label: 'clean waves', value: withStats.length ? sum((r) => r.stats!.clean) : '–' },
    { label: 'longest run', value: longest ? clock(longest) : '–' },
    { label: 'favourite', value: fav ? TOWERS[fav[0]].name : '–' },
  ];
}

function bars(runs: MyRun[]): void {
  const last = runs.slice(0, 10).reverse(); // oldest to newest, left to right
  const max = Math.max(1, ...last.map((r) => r.road));
  const best = Math.max(...last.map((r) => r.road));
  $('youBars').innerHTML = last
    .map((r, i) => `<button class="bar${r.road === best ? ' top' : ''}" role="listitem" data-i="${i}" style="height:${Math.max(8, (r.road / max) * 100)}%" aria-label="road ${r.road}, wave ${r.wave}, ${escapeHtml(ago(r.at))}"></button>`)
    .join('');
  $('youBars').onclick = (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest('.bar') as HTMLElement | null;
    if (!b) return;
    const r = last[Number(b.dataset.i)];
    for (const x of $('youBars').children) x.classList.toggle('on', x === b);
    $('youTip').textContent = `road ${r.road} · wave ${r.wave} · ${ago(r.at)}${board(r)}`;
  };
}

let seq = 0;
/** Fills the You view, for guests from this device's history too; shows the best road at once and the rest when it arrives. */
export async function renderYou(): Promise<void> {
  const mine = ++seq;
  // guests: the best of this device's runs not on an account (not another player's best on a shared device)
  const guestBest = (): number => Math.max(0, ...history.pending().map((r) => r.road));
  setCount($('youRoad'), online.user ? (online.profile?.best_road ?? guestBest()) : guestBest());
  $('youRank').textContent = '';
  const data = await fetchMine();
  if (mine !== seq) return; // a newer render
  $('youMore').hidden = !data.runs.length;
  $('youRank').textContent = data.rank ? `· rank #${data.rank}` : '';
  $('youTiles').innerHTML = tiles(data.runs, data.total)
    .map((t, i) => `<div class="tile"><b id="tile${i}"></b><span class="lbl">${t.label}</span></div>`)
    .join('');
  tiles(data.runs, data.total).forEach((t, i) => (typeof t.value === 'number' ? setCount($('tile' + i), t.value) : ($('tile' + i).textContent = t.value)));
  bars(data.runs);
  $('youTip').textContent = 'last runs · tap a bar';
}
