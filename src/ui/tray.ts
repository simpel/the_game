// Tower icons: each tower as it looks on the map, for the tray (game/Tray.tsx) and the stats tiles.
import type { TowerType } from '../core/types';
import { drawInto } from '../render/canvas';
import { drawTower } from '../render/towers';

const ICON = 40; // px, the icon canvas inside a 54px button
/** Pixels per cell for each icon: a gate is wider than a tower, so it is drawn smaller. */
const iconScale = (type: TowerType): number => (type === 'gate' ? 24 : 46);

/** The tower as it looks on the map, drawn by the map's own code into a small canvas. */
export function towerIcon(type: TowerType): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = Math.min(devicePixelRatio || 1, 3);
  c.width = c.height = ICON * dpr;
  c.className = 'ti';
  const g = c.getContext('2d')!;
  const z = iconScale(type) * dpr;
  // centred, nudged down a little: the floors rise above the foot
  g.setTransform(z, 0, 0, z, (ICON * dpr) / 2, (ICON * dpr) / 2 + 0.06 * z);
  drawInto(g, () => drawTower({ type, x: 0, y: 0, level: 1, kick: 0, angle: -Math.PI / 2, born: -9 }));
  return c;
}
