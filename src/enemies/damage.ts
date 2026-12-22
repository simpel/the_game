import type { Enemy } from '../core/types';
import { ENEMIES } from './index';
import { S, type Arm } from '../core/state';
import { credit } from '../sim/purse';

/** `from`: whose damage it is, for `S.worth`. */
export function hurt(e: Enemy, damage: number, from?: Arm): void {
  if (e.hp <= 0) return;
  const def = ENEMIES[e.type];
  if (def.takeDamage) damage = def.takeDamage(e, damage);
  if (e.armor) damage = Math.max(damage * 0.25, damage - e.armor);
  const off = Math.min(e.hp, damage);
  if (from) S.worth[from].damage += off;
  credit(e, off); // the wave's purse pays for the health that came off
  e.hp -= damage;
  e.flash = 1;
}
