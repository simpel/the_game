// Replays one run from a JSON file, for debugging a verdict: node dist-verifier/check.mjs run.json
// The file holds the row's fields: { seed, sim, ticks, log, road, wave }, plus `tune` ({ id, coins, hp, hit },
// the run's `tunes` row) for runs played under a set other than the first.
import { readFileSync } from 'node:fs';
import { replay } from './replay';

const file = process.argv[2];
if (!file) {
  console.error('usage: node check.mjs <run.json>');
  process.exit(2);
}
const started = performance.now();
const verdict = replay(JSON.parse(readFileSync(file, 'utf8')));
console.log(JSON.stringify({ ...verdict, ms: Math.round(performance.now() - started) }));
process.exit(verdict.verify === 'ok' ? 0 : 1);
