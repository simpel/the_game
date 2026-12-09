import type { Enemy } from '../core/types';
import { ENEMIES } from './index';
import { credit } from '../sim/purse';

export function hurt(e: Enemy, damage: number): void {
  if (e.hp <= 0) return;
  const def = ENEMIES[e.type];
  if (def.takeDamage) damage = def.takeDamage(e, damage);
  if (e.armor) damage = Math.max(damage * 0.25, damage - e.armor);
  credit(e, Math.min(e.hp, damage)); // the wave's purse pays for the health that came off
  e.hp -= damage;
  e.flash = 1;
}
