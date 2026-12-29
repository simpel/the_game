// The form on /numbers: every number that can change (core/balance.ts), with its value this week and the one to start
// next week with. Saving never touches the live season.
import { useEffect, useState } from 'react';
import { balanceOf, bounds, changes, numberIn, NUMBERS } from '../core/balance';
import { fetchNumbers, saveNumbers, type NumbersPlan } from '../online/numbers';
import { TOWERS } from '../towers';

type N = (typeof NUMBERS)[number];
const id = (n: N): string => `${n.group}.${n.of}.${n.key}`;

const LABEL: Record<string, string> = {
  cost: 'Price', unlock: 'Unlock price', range: 'Range (cells)', rate: 'Shots per second', damage: 'Damage', slow: 'Slow (seconds)',
  hp: 'Health (× the wave’s)', speed: 'Speed (cells/s)', armor: 'Armor',
  upgradeGrowth: 'Price growth per level (×)', reachUp: 'Reach adds (0.16 = 16%)', powerUp: 'Power adds', speedUp: 'Velocity adds',
  healCost: 'Health price', healthUp: 'Health bought', wallPerLevel: 'Wall steps per level', missileDamage: 'Missile damage', missileGrowth: 'Missile growth per level',
  helipadCost: 'Helipad price', heliLaunch: 'Flight price', heliRebuild: 'Rebuild price', heliDamage: 'Helicopter damage', heliRate: 'Helicopter shots per second',
  heliAmmo: 'Helicopter ammo', heliFuel: 'Helicopter fuel (seconds)', heliHp: 'Helicopter health', heliSpeed: 'Helicopter speed (cells/s)',
};
const label = (n: N): string => (n.of === 'healer' && n.key === 'damage' ? 'Heals' : n.group === 'enemies' && n.key === 'damage' ? 'Hits the house for' : LABEL[n.key]);
const title = (n: N): string => (n.group === 'rules' ? 'House and upgrades' : n.group === 'towers' ? TOWERS[n.of as keyof typeof TOWERS].name : n.of[0].toUpperCase() + n.of.slice(1));

const PARTS = [...new Set(NUMBERS.map(title))].map((t) => [t, NUMBERS.filter((n) => title(n) === t)] as const);
const day = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export default function Numbers() {
  const [plan, setPlan] = useState<NumbersPlan | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (): Promise<void> => {
    const p = await fetchNumbers();
    if (!p) return setNote('No live season.');
    setPlan(p);
    setText(Object.fromEntries(NUMBERS.map((n) => [id(n), String(numberIn(p.next ?? p.live, n))])));
  };
  useEffect(() => void load().catch(() => setNote('Couldn’t load the numbers.')), []);
  if (!plan) return <main><p role="status">{note || 'Loading…'}</p></main>;

  const value = (n: N): number => (text[id(n)].trim() === '' ? NaN : Number(text[id(n)].replace(',', '.')));
  const good = (n: N): boolean => {
    const { min, max, whole } = bounds(n);
    const v = value(n);
    return v >= min && v <= max && (!whole || Number.isInteger(v));
  };
  const valid = NUMBERS.every(good);
  const wanted = valid ? balanceOf(value) : null;
  const diff = wanted ? changes(plan.live, wanted) : [];
  const unsaved = !wanted || changes(plan.next ?? plan.live, wanted).length > 0;

  const save = async (drop: boolean): Promise<void> => {
    setBusy(true);
    try {
      await saveNumbers({ data: { balance: drop || !diff.length ? null : wanted } });
      await load();
      setNote(drop || !diff.length ? 'Next week keeps this week’s numbers.' : `Saved. They start on ${day(plan.starts)}.`);
    } catch {
      setNote('Couldn’t save.');
    }
    setBusy(false);
  };

  return (
    <main>
      <h1>Next week’s numbers</h1>
      <p>Week {plan.season} keeps its numbers until it ends, so everyone on its board plays the same game. What you save here starts on {day(plan.starts)} at 00:00 UTC, on the website and in the app.</p>
      <form onSubmit={(e) => (e.preventDefault(), void save(false))}>
        {PARTS.map(([name, list]) => (
          <fieldset key={name}>
            <legend>{name}</legend>
            {list.map((n) => {
              const { min, max } = bounds(n);
              const now = numberIn(plan.live, n);
              const ok = good(n);
              return (
                <label key={id(n)} data-changed={ok && value(n) !== now ? '' : undefined}>
                  <span>
                    {label(n)}
                    <small>{ok ? `now ${now}${now === n.base ? '' : `, normally ${n.base}`}` : `${min} to ${max}${bounds(n).whole ? ', whole' : ''}`}</small>
                  </span>
                  <input inputMode="decimal" value={text[id(n)]} aria-invalid={!ok} onChange={(e) => (setNote(''), setText({ ...text, [id(n)]: e.target.value }))} />
                </label>
              );
            })}
          </fieldset>
        ))}
        <footer>
          <p role="status">{note || (!valid ? 'A number is outside its bounds.' : diff.length ? `${diff.length} ${diff.length === 1 ? 'change' : 'changes'}${unsaved ? ', not saved' : ', saved'}` : 'No changes')}</p>
          {plan.next && <button type="button" disabled={busy} onClick={() => void save(true)}>Drop changes</button>}
          <button className="main" disabled={busy || !valid || !unsaved}>Save for next week</button>
        </footer>
      </form>
    </main>
  );
}
