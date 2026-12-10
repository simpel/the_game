import { Castle, ChevronsRight, Crosshair, Radius, Shield, Snowflake, Zap, type LucideIcon } from 'lucide-react';
import type { Branch } from '../core/types';

/** Upgrade branch icons (lucide): [accessible name, icon, drawn filled]. */
export const BRANCH_ICONS: Record<Branch, [string, LucideIcon, boolean]> = {
  reach: ['reach', Radius, false],
  power: ['power', Zap, true],
  speed: ['velocity', ChevronsRight, false],
  armor: ['armor', Shield, true],
  guns: ['gate guns', Crosshair, false],
  walls: ['walls (+4 lives)', Castle, false],
  guard: ['guard gun', Crosshair, false],
  field: ['slow field', Snowflake, false],
};

/** Tower swatch as used in the tray and cards (shapes come from style.css .sh.*). */
export const towerSwatch = (shape: string, color: string): string => `<i class="sh ${shape}" style="background:${color}"></i>`;
