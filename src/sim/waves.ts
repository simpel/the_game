// Waves run on a clock, not on kills: once the last enemy of a wave is on the road, a pause counts down (longer
// on a longer road) and the next wave starts, whether or not the one before is beaten. Each wave pays its bonuses
// and grows the road when it is beaten itself. The player can send the next wave early for a premium.
import {
  BOSS_EVERY,
  BREATHER_HP,
  BREATHER_SIZE,
  EARLY_EVERY,
  RUSH_EVERY,
  RUSH_SHARE,
  RUSH_SIZE,
  WAVE_BASE,
  WAVE_GROWTH,
  WAVE_PAUSE_BASE,
  WAVE_PAUSE_MAX,
  WAVE_PAUSE_MIN,
  WAVE_PAUSE_PER_CELL,
} from "../config/balance";
import { emit } from "../core/events";
import { S, roadLength, type WavePlan } from "../core/state";
import type { EnemyType } from "../core/types";
import { ENEMIES } from "../enemies";
import { newcomers, pickType, pool, spawnNext } from "../enemies/spawn";
import { waveCleared } from "./progression";
import { openPurse } from "./purse";

const waveSize = (n: number): number => WAVE_BASE + WAVE_GROWTH * n;

/** Seconds between the last enemy of a wave reaching the road and the next wave: longer road, longer pause. */
export const wavePause = (): number =>
  Math.min(
    WAVE_PAUSE_MAX,
    Math.max(WAVE_PAUSE_MIN, WAVE_PAUSE_BASE + WAVE_PAUSE_PER_CELL * roadLength()),
  );

const isBoss = (n: number): boolean => n > 0 && n % BOSS_EVERY === 0;
const isRush = (n: number): boolean =>
  n % RUSH_EVERY === 0 && !isBoss(n) && n > 1;

/**
 * Rolls wave `n` ahead of time (at its own tier, n − 1), on the seeded wave stream: newcomers first, then the boss,
 * then the rest. A rush is bigger and mostly one type the player already knows; the wave after a rush or a boss
 * is a breather, so pressure comes in peaks with room to recover.
 */
export function planWave(n: number): WavePlan {
  const kind: WavePlan["kind"] = isBoss(n)
    ? "boss"
    : isRush(n)
      ? "rush"
      : isRush(n - 1) || isBoss(n - 1)
        ? "breather"
        : "normal";
  const tier = n - 1;
  const from = pool(tier);
  const known = from.filter(
    ([t]) => t !== "grunt" && ENEMIES[t].intro!.tier < tier,
  );
  const theme: EnemyType | null =
    kind === "rush" && known.length
      ? known[Math.floor(S.rng.waves() * known.length)][0]
      : null;
  const size = Math.round(
    waveSize(n) *
      (kind === "rush" ? RUSH_SIZE : kind === "breather" ? BREATHER_SIZE : 1),
  );
  const types: EnemyType[] = [...newcomers(tier)];
  if (kind === "boss") types.push("boss");
  for (let i = 0; i < size; i++)
    types.push(theme && S.rng.waves() < RUSH_SHARE ? theme : pickType(from));
  return { wave: n, kind, theme, types };
}

/** Enemies still to beat, across every wave on the road: unspawned, queued and on the map. */
export const enemiesLeft = (): number =>
  S.plan.length + S.queue.length + S.enemies.length;

/** "armored — shrug off small hits" → "armored". */
const shortName = (t: EnemyType): string =>
  (ENEMIES[t].name ?? t).split(" —")[0];

/** How each kind of wave is announced. */
function waveLabel(p: WavePlan): string {
  if (p.kind === "boss") return "boss wave";
  if (p.kind === "rush") return `${p.theme ? shortName(p.theme) : "big"} rush`;
  if (p.kind === "breather") return "breather";
  return "";
}

