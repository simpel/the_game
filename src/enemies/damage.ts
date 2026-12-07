import type { Enemy } from '../core/types';
import { ENEMIES } from './index';

export function hurt(e: Enemy, damage: number): void {
  if (e.hp <= 0) return;
  const def = ENEMIES[e.type];
  if (def.takeDamage) damage = def.takeDamage(e, damage);
  if (e.armor) damage = Math.max(damage * 0.25, damage - e.armor);
  e.hp -= damage;
  e.flash = 1;
}
