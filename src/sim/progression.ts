// Waves pay their coins as their health comes off (sim/purse.ts); a cleared map adds the bonuses (clean, stacked,
// early) and grows the road (the score).
// Coins are the one currency: towers, upgrades, heals.
import { CLEAN_BONUS, STACK_CAP, STACK_MULT } from "../config/balance";
import { emit } from "../core/events";
import { S, roadLength } from "../core/state";
import { record } from "../core/storage";
import { refreshBuildSpots } from "../world/buildSpots";
import { growRoad } from "../world/road";
import { closePurses } from "./purse";

/** Coins paid for clearing wave `n`, × the live tuning's coin knob. */
export const waveCoins = (n: number): number =>
  Math.round((3 + Math.round(n / 2)) * S.tune.coins);
/** Pay multiplier for clearing `k` waves at once: 1 alone, +STACK_MULT per extra wave, at most STACK_CAP. */
export const stackMult = (k: number): number =>
  Math.min(STACK_CAP, 1 + STACK_MULT * Math.max(0, k - 1));
/** Extra coins for clearing waves `from`..`to` together rather than one by one. */
export function stackBonus(from: number, to: number): number {
  let coins = 0;
  for (let n = from; n <= to; n++) coins += waveCoins(n);
  return Math.round(coins * (stackMult(to - from + 1) - 1));
}
/** Cells of road added for clearing a wave. */
const roadGain = (): number => 3 + Math.min(5, Math.floor(S.tier / 2));

/**
 * Every wave on the map is beaten. Its own coins were paid as its health came off (sim/purse.ts); now come a
 * clean bonus if nothing reached the house, the stack bonus if several cleared together, the promised early-send
 * premium, and the road grows.
 */
export function wavesCleared(): void {
  const from = S.tier + 1;
  let clean = 0;
  let gain = 0;
  const coins = closePurses(from, S.wave); // paid already, as the waves' health came off: for the banner
  for (let n = from; n <= S.wave; n++) {
    if (!S.leaked) {
      clean += CLEAN_BONUS; // nothing reached the house: good play pays
      S.stats.clean++;
    }
    const g = roadGain();
    gain += g;
    S.tier++;
    growRoad(g);
  }
  const stacked = stackBonus(from, S.wave);
  const premium = S.premium;
  S.premium = 0;
  S.coins += stacked + clean + premium;
  refreshBuildSpots();
  record.submit(roadLength());
  const title =
    from === S.wave
      ? `Wave ${S.wave} cleared`
      : `Waves ${from}–${S.wave} cleared`;
  emit(
    "banner",
    title,
    [
      `${coins} earned`,
      stacked && `+${stacked} stacked ×${stackMult(S.wave - from + 1)}`,
      clean && `+${clean} clean`,
      premium && `+${premium} early`,
      `+${gain} road`,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  emit("goal");
  emit("roadGrew");
  emit("changed");
}
