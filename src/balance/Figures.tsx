// The tuning page's figures: one box per number the sets move or the runs show, each with its value under the
// live set, the change from the set before and a small trend line. Tapping a box opens it over time as a chart.
import { useEffect, useRef, useState } from 'react';
import { TOWER_ORDER, TOWERS } from '../towers';
import { Chart, type Band } from './Chart';
import type { SetRow } from './data';
import { WORTH_BAND } from '../server/tuner';

export interface Figure {
  key: string;
  name: string;
  /** One line on what the number is, shown in the chart's dialog. */
  about: string;
  color: string;
  get: (s: SetRow) => number | null;
  format: (v: number) => string;
  /** A setting that holds until the next set (drawn in steps). */
  step?: boolean;
  /** Which way is good for the player, for the trend's colour; none for neutral figures. */
  good?: 'up' | 'down';
  bands?: Band[];
}

const x2 = (v: number): string => `×${v.toFixed(2)}`;
const one = (v: number): string => (Math.round(v * 10) / 10).toLocaleString('en-GB');
const whole = (v: number): string => Math.round(v).toLocaleString('en-GB');

export interface Group {
  title: string;
  note: string;
  list: Figure[];
}

/** A player action per run, from the replay logs (data.ts `actions`); null where a season has no logged runs. */
const act = (key: string, name: string, about: string, color: string, good?: 'up' | 'down'): Figure => ({
  key: `act-${key}`, name, about: `${about} Averaged over the season’s verified runs.`, color, format: one, good,
  get: (s) => (s.actions ? (s.actions[key] ?? 0) : null),
});
/** Shown only once some season has it above zero (a branch nobody buys is noise). */
const seen = (sets: SetRow[]) => (f: Figure): boolean => sets.some((s) => (f.get(s) ?? 0) > 0);

export function figures(sets: SetRow[], C: Record<string, string>): Group[] {
  const used = TOWER_ORDER.filter((t) => sets.some((s) => s.placed[t]));
  const any = seen(sets);
  const groups: Group[] = [
    {
      title: 'The numbers', note: 'The four knobs the tuner turns, the same for everyone in a season.',
      list: [
        { key: 'coins', name: 'Coins per wave', about: 'Multiplier on the coins each wave pays. 1 is the hand-tuned game.', color: C.gold, get: (s) => s.coins, format: x2, step: true, good: 'up' },
        { key: 'hp', name: 'Enemy health', about: 'Multiplier on every enemy’s health.', color: C.red, get: (s) => s.hp, format: x2, step: true, good: 'down' },
        { key: 'hit', name: 'House hits', about: 'Multiplier on the health an enemy takes off the house when it gets there.', color: C.blue, get: (s) => s.hit, format: x2, step: true, good: 'down' },
        { key: 'guard', name: 'Missile power', about: 'Multiplier on the damage of the house’s missiles and on what each upgrade adds.', color: C.ink, get: (s) => s.guard, format: x2, step: true, good: 'up' },
      ],
    },
    {
      title: 'Runs', note: 'How far runs get and how long they last.',
      list: [
        { key: 'runs', name: 'Verified runs', about: 'Runs played in each season that replayed to the same road on the server.', color: C.ink, get: (s) => s.runs, format: whole },
        {
          key: 'median', name: 'Typical run', about: 'The wave the median verified run ended on. The band is where the tuner aimed it each season.', color: C.ink,
          get: (s) => s.median_wave, format: one, good: 'up', bands: [{ lo: 0, hi: 0, color: 'rgba(58,58,64,.08)', steps: sets.map((s) => ({ lo: s.target.median[0], hi: s.target.median[1] })) }],
        },
        {
          key: 'p90', name: 'Best tenth', about: 'The wave the best tenth of verified runs reached (90th percentile). The band is the tuner’s aim each season.', color: C.green,
          get: (s) => s.p90_wave, format: one, good: 'up', bands: [{ lo: 0, hi: 0, color: 'rgba(90,164,105,.12)', steps: sets.map((s) => ({ lo: s.target.top[0], hi: s.target.top[1] })) }],
        },
        { key: 'road', name: 'Typical road', about: 'The road length (the score) of the median verified run.', color: C.gold, get: (s) => s.median_road, format: whole, good: 'up' },
        { key: 'kills', name: 'Enemies per run', about: 'Enemies defeated in an average verified run.', color: C.red, get: (s) => s.kills, format: whole, good: 'up' },
        { key: 'minutes', name: 'Minutes per run', about: 'How long an average verified run lasts, in game time.', color: C.blue, get: (s) => s.minutes, format: one },
        ...[act('w', 'Waves sent early', 'Waves called in before their countdown ran out, per run.', C.gold)].filter(any),
      ],
    },
    {
      title: 'Towers', note: 'What players build and upgrade on the road.',
      list: [
        ...used.map((t, i): Figure => ({
          key: `tower-${t}`,
          name: `${TOWERS[t].name}s built`,
          about: `${TOWERS[t].name} towers built in an average verified run (the free starting Dot isn’t counted).`,
          color: [C.green, C.blue, C.gold, C.red, C.ink][i % 5],
          get: (s) => (s.runs ? (s.placed[t] ?? 0) : null),
          format: one,
        })),
        ...[
          act('tower:reach', 'Reach upgrades', 'Tower range upgrades bought, per run.', C.blue),
          act('tower:power', 'Power upgrades', 'Tower damage upgrades bought, per run.', C.red),
          act('tower:speed', 'Velocity upgrades', 'Tower fire-rate upgrades bought, per run.', C.gold),
          act('tower:armor', 'Gate armor', 'Gate armor upgrades bought, per run.', C.ink),
          act('tower:guns', 'Gate guns', 'Gate gun upgrades bought, per run.', C.green),
          act('tower:repair', 'Repairs', 'Towers repaired, per run.', C.green),
          act('s', 'Sold', 'Towers sold, per run.', C.ink),
          act('m', 'Moved', 'Towers moved, per run.', C.ink),
        ].filter(any),
      ],
    },
    {
      title: 'Home base', note: 'What players spend on the house: its upgrades, its health and its last resorts.',
      list: [
        act('house:walls', 'Walls', 'Wall upgrades bought for the house, per run.', C.ink),
        {
          key: 'worth', name: 'Missile coin', about: 'The damage a coin in missiles did, against a coin in towers that shoot (median of runs with missiles). The band is where the tuner wants it.', color: C.red,
          get: (s) => s.missile_worth, format: x2, bands: [{ lo: WORTH_BAND[0], hi: WORTH_BAND[1], color: 'rgba(224,90,71,.12)' }],
        },
        act('house:guard', 'Missiles', 'Missile launcher upgrades bought, per run.', C.red),
        act('house:field', 'Slow zone', 'Slow zone upgrades bought, per run.', C.blue),
        act('house:heli', 'Helipad', 'Helipad upgrades bought, per run.', C.gold),
        act('h', 'Helicopter flights', 'Helicopter launches (and rebuilds after being shot down), per run.', C.gold),
        act('house:health', 'Health bought', 'Health upgrades bought for the house, per run.', C.green),
        act('b', 'Sonic bombs', 'Sonic bombs set off, per run.', C.red),
      ].filter(any),
    },
  ];
  return groups.filter((g) => g.list.length);
}

