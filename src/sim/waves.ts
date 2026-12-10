// Waves: a break (build, upgrade) → a wave of enemies → coins and more road → the next break.
// The player can send the next wave any time: in a break or on top of a running wave. It pays a premium once survived.
import {
  BOSS_EVERY,
  BREATHER_HP,
  BREATHER_SIZE,
  EARLY_EVERY,
  RUSH_EVERY,
  RUSH_SHARE,
  RUSH_SIZE,
  WAVE_BASE,
  WAVE_BREAK,
  WAVE_GROWTH,
} from "../config/balance";
import { emit } from "../core/events";
import { S, roadLength, type WavePlan } from "../core/state";
import type { EnemyType } from "../core/types";
import { ENEMIES } from "../enemies";
import { newcomers, pickType, pool, spawnNext } from "../enemies/spawn";
import { stackBonus, wavesCleared } from "./progression";
import { openPurse } from "./purse";

export const waveSize = (n: number): number => WAVE_BASE + WAVE_GROWTH * n;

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
export const shortName = (t: EnemyType): string =>
  (ENEMIES[t].name ?? t).split(" —")[0];

/** How each kind of wave is announced. */
export function waveLabel(p: WavePlan): string {
  if (p.kind === "boss") return "boss wave";
  if (p.kind === "rush") return `${p.theme ? shortName(p.theme) : "big"} rush`;
  if (p.kind === "breather") return "breather";
  return "";
}

/** Puts the next planned wave on the road: after the break, or behind a running wave. */
function launchNext(note: string): void {
  const p = S.next.wave === S.wave + 1 ? S.next : planWave(S.wave + 1);
  const fresh = S.waveState === "break";
  S.wave = p.wave;
  S.waveState = "wave";
  const hp = p.kind === "breather" ? BREATHER_HP : 1;
  const entries = p.types.map((type) => ({ type, wave: p.wave, hp }));
  S.plan.push(...entries);
  openPurse(p.wave, entries); // its coins come as its health comes off
  if (fresh) {
    S.leaked = false;
    S.spawnTimer = 0;
  }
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
}

/** The break ran out: the next wave starts by itself (the dev menu calls this too). */
export function startWave(): void {
  if (S.phase !== "play" || S.waveState !== "break") return;
  launchNext("");
}

/** Coins promised for sending the next wave in a break: one per EARLY_EVERY seconds of break left. */
const breakPremium = (): number =>
  S.phase === "play" && S.waveState === "break"
    ? Math.floor(Math.max(0, S.breakLeft) / EARLY_EVERY)
    : 0;

/**
 * Extra coins for sending the next wave now: the break premium, or mid-wave how much the stack bonus grows
 * (every wave on the map pays more when cleared together; see stackBonus).
 */
export const sendPremium = (): number => {
  if (S.phase !== "play") return 0;
  if (S.waveState === "break") return breakPremium();
  return stackBonus(S.tier + 1, S.wave + 1) - stackBonus(S.tier + 1, S.wave);
};

/** The player sends the next wave now, in a break or on top of a running wave. The premium is paid once it's survived. */
export function sendWave(): void {
  if (S.phase !== "play") return;
  const premium = sendPremium();
  S.premium += breakPremium(); // the stack bonus is worked out when the map is cleared
  launchNext(premium ? `+${premium} if you hold` : "");
}

export function tickWaves(dt: number): void {
  if (S.phase !== "play") return;
  if (S.waveState === "break") {
    if (S.drawnLength < roadLength() - 1e-3) return; // let new road finish drawing out
    const before = Math.ceil(S.breakLeft);
    S.breakLeft -= dt;
    if (S.breakLeft <= 0) startWave();
    else if (Math.ceil(S.breakLeft) !== before) emit("changed"); // the countdown on the button
    return;
  }
  S.wavePeak = Math.max(S.wavePeak, enemiesLeft()); // swarms add followers as they come
  if (S.plan.length || S.queue.length) {
    S.spawnTimer -= dt;
    if (S.spawnTimer <= 0) {
      S.spawnTimer = spawnNext();
      emit("changed");
    }
  } else if (!S.enemies.length) {
    S.waveState = "break";
    S.breakLeft = WAVE_BREAK;
    wavesCleared();
    S.next = planWave(S.wave + 1); // at the tier now reached (road and types may have changed)
    emit("changed");
  }
}
