// Tower registry: one folder per tower type, each exporting its TowerDef.
import type { TowerType } from '../core/types';
import { burst } from './burst';
import { frost } from './frost';
import { gun } from './gun';
import { long } from './long';
import { gate } from './gate';
import { healer } from './healer';
import { pulse } from './pulse';
import type { TowerDef } from './types';

export const TOWERS: Record<TowerType, TowerDef> = { gun, burst, frost, long, healer, pulse, gate };

/** Shop and tray order. */
export const TOWER_ORDER: TowerType[] = ['gun', 'burst', 'frost', 'long', 'pulse', 'healer', 'gate'];
