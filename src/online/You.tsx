// The Stats view: your overall rank as the heading (your best score for guests), stat tiles (with where you stand
// among all players), and your last runs' scores as dots, your three best in gold, silver and bronze.
// Guests' runs live on this device, so the view fills in the browser; the heading arrives with the page.
import { useContext, useEffect, useRef, useState } from 'react';
import { TOWERS } from '../towers';
import type { TowerType } from '../core/types';
import { history } from '../core/history';
import { Count } from '../ui/Count';
import { GamesButton } from '../ui/GamesButton';
import { SessionContext, useOnline } from '../ui/hooks';
import { TowerIcon } from '../ui/TowerIcon';
import { fetchMine, fetchRanks, type MyRun, type Ranks } from './client';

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
const board = (r: MyRun, signedIn: boolean): string =>
  !signedIn || r.verify === 'ok' ? '' : !r.verify || r.verify === 'pending' ? ' · checking' : ' · not on the board';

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

function tiles(runs: MyRun[], total: number): Tile[] {
  const withStats = runs.filter((r) => r.stats);
  const sum = (f: (r: MyRun) => number): number => withStats.reduce((a, r) => a + f(r), 0);
  const placed: Partial<Record<TowerType, number>> = {};
  // towers no longer in the game (old runs) don't count
  for (const r of withStats)
    for (const [t, n] of Object.entries(r.stats!.placed)) if (t in TOWERS) placed[t as TowerType] = (placed[t as TowerType] ?? 0) + (n ?? 0);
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

const MEDALS = ['#d9a531', '#a9b1ba', '#b87333']; // gold, silver, bronze: your three best runs shown

/** Your last 30 runs' scores (road), oldest left; your three best of them in gold, silver and bronze. Tap a dot. */
function Progress({ runs, signedIn }: { runs: MyRun[]; signedIn: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(300);
  const [tip, setTip] = useState<number | null>(null);
  useEffect(() => setW(Math.max(240, box.current?.clientWidth || 300)), []);
  const pts = runs.slice(0, 30).reverse();
  const medal = new Map([...pts].sort((a, b) => b.road - a.road).slice(0, 3).map((r, i) => [r, i]));
  const H = 130;
  const pad = 10;
  const top = Math.max(1, ...pts.map((r) => r.road)) * 1.1;
  const x = (i: number): number => (pts.length === 1 ? W / 2 : pad + ((W - 2 * pad) * i) / (pts.length - 1));
  const y = (v: number): number => H - pad - ((H - 2 * pad) * v) / top;
  const shown = tip == null ? null : pts[tip];
  const m = shown ? medal.get(shown) : undefined;
  // a tooltip over each dot: on hover, and on tap (phones)
  return (
    <div id="youChart" ref={box} onPointerLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`your last ${pts.length} runs`}>
        <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="var(--edge)" strokeWidth={1} />
        {pts.map((r, i) => {
          const md = medal.get(r);
          return (
            <g key={i}>
              <circle cx={x(i)} cy={y(r.road)} r={md == null ? 3.5 : 6.5 - md * 0.5} fill={md == null ? '#cdc3b2' : MEDALS[md]} stroke="var(--bg)" strokeWidth={1.5} />
              <circle className="hit" cx={x(i)} cy={y(r.road)} r={12} onPointerOver={(e) => e.pointerType === 'mouse' && setTip(i)} onClick={() => setTip(i)} />
            </g>
          );
        })}
      </svg>
      {shown && (
        <div className="chartTip" style={{ left: Math.min(Math.max(x(tip!), 70), W - 70), top: y(shown.road) }}>
          {`${m == null ? '' : ['🥇 ', '🥈 ', '🥉 '][m]}score ${shown.road} · wave ${shown.wave} · ${ago(shown.at)}${board(shown, signedIn)}`}
        </div>
      )}
    </div>
  );
}

export function YouView() {
  const acct = useOnline();
  const session = useContext(SessionContext);
  const signedIn = !!acct.user;
  // the heading: the best score until the ranks arrive (and for guests, who have none)
  const served = signedIn ? (session.profile?.best_road ?? 0) : 0;
  const [data, setData] = useState<{ runs: MyRun[]; rank: number; total: number; ranks: Ranks | null; best: number } | null>(null);
  useEffect(() => {
    let live = true;
    // guests: the best of this device's runs not on an account (not another player's best on a shared device)
    const guestBest = Math.max(0, ...history.pending().map((r) => r.road));
    const best = acct.user ? (acct.profile?.best_road ?? guestBest) : guestBest;
    void Promise.all([fetchMine(), fetchRanks().catch(() => null)]).then(([mine, ranks]) => live && setData({ ...mine, ranks, best }));
    return () => void (live = false);
  }, [acct.user?.id, acct.profile?.best_road]);
  const best = data?.best ?? served;
  const ranks = data?.ranks ?? null;
  const list = data ? tiles(data.runs, data.total) : [];
  return (
    <div id="you">
      <div id="youBest">
        <span id="youHero">
          <Count id="youRoad" value={ranks ? ranks.overall : best} />
          <small id="youOf">{ranks ? ` of ${ranks.players}` : ''}</small>
        </span>
        <span className="lbl" id="youHeroLbl">
          {ranks ? 'overall rank' : 'your best score'}
        </span>
      </div>
      {data && data.runs.length > 0 && (
        <div id="youMore">
          <div id="youTiles">
            {ranks && (
              <div className="tile wide">
                <b>
                  <Count value={best} />
                </b>
                <span className="lbl">best score</span>
                {data.rank > 0 && <span className="rank">{`#${data.rank} of ${ranks.players}`}</span>}
              </div>
            )}
            {list.map((t) => (
              <div className="tile" key={t.label}>
                <b>{t.tower ? <TowerIcon type={t.tower} label={String(t.value)} /> : typeof t.value === 'number' ? <Count value={t.value} /> : t.value}</b>
                <span className="lbl">{t.label}</span>
                {t.rank && ranks && <span className="rank">{`#${ranks[t.rank]} of ${ranks.players}`}</span>}
              </div>
            ))}
          </div>
          <Progress runs={data.runs} signedIn={signedIn} />
          <GamesButton view="feats" />
        </div>
      )}
    </div>
  );
}