/** Puts the next planned wave on the road, behind whatever is still spawning. Returns its number. */
function launchNext(note: string): number {
  const p = S.next.wave === S.wave + 1 ? S.next : planWave(S.wave + 1);
  const fresh = !S.plan.length && !S.queue.length; // nothing spawning: the first one comes at once
  S.wave = p.wave;
  S.waveState = "wave";
  const hp = p.kind === "breather" ? BREATHER_HP : 1;
  const entries = p.types.map((type) => ({ type, wave: p.wave, hp }));
  S.plan.push(...entries);
  openPurse(p.wave, entries); // its coins come as its health comes off
  if (fresh) S.spawnTimer = 0;
  S.breakTotal = 0; // the countdown to the one after starts once this one is all on the road
  S.next = planWave(S.wave + 1); // roll the one after now, so sending again stays possible
  S.wavePeak = enemiesLeft();
  const names = newcomers(p.wave - 1)
    .map((t) => ENEMIES[t].name)
    .filter(Boolean);
  emit(
    "banner",
    `Wave ${S.wave}`,
    [note, waveLabel(p), names.length ? `new: ${names.join(", ")}` : ""]
      .filter(Boolean)
      .join(" · "),
  );
  emit("waveStart");
  emit("changed");
  return p.wave;
}

/** The countdown ran out: the next wave starts by itself (the dev menu calls this too). */
export function startWave(): void {
  if (S.phase !== "play") return;
  launchNext("");
}

/** Is everything still spawning on the road? Then the countdown to the next wave runs. */
const allOut = (): boolean => !S.plan.length && !S.queue.length;

/**
 * Coins promised for sending the next wave now: one per EARLY_EVERY seconds of countdown skipped (the whole
 * pause while the last wave is still coming out).
 */
export const sendPremium = (): number => {
  if (S.phase !== "play") return 0;
  const left = S.breakTotal > 0 ? S.breakLeft : allOut() ? 0 : wavePause();
  return Math.floor(Math.max(0, left) / EARLY_EVERY);
};

/** The player sends the next wave now. Its premium is paid once that wave is beaten. */
export function sendWave(): void {
  if (S.phase !== "play") return;
  const premium = sendPremium();
  const n = launchNext(premium ? `+${premium} if you hold` : "");
  const purse = S.purses.find((q) => q.wave === n);
  if (purse) purse.premium += premium;
}

/** Wave `n` is beaten: nothing of it still to spawn or on the map. */
function waveDone(n: number): boolean {
  if (S.plan.some((p) => p.wave === n)) return false;
  if (S.queue.length && S.spawnWave === n) return false; // its followers are still coming
  return !S.enemies.some((e) => e.wave === n);
}

export function tickWaves(dt: number): void {
  if (S.phase !== "play") return;
  const drawn = S.drawnLength >= roadLength() - 1e-3; // new road draws out before anything comes from its end
  if (!allOut()) {
    if (drawn) {
      S.spawnTimer -= dt;
      if (S.spawnTimer <= 0) {
        S.spawnTimer = spawnNext();
        if (allOut()) S.breakLeft = S.breakTotal = wavePause(); // all on the road: the next one is on its way
        emit("changed");
      }
    }
  } else if (drawn) {
    const before = Math.ceil(S.breakLeft);
    S.breakLeft -= dt;
    if (S.breakLeft <= 0) startWave();
    else if (Math.ceil(S.breakLeft) !== before) emit("changed"); // the countdown on the button
  }
  S.wavePeak = Math.max(S.wavePeak, enemiesLeft()); // swarms add followers as they come
  // beaten waves settle oldest first, so the tier (waves cleared) only ever counts up in order
  while (S.tier < S.wave && waveDone(S.tier + 1)) {
    waveCleared(S.tier + 1);
    if (S.tier === S.wave) S.next = planWave(S.wave + 1); // at the tier now reached (road and types may have changed)
  }
  const state = enemiesLeft() ? "wave" : "break";
  if (state !== S.waveState) {
    S.waveState = state;
    emit("changed");
  }
}
