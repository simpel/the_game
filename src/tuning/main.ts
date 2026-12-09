// The public tuning page (tuning.html, /tuning): the live tuning sets and how verified runs went under each, read from
// two public Supabase functions (tune_stats, tune_deaths; supabase/migrations/…_live_tuning.sql). No sign-in.
import './tuning.css';
import { createClient } from '@supabase/supabase-js';
import { backend } from '../online/backend';
import { MEDIAN_BAND, MIN_RUNS, TOP_BAND } from '../server/tuner';
import { chart } from './chart';

interface SetRow {
  id: number;
  created_at: string;
  retired_at: string | null;
  coins: number;
  hp: number;
  hit: number;
  reason: string;
  runs: number;
  median_wave: number | null;
  p90_wave: number | null;
  median_road: number | null;
}

const C = { gold: '#d9a531', red: '#e05a47', blue: '#4a90b8', ink: '#3a3a40', green: '#5aa469' };
const $ = (id: string): HTMLElement => document.getElementById(id)!;
const date = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const x2 = (v: number): string => `×${Number(v).toFixed(2)}`;
const one = (v: number | null): string => (v == null ? '–' : (Math.round(v * 10) / 10).toString());

function tiles(live: SetRow): void {
  const tile = (color: string, value: string, label: string): string => `<div class="tile"><b>${value}</b><span><i style="background:${color}"></i>${label}</span></div>`;
  $('tiles').innerHTML = tile(C.gold, x2(live.coins), 'coins per wave') + tile(C.red, x2(live.hp), 'enemy health') + tile(C.blue, x2(live.hit), 'house hits');
  const left = Math.max(0, MIN_RUNS - live.runs);
  $('nowNote').textContent =
    `Set ${live.id}, live since ${date(live.created_at)}. ${live.runs} verified run${live.runs === 1 ? '' : 's'} so far` +
    (left ? `; the tuner judges it after ${left} more.` : `: typical run ends at wave ${one(live.median_wave)}, the best tenth reaches ${one(live.p90_wave)}.`);
}

function changelog(sets: SetRow[]): void {
  $('log').innerHTML = '';
  for (const s of [...sets].reverse()) {
    const li = document.createElement('li');
    li.innerHTML = `<div class="head">Set ${s.id}<span>${date(s.created_at)}${s.retired_at ? '' : ' · live'}</span></div>`;
    const why = document.createElement('div');
    why.className = 'why';
    why.textContent = s.reason || '–';
    const knobs = document.createElement('div');
    knobs.className = 'knobs';
    knobs.textContent = `coins ${x2(s.coins)} · enemy health ${x2(s.hp)} · house hits ${x2(s.hit)} · ${s.runs} runs`;
    li.append(why, knobs);
    $('log').append(li);
  }
}

async function main(): Promise<void> {
  const sb = createClient(backend().url, backend().key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  const { data, error } = await sb.rpc('tune_stats');
  if (error || !data?.length) {
    // keep the cards from sitting blank: each says there is nothing to show yet
    const none = { labels: [], series: [], empty: 'No data yet' };
    for (const id of ['knobs', 'waves', 'deaths']) chart($(id), none);
    $('nowNote').textContent = 'The live numbers show here once the tuning service is up.';
    $('deathsNote').textContent = 'The wave each verified run ended on, under the live set.';
    $('log').innerHTML = '<li><div class="why">No changes yet.</div></li>';
    $('status').textContent = "Couldn't load the stats just now. Try again in a minute.";
    return;
  }
  const sets = (data as SetRow[]).map((s) => ({ ...s, coins: +s.coins, hp: +s.hp, hit: +s.hit, runs: +s.runs }));
  const live = sets.find((s) => !s.retired_at) ?? sets[sets.length - 1];
  const labels = sets.map((s) => `#${s.id}`);

  tiles(live);
  chart($('knobs'), {
    labels,
    series: [
      { name: 'Coins per wave', color: C.gold, values: sets.map((s) => s.coins), step: true },
      { name: 'Enemy health', color: C.red, values: sets.map((s) => s.hp), step: true },
      { name: 'House hits', color: C.blue, values: sets.map((s) => s.hit), step: true },
    ],
    bands: [{ lo: 0.995, hi: 1.005, color: 'rgba(58,58,64,.18)' }],
    yFrom: 0.8,
    yTo: 1.2,
    format: (v) => v.toFixed(2),
  });
  chart($('waves'), {
    labels,
    series: [
      { name: 'Typical run (median)', color: C.ink, values: sets.map((s) => s.median_wave) },
      { name: 'Best tenth (90th percentile)', color: C.green, values: sets.map((s) => s.p90_wave) },
    ],
    bands: [
      { lo: MEDIAN_BAND[0], hi: MEDIAN_BAND[1], color: 'rgba(58,58,64,.08)' },
      { lo: TOP_BAND[0], hi: TOP_BAND[1], color: 'rgba(90,164,105,.12)' },
    ],
    yFrom: 0,
    format: (v) => String(Math.round(v)),
    empty: 'No verified runs yet',
  });

  // the histogram: the live set, or the newest set with runs if it has none yet
  const shown = live.runs ? live : [...sets].reverse().find((s) => s.runs) ?? live;
  const { data: deaths } = await sb.rpc('tune_deaths', { tune: shown.id });
  const rows = (deaths ?? []) as { wave: number; runs: number }[];
  const top = Math.max(10, ...rows.map((r) => r.wave));
  const count = new Map(rows.map((r) => [r.wave, +r.runs]));
  $('deathsNote').textContent = `The wave each verified run ended on, under set ${shown.id}. A tall bar at one wave is a difficulty cliff.`;
  chart($('deaths'), {
    labels: Array.from({ length: top }, (_, i) => String(i + 1)),
    series: [{ name: 'Runs', color: C.gold, values: Array.from({ length: top }, (_, i) => count.get(i + 1) ?? 0), bars: true }],
    yTo: 4,
    format: (v) => String(Math.round(v)),
    empty: 'No verified runs yet',
  });

  changelog(sets);
  $('status').textContent = `Updated ${new Date().toLocaleString()}`;
}

void main();
