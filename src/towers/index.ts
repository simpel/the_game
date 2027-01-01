// Tower registry: one folder per tower type, each exporting its TowerDef.
import type { TowerType } from '../core/types';
import { frost } from './frost';
import { gun } from './gun';
import { long } from './long';
import { gate } from './gate';
import { healer } from './healer';
import { tesla } from './tesla';
import type { TowerDef } from './types';

export const TOWERS: Record<TowerType, TowerDef> = { gun, frost, long, healer, tesla, gate };

/** Shop and tray order. */
export const TOWER_ORDER: TowerType[] = ['gun', 'frost', 'long', 'tesla', 'healer', 'gate'];
