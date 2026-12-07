// Cleared waves pay coins (more if nothing got through, plus any early-send premium) and grow the road (the score).
// Coins are the one currency: towers, upgrades, heals.
import { CLEAN_BONUS } from '../config/tuning';
import { emit } from '../core/events';
import { S, roadLength } from '../core/state';
import { record } from '../core/storage';
import { refreshBuildSpots } from '../world/buildSpots';
import { growRoad } from '../world/road';

/** Coins paid for clearing wave `n`. */
export const waveCoins = (n: number): number => 3 + n;
/** Cells of road added for clearing a wave. */
const roadGain = (): number => 3 + Math.min(5, Math.floor(S.tier / 2));

/**
 * Every wave on the map is beaten: each one (several, if some were sent early) pays its coins, a clean bonus
 * if nothing reached the house, and the promised early-send premium, and grows the road.
 */
export function wavesCleared(): void {
  const from = S.tier + 1;
  let coins = 0;
  let clean = 0;
  let gain = 0;
  for (let n = from; n <= S.wave; n++) {
    coins += waveCoins(n);
    if (!S.leaked) clean += CLEAN_BONUS; // nothing reached the house: good play pays
    const g = roadGain();
    gain += g;
    S.tier++;
    growRoad(g);
  }
  const premium = S.premium;
  S.premium = 0;
  S.coins += coins + clean + premium;
  refreshBuildSpots();
  record.submit(roadLength());
  const title = from === S.wave ? `Wave ${S.wave} cleared` : `Waves ${from}–${S.wave} cleared`;
  emit('banner', title, [`+${coins} coins`, clean && `+${clean} clean`, premium && `+${premium} early`, `+${gain} road`].filter(Boolean).join(' · '));
  emit('goal');
  emit('roadGrew');
  emit('changed');
}
