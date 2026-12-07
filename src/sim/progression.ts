// A cleared wave pays coins and grows the road (the score). Coins are the one currency: towers and upgrades.
import { emit } from '../core/events';
import { S, roadLength } from '../core/state';
import { record } from '../core/storage';
import { refreshBuildSpots } from '../world/buildSpots';
import { growRoad } from '../world/road';

/** Coins paid for clearing wave `n`. */
export const waveCoins = (n: number): number => 4 + n;
/** Cells of road added for clearing a wave. */
const roadGain = (): number => 3 + Math.min(5, Math.floor(S.tier / 2));

export function waveCleared(): void {
  const coins = waveCoins(S.wave);
  const gain = roadGain();
  S.tier++;
  S.coins += coins;
  growRoad(gain);
  refreshBuildSpots();
  record.submit(roadLength());
  emit('banner', `Wave ${S.wave} cleared`, `+${coins} coins · +${gain} road`);
  emit('goal');
  emit('roadGrew');
  emit('changed');
}