/** The value under the newest set that has one, and the one before it. */
function lastTwo(sets: SetRow[], f: Figure): [number | null, number | null] {
  const vals = sets.map(f.get).filter((v): v is number => v != null);
  return [vals.at(-1) ?? null, vals.at(-2) ?? null];
}

function Spark({ values, color, step }: { values: (number | null)[]; color: string; step?: boolean }) {
  const pts = values.map((v, i) => [i, v] as const).filter((p): p is readonly [number, number] => p[1] != null);
  if (pts.length < 2) return <svg className="spark" viewBox="0 0 100 28" />;
  const ys = pts.map((p) => p[1]);
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const x = (i: number): number => (i / (values.length - 1)) * 100;
  const y = (v: number): number => 25 - ((v - lo) / span) * 22;
  let d = `M${x(pts[0][0])},${y(pts[0][1])}`;
  for (let k = 1; k < pts.length; k++) d += step ? `H${x(pts[k][0])}V${y(pts[k][1])}` : `L${x(pts[k][0])},${y(pts[k][1])}`;
  return (
    <svg className="spark" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Trend({ now, before, good }: { now: number | null; before: number | null; good?: 'up' | 'down' }) {
  if (now == null || before == null) return <span className="trend">first season</span>;
  const pct = before ? ((now - before) / Math.abs(before)) * 100 : 0;
  if (Math.abs(pct) < 0.5) return <span className="trend">no change</span>;
  const up = pct > 0;
  const tone = !good ? '' : (up === (good === 'up') ? ' good' : ' bad');
  return <span className={`trend${tone}`}>{`${up ? '▲' : '▼'} ${Math.abs(pct).toFixed(pct < 10 && pct > -10 ? 1 : 0)}%`}</span>;
}

export function Figures({ sets, groups }: { sets: SetRow[]; groups: Group[] }) {
  const [open, setOpen] = useState<Figure | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);
  const labels = sets.map((s) => `#${s.id}`);
  return (
    <>
      {groups.map((g) => (
        <div className="figGroup" key={g.title}>
          <h3>{g.title}</h3>
          <p className="note">{g.note}</p>
          <div className="figs">
            {g.list.map((f) => {
              const [now, before] = lastTwo(sets, f);
              return (
                <button type="button" className="fig" key={f.key} onClick={() => setOpen(f)}>
                  <span className="name">
                    <i style={{ background: f.color }} />
                    {f.name}
                  </span>
                  <b>{now == null ? '–' : f.format(now)}</b>
                  <Trend now={now} before={before} good={f.good} />
                  <Spark values={sets.map(f.get)} color={f.color} step={f.step} />
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <dialog
        ref={dialog}
        className="figModal"
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === dialog.current && dialog.current.close()}
      >
        {open && (
          <div className="inner">
            <div className="top">
              <h2>{open.name}</h2>
              <button type="button" className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
                ×
              </button>
            </div>
            <p className="note">{open.about} Each step is one season.</p>
            <Chart
              spec={{
                labels,
                series: [{ name: open.name, color: open.color, values: sets.map(open.get), step: open.step }],
                bands: open.bands,
                yFrom: open.step ? 0.8 : 0,
                yTo: open.step ? 1.2 : undefined,
                format: open.format,
                empty: 'No verified runs yet',
              }}
            />
          </div>
        )}
      </dialog>
    </>
  );
}
