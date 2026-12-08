import { TOWER_HP } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Tower, TowerType } from '../core/types';
import { key } from '../core/util';
import { rerouteAround } from '../enemies/digger/tunnels';
import { refreshBuildSpots } from '../world/buildSpots';
import { TOWERS } from './index';

export const canAfford = (type: TowerType): boolean => S.coins >= TOWERS[type].cost;

/** Buys a tower from the tray and puts it on (x, y). Refused without the coins, or where it would leave the active dig no way through. */
export function placeTower(x: number, y: number, type: TowerType): Tower | null {
  const k = key(x, y);
  if (S.phase !== 'play' || !canAfford(type) || !rerouteAround(k)) return null;
  const cost = TOWERS[type].cost;
  const t: Tower = {
    kind: 'tower', type, x, y, cooldown: 0, cooldownMax: 1, kick: 0, level: 1,
    upgrades: { reach: 0, power: 0, speed: 0 }, spent: cost, angle: -Math.PI / 2, born: S.clock, job: null, jam: 0, hp: TOWER_HP, maxHp: TOWER_HP,
  };
  S.towers.push(t);
  S.towerAt.set(k, t);
  S.coins -= cost;
  S.stats.placed[type] = (S.stats.placed[type] ?? 0) + 1;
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

/** Half of everything paid for a tower: what removing it gives back. */
export const refund = (t: Tower): number => Math.floor(t.spent / 2);

/** A one-shot tower (quake bomb) used itself up: it leaves the map, nothing comes back. */
export function expendTower(t: Tower): void {
  S.towers = S.towers.filter((o) => o !== t);
  S.towerAt.delete(key(t.x, t.y));
  refreshBuildSpots();
  emit('changed');
}

/** Sells a tower: half of what it cost, upgrades included, comes back. */
export function removeTower(t: Tower): void {
  S.towers = S.towers.filter((o) => o !== t);
  S.towerAt.delete(key(t.x, t.y));
  S.coins += refund(t);
  refreshBuildSpots();
  emit('removed');
  emit('changed');
}
