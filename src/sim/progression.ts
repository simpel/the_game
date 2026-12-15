// Waves pay their coins as their health comes off (sim/purse.ts); each wave, once beaten, adds its bonuses (clean,
// early) and grows the road (the score). Waves overlap, so each is settled on its own, oldest first.
// Coins are the one currency: towers, upgrades, heals.
import { CLEAN_BONUS } from "../config/balance";
import { emit } from "../core/events";
import { S, roadLength } from "../core/state";
import { record } from "../core/storage";
import { refreshBuildSpots } from "../world/buildSpots";
import { growRoad } from "../world/road";
import { closePurse } from "./purse";

/** Coins paid for clearing wave `n`, × the live tuning's coin knob. */
export const waveCoins = (n: number): number =>
  Math.round((3 + Math.round(n / 2)) * S.tune.coins);
/** Cells of road added for clearing a wave. */
const roadGain = (): number => 3 + Math.min(5, Math.floor(S.tier / 2));

/**
 * Wave `n` (the oldest still open) is beaten. Its own coins were paid as its health came off (sim/purse.ts); now
 * come a clean bonus if nothing of it reached the house, the early-send premium it promised, and the road grows.
 */
export function waveCleared(n: number): void {
  const purse = closePurse(n);
  const coins = purse?.paid ?? 0; // paid already, as the wave's health came off: for the banner
  const clean = purse && !purse.leaked ? CLEAN_BONUS : 0; // nothing reached the house: good play pays
  if (clean) S.stats.clean++;
  const premium = purse?.premium ?? 0;
  const gain = roadGain();
  S.tier++;
  growRoad(gain);
  S.coins += clean + premium;
  refreshBuildSpots();
  record.submit(roadLength());
  emit(
    "banner",
    `Wave ${n} cleared`,
    [
      `${coins} earned`,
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
