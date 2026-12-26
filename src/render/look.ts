// The map's look: flat colour, a dark road, light enemies on it, hard corners, no cast shadows.
// It lives here and not in config/, enemies/ or world/ because those are hashed into the rules version
// (tools/simVersion.ts): changing a colour there would close open challenges and turn away runs in progress.
import { PALETTE as BASE } from '../config/palette';
import type { EnemyType } from '../core/types';
import type { EnemyDef } from '../enemies/types';

const INK = '#17231f';

export const PALETTE = {
  ...BASE,
  ground: '#b9cdb8',
  road: INK,
  ink: INK,
  light: '#f4f0e2', // eyes, pads and paper: whatever has to stand out on ink or on a tower's colour
  buildDot: '#7b927d',
  paving: '#a3baa3',
  dirt: '#7b927d',
  tunnelEdge: '#5d7263',
  tunnelFill: '#3a4a42',
};

/** One flat colour per kind of terrain. */
export const TERRAIN_COLORS = { lake: '#7ba5ae', mtn: '#dcdccb', grass: '#93b48c' } as const;

/** Corner rounding: on screen (px) for road and terrain, in cells for the house and its paving. */
export const CORNER_PX = 2;
export const CORNER = 0.02;

/** Enemy colours, light enough for the dark road; each keeps the hue of its type's own colour (its sparks). */
export const ENEMY_COLORS: Record<EnemyType, string> = {
  grunt: '#f4f0e2', fast: '#f59ab4', armor: '#a9c6d8', tank: '#c3c8d6', split: '#6fd0c2', mini: '#6fd0c2',
  mend: '#9bd68f', swarm: '#ecd06f', boss: '#f0647a', gunner: '#f08a5a', digger: '#cfa06a',
};

const outline = (points: number[][]): EnemyDef['shape'] => (ctx) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
};

/** Pointed bodies, nose toward the house, for the types whose own shape is a rounded box. */
export const ENEMY_SHAPES: Partial<Record<EnemyType, EnemyDef['shape']>> = {
  grunt: outline([[0.22, 0], [-0.18, -0.16], [-0.1, 0], [-0.18, 0.16]]),
  fast: outline([[0.28, 0], [-0.24, -0.11], [-0.14, 0], [-0.24, 0.11]]),
  armor: outline([[0.22, 0], [0.06, -0.17], [-0.2, -0.17], [-0.2, 0.17], [0.06, 0.17]]),
  tank: outline([[0.22, -0.07], [0.22, 0.07], [0.1, 0.17], [-0.2, 0.17], [-0.12, 0], [-0.2, -0.17], [0.1, -0.17]]),
  boss: outline([[0.12, 0], [0.16, -0.1], [0.3, -0.2], [0.04, -0.22], [-0.2, -0.16], [-0.26, 0], [-0.2, 0.16], [0.04, 0.22], [0.3, 0.2], [0.16, 0.1]]),
};
