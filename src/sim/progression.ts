// Kill goals → upgrade offers → the road grows.
import { emit } from '../core/events';
import { S, roadLength } from '../core/state';
import { record } from '../core/storage';
import type { Offer, Perk } from '../core/types';
import { refreshBuildSpots } from '../world/buildSpots';
import { growRoad } from '../world/road';

const coinPerk = (): number => 4 + Math.floor(S.tier / 3);

/** Every goal offers the same three: reach, tempo or coins (coins buy towers and upgrades). */
function makePerks(): Perk[] {
  const coins = coinPerk();
  return [
    { label: 'Reach +12%', sub: 'all towers', icon: 'ring', apply: () => void (S.mods.range *= 1.12) },
    { label: 'Tempo +12%', sub: 'all towers', icon: 'tempo', apply: () => void (S.mods.rate *= 1.12) },
    { label: `+${coins} coins`, sub: 'buy towers & upgrades', icon: 'coins', coins, apply: () => void (S.coins += coins) },
  ];
}

function makeOffer(): Offer {
  return { roadGain: 3 + Math.min(5, Math.floor(S.tier / 2)), perks: makePerks() };
}

export function onKill(): void {
  S.kills++;
  while (S.kills >= S.goal && S.phase === 'play') goalReached();
  emit('changed');
}

export function goalReached(): void {
  S.tier++;
  S.goalFrom = S.goal;
  S.goal += 8 + S.tier * 4;
  S.coins += 2;
  if (S.offer) S.pendingOffers++; // one offer at a time; the rest wait their turn
  else S.offer = makeOffer();
  emit('goal');
  emit('changed');
}

/** Takes a perk from the current offer: applies it, grows the road, and moves on to the next offer if any. */
export function takePerk(perk: Perk): void {
  if (!S.offer) return;
  const gain = S.offer.roadGain;
  S.offersTaken++;
  if (S.offersTaken % 10 === 0) S.queue.unshift('boss');
  perk.apply();
  growRoad(gain);
  emit('roadGrew');
  refreshBuildSpots();
  record.submit(roadLength());
  S.offer = null;
  if (S.pendingOffers > 0 && S.phase === 'play') {
    S.pendingOffers--;
    S.offer = makeOffer();
  }
  emit('changed');
}
