// Coins come as the wave's health comes off: each wave on the road has a purse of `waveCoins(n)` and a total
// health (every planned enemy, with the followers it brings). Each point of damage that lands pays its share, so
// with a 20-coin wave the first coin drops at 5% of its health gone, and so on; whatever reaches the house never
// pays. The clean, stack and early bonuses still come when the map is cleared (sim/progression.ts).
import { emit } from '../core/events';
import { S, type PlanEntry } from '../core/state';
import type { Enemy } from '../core/types';
import { ENEMIES } from '../enemies';
import { baseHp } from '../enemies/spawn';
import { waveCoins } from './progression';

/** A launched wave's purse: its coins and the health it puts on the road. */
export function openPurse(wave: number, entries: PlanEntry[]): void {
  let total = 0;
  for (const p of entries) total += baseHp(p.wave - 1) * ENEMIES[p.type].hp * p.hp * (1 + (ENEMIES[p.type].followers ?? 0));
  S.purses.push({ wave, coins: waveCoins(wave), total, removed: 0, paid: 0 });
}

/** `amount` health came off `e` (already capped to what it had): its wave's purse pays what that has earned. */
export function credit(e: Enemy, amount: number): void {
  if (amount <= 0) return;
  const p = S.purses.find((q) => q.wave === e.wave);
  if (!p || p.paid >= p.coins) return;
  p.removed += amount;
  const due = Math.min(p.coins, Math.floor((p.coins * p.removed) / p.total + 1e-9));
  if (due <= p.paid) return;
  const coins = due - p.paid;
  p.paid = due;
  S.coins += coins;
  emit('earned', e.x, e.y, coins);
  emit('changed');
}

/** Coins the purses of waves `from`..`to` paid; their purses close (the map is cleared). */
export function closePurses(from: number, to: number): number {
  let paid = 0;
  S.purses = S.purses.filter((p) => {
    if (p.wave < from || p.wave > to) return true;
    paid += p.paid;
    return false;
  });
  return paid;
}
