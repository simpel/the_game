// Enemy registry: one folder per enemy type, each exporting its EnemyDef.
import type { EnemyType } from '../core/types';
import { armor } from './armor';
import { boss } from './boss';
import { digger } from './digger';
import { fast } from './fast';
import { grunt } from './grunt';
import { gunner } from './gunner';
import { mend } from './mend';
import { mini } from './mini';
import { split } from './split';
import { swarm } from './swarm';
import { tank } from './tank';
import type { EnemyDef } from './types';

export const ENEMIES: Record<EnemyType, EnemyDef> = { grunt, fast, swarm, armor, tank, split, mend, mini, boss, gunner, digger };
