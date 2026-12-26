// The pictures of a finished run that players share: the whole map as it stood, drawn by the game's own code, with
// the score beside it. `tall` is the image itself, `wide` the preview of the run's link (/r/<id>).
import { SITE } from '../app/site';
import { PALETTE } from '../config/palette';
import { roadLength, S } from '../core/state';
import { view } from '../ui/view';
import { cam, mapBounds } from './camera';
import { ctx, drawInto, screen } from './canvas';
import { drawFlat } from './flat';

const SCALE = 2;
const PAD = 2; // cells round the map…
const MAX_ZOOM = 48; // …and a short road isn't blown up past this many px per cell
const FONT = 'ui-rounded,"SF Pro Rounded","Nunito",system-ui,-apple-system,"Segoe UI",sans-serif';
const QUIET = '#7d746a';

/** Sizes at half the picture's; the map fills its part from the top left, the score's panel the rest. */
const SHAPES = {
  tall: { w: 540, h: 675, map: { w: 540, h: 455 } }, // 1080 × 1350 (4:5, what chats and feeds show uncropped)
  wide: { w: 600, h: 315, map: { w: 385, h: 315 } }, // 1200 × 630 (what link previews are made for)
};
type Shape = keyof typeof SHAPES;

/** Draws the run now on the map. `best`: it is the player's longest road. */
export function shareCard(shape: Shape, best: boolean): HTMLCanvasElement {
  const { w, h } = SHAPES[shape];
  const card = document.createElement('canvas');
  card.width = w * SCALE;
  card.height = h * SCALE;
  const c = card.getContext('2d')!;
  drawMap(c, shape);
  c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  c.globalAlpha = 1;
  c.fillStyle = PALETTE.road;
  if (shape === 'tall') tallScore(c, best);
  else wideScore(c, best);
  return card;
}

/** Points the screen, camera and drawing at the card for one frame, then puts them back. */
function drawMap(c: CanvasRenderingContext2D, shape: Shape): void {
  const { w, h, map } = SHAPES[shape];
  const was = { screen: { ...screen }, cam: { ...cam }, edit: view.edit, effects: S.effects };
  const b = mapBounds();
  const z = Math.min(map.w / (b.x1 - b.x0 + PAD * 2), map.h / (b.y1 - b.y0 + PAD * 2), MAX_ZOOM);
  try {
    Object.assign(screen, { width: w, height: h, dpr: SCALE });
    // the map sits in the middle of its part, not of the whole card
    Object.assign(cam, { x: (b.x0 + b.x1) / 2 + (w - map.w) / 2 / z, y: (b.y0 + b.y1) / 2 + (h - map.h) / 2 / z, z });
    view.edit = false; // no build dots
    S.effects = []; // nor shot lines and sparks: the map, not the moment
    drawInto(c, () => {
      ctx.save();
      drawFlat();
      ctx.restore();
    });
  } finally {
    Object.assign(screen, was.screen);
    Object.assign(cam, was.cam);
    view.edit = was.edit;
    S.effects = was.effects;
  }
}

/** `max`: squeezed to this width if it would be wider. */
function text(c: CanvasRenderingContext2D, s: string | number, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left', max?: number): void {
  c.font = `${font} ${FONT}`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(String(s), x, y, max);
}

const label = (best: boolean): [string, string] => (best ? ['My longest road', PALETTE.goalReady] : ['Road held', QUIET]);
const waves = (): string => (S.wave === 1 ? 'wave' : 'waves');
const host = SITE.replace('https://', '');

function tallScore(c: CanvasRenderingContext2D, best: boolean): void {
  const { w, h, map } = SHAPES.tall;
  const top = map.h;
  c.fillRect(0, top, w, h - top);
  const L = 36;
  const R = w - L;
  const [name, color] = label(best);
  text(c, name, L, top + 48, '600 17px', color);
  text(c, roadLength(), L - 4, top + 135, '600 96px', PALETTE.ink, 'left', 270);
  text(c, S.wave, R, top + 82, '600 30px', PALETTE.ink, 'right');
  text(c, waves(), R, top + 101, '500 15px', QUIET, 'right');
  text(c, S.stats.kills, R, top + 135, '600 30px', PALETTE.ink, 'right');
  text(c, 'enemies stopped', R, top + 154, '500 15px', QUIET, 'right');
  text(c, 'Road', L, h - 28, '600 20px', PALETTE.ink);
  text(c, host, R, h - 28, '500 15px', QUIET, 'right');
}

function wideScore(c: CanvasRenderingContext2D, best: boolean): void {
  const { w, h, map } = SHAPES.wide;
  c.fillRect(map.w, 0, w - map.w, h);
  const L = map.w + 28;
  const room = w - L - 24;
  const [name, color] = label(best);
  text(c, name, L, 58, '600 18px', color);
  text(c, roadLength(), L - 4, 142, '600 92px', PALETTE.ink, 'left', room);
  text(c, `${S.wave} ${waves()}`, L, 182, '600 20px', PALETTE.ink);
  text(c, `${S.stats.kills} enemies stopped`, L, 208, '500 16px', QUIET, 'left', room);
  text(c, 'Road', L, h - 32, '600 24px', PALETTE.ink);
}
