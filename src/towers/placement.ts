import { emit } from '../core/events';
import { S } from '../core/state';
import type { Tower, TowerType } from '../core/types';
import { key } from '../core/util';
import { rerouteAround } from '../enemies/digger/tunnels';
import { refreshBuildSpots } from '../world/buildSpots';
import { TOWERS } from './index';

export function buyTower(type: TowerType): boolean {
  const cost = TOWERS[type].cost;
  if (S.phase !== 'play' || S.coins < cost) return false;
  S.coins -= cost;
  S.inventory[type]++;
  emit('bought');
  emit('changed');
  return true;
}

/** Puts a tower from the tray on (x, y). Refused where it would leave the active dig no way through. */
export function placeTower(x: number, y: number, type: TowerType): Tower | null {
  const k = key(x, y);
  if (!(S.inventory[type] > 0) || !rerouteAround(k)) return null;
  const t: Tower = {
    kind: 'tower', type, x, y, cooldown: 0, cooldownMax: 1, kick: 0, level: 1,
    upgrades: { reach: 0, power: 0, speed: 0 }, spent: 0, angle: -Math.PI / 2, born: S.clock, job: null, jam: 0,
  };
  S.towers.push(t);
  S.towerAt.set(k, t);
  S.inventory[type]--;
  refreshBuildSpots();
  emit('placed');
  emit('changed');
  return t;
}

export function moveTower(t: Tower, x: number, y: number): boolean {
  const k = key(x, y);
  if (!rerouteAround(k)) return false;
  S.towerAt.delete(key(t.x, t.y));
  t.x = x;
  t.y = y;
  t.born = S.clock;
  S.towerAt.set(k, t);
  refreshBuildSpots();
  emit('placed');
  return true;
}

/** Back to the tray; half the coins spent on upgrades come back. */
export function removeTower(t: Tower): void {
  S.towers = S.towers.filter((o) => o !== t);
  S.towerAt.delete(key(t.x, t.y));
  S.inventory[t.type]++;
  S.coins += Math.floor(t.spent / 2);
  refreshBuildSpots();
  emit('removed');
  emit('changed');
}
