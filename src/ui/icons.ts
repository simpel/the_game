import { Castle, ChevronsRight, CircleDot, Crosshair, Radius, Rocket, Shield, Snowflake, Zap, type LucideIcon } from 'lucide-react';
import type { Branch } from '../core/types';

/** Upgrade branch icons (lucide): [accessible name, icon, drawn filled]. */
export const BRANCH_ICONS: Record<Branch, [string, LucideIcon, boolean]> = {
  reach: ['reach', Radius, false],
  power: ['power', Zap, true],
  speed: ['velocity', ChevronsRight, false],
  armor: ['armor', Shield, true],
  guns: ['gate guns', Crosshair, false],
  walls: ['walls (+4 lives)', Castle, false],
  guard: ['missile launcher', Rocket, false],
  field: ['slow field', Snowflake, false],
  heli: ['helipad', CircleDot, false],
};

