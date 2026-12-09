// The Stats view: your overall rank as the heading (your best score for guests), stat tiles (with where you stand among all players), and
// your last runs' scores as dots, your three best in gold, silver and bronze.
import { towerIcon } from '../ui/tray';
import { TOWERS } from '../towers';
import type { TowerType } from '../core/types';
import { setCount } from '../ui/counter';
import { $, escapeHtml } from '../ui/dom';
import { history } from '../core/history';
import { fetchMine, fetchRanks, online, type MyRun, type Ranks } from './client';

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
  /** Shown as the tower itself (drawn like the tray's) instead of a value. */
  tower?: TowerType;
  /** Which of the player's ranks (my_ranks) goes under it. */
  rank?: Exclude<keyof Ranks, 'players' | 'overall'>;
}

export function tiles(runs: MyRun[], total: number): Tile[] {
  const withStats = runs.filter((r) => r.stats);
  const sum = (f: (r: MyRun) => number): number => withStats.reduce((a, r) => a + f(r), 0);
  const placed: Partial<Record<TowerType, number>> = {};
  for (const r of withStats) for (const [t, n] of Object.entries(r.stats!.placed)) placed[t as TowerType] = (placed[t as TowerType] ?? 0) + (n ?? 0);
  const fav = (Object.entries(placed) as [TowerType, number][]).sort((a, b) => b[1] - a[1])[0];
  const longest = Math.max(0, ...withStats.map((r) => r.stats!.secs));
  return [
    { label: 'runs', value: total, rank: 'runs' },
    { label: 'day streak', value: streak(runs) },
    { label: 'kills', value: withStats.length ? sum((r) => r.stats!.kills) : '–', rank: 'kills' },
    { label: 'clean waves', value: withStats.length ? sum((r) => r.stats!.clean) : '–', rank: 'clean' },
    { label: 'longest run', value: longest ? clock(longest) : '–', rank: 'longest' },
    { label: 'favourite', value: fav ? TOWERS[fav[0]].name : '–', tower: fav?.[0] },
  ];
}

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

const MEDALS = ['#d9a531', '#a9b1ba', '#b87333']; // gold, silver, bronze: your three best runs shown

/** Your last 30 runs' scores (road), oldest left; your three best of them in gold, silver and bronze. Tap a dot. */
function progress(runs: MyRun[]): void {
  const chart = $('youChart');
  const pts = runs.slice(0, 30).reverse();
  const medal = new Map([...pts].sort((a, b) => b.road - a.road).slice(0, 3).map((r, i) => [r, i]));
  const W = Math.max(240, chart.clientWidth || 300);
  const H = 130;
  const pad = 10;
  const top = Math.max(1, ...pts.map((r) => r.road)) * 1.1;
  const x = (i: number): number => (pts.length === 1 ? W / 2 : pad + ((W - 2 * pad) * i) / (pts.length - 1));
  const y = (v: number): number => H - pad - ((H - 2 * pad) * v) / top;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `your last ${pts.length} runs` });
  root.append(svg('line', { x1: pad, x2: W - pad, y1: H - pad, y2: H - pad, stroke: 'var(--edge)', 'stroke-width': 1 }));
  pts.forEach((r, i) => {
    const m = medal.get(r);
    root.append(svg('circle', { cx: x(i), cy: y(r.road), r: m == null ? 3.5 : 6.5 - m * 0.5, fill: m == null ? '#cdc3b2' : MEDALS[m], stroke: 'var(--bg)', 'stroke-width': 1.5 }));
    root.append(svg('circle', { class: 'hit', cx: x(i), cy: y(r.road), r: 12, 'data-i': i }));
  });
  const tip = document.createElement('div');
  tip.className = 'chartTip';
  tip.hidden = true;
  chart.replaceChildren(root, tip);

  // a tooltip over each dot: on hover, and on tap (phones); tapping elsewhere hides it
  const show = (hit: Element | null): void => {
    if (!hit) return void (tip.hidden = true);
    const i = Number(hit.getAttribute('data-i'));
    const r = pts[i];
    const m = medal.get(r);
    tip.textContent = `${m == null ? '' : ['🥇 ', '🥈 ', '🥉 '][m]}score ${r.road} · wave ${r.wave} · ${ago(r.at)}${board(r)}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(Math.max(x(i), 70), W - 70)}px`;
    tip.style.top = `${y(r.road)}px`;
  };
  chart.onpointerover = (e: PointerEvent) => e.pointerType === 'mouse' && show((e.target as Element).closest('circle.hit'));
  chart.onpointerleave = () => (tip.hidden = true);
  chart.onclick = (e: MouseEvent) => show((e.target as Element).closest('circle.hit'));
}

let seq = 0;
/** Fills the You view, for guests from this device's history too; shows the best road at once and the rest when it arrives. */
export async function renderYou(): Promise<void> {
  const mine = ++seq;
  // guests: the best of this device's runs not on an account (not another player's best on a shared device)
  const guestBest = (): number => Math.max(0, ...history.pending().map((r) => r.road));
  const best = online.user ? (online.profile?.best_road ?? guestBest()) : guestBest();
  // the heading: the best score until the ranks arrive (and for guests, who have none)
  const hero = (value: number, label: string, of = ''): void => {
    setCount($('youRoad'), value);
    $('youOf').textContent = of;
    $('youHeroLbl').textContent = label;
  };
  if (!$('youOf').textContent) hero(best, 'your best score'); // a rank already shown stays until the new one comes
  const [data, ranks] = await Promise.all([fetchMine(), fetchRanks().catch(() => null)]);
  if (mine !== seq) return; // a newer render
  $('youMore').hidden = !data.runs.length;
  if (ranks) hero(ranks.overall, 'overall rank', ` of ${ranks.players}`);
  else hero(best, 'your best score');
  // signed in with a rank: the best score moves into a wide tile first, with its leaderboard place
  const bestTile = ranks
    ? `<div class="tile wide"><b id="tileBest"></b><span class="lbl">best score</span>${data.rank ? `<span class="rank">#${data.rank} of ${ranks.players}</span>` : ''}</div>`
    : '';
  $('youTiles').innerHTML = bestTile + tiles(data.runs, data.total)
    .map((t, i) => {
      const r = t.rank && ranks ? `<span class="rank">#${ranks[t.rank]} of ${ranks.players}</span>` : '';
      return `<div class="tile"><b id="tile${i}"></b><span class="lbl">${t.label}</span>${r}</div>`;
    })
    .join('');
  if (ranks) setCount($('tileBest'), best);
  tiles(data.runs, data.total).forEach((t, i) => {
    const el = $('tile' + i);
    if (t.tower) {
      const icon = towerIcon(t.tower); // the tower as it looks on the map, not its name
      icon.setAttribute('role', 'img');
      icon.setAttribute('aria-label', String(t.value));
      el.replaceChildren(icon);
    } else if (typeof t.value === 'number') setCount(el, t.value);
    else el.textContent = t.value;
  });
  if (data.runs.length) progress(data.runs);
}
