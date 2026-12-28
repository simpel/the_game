// The words on a picture, set like the game's own title: drawn the same way over the preview and into the saved picture.
import { PALETTE } from '../config/palette';
import type { Doc, TitleSpot } from './doc';
import { formatOf } from './formats';

export const FONT = 'ui-rounded, "SF Pro Rounded", Nunito, system-ui, -apple-system, "Segoe UI", sans-serif';
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Where a title starts out: over the scene, below the game's buttons; in the header inside the part Apple never covers. */
export const spotOf = (d: Doc): TitleSpot => d.titleAt[d.format] ?? (d.format === 'header' ? { x: 0.5, y: 0.38, size: 13 } : { x: 0.5, y: d.ui.on && formatOf(d.format).screen ? 0.21 : 0.13, size: 16 });
/** The icon never has words: Apple shows the name under it. */
export const titled = (d: Doc): boolean => d.title.on && d.format !== 'icon' && d.title.text.trim() !== '';

/** Draws the title into a picture `w` by `h`; says where it stands. */
export function drawTitle(pen: CanvasRenderingContext2D, d: Doc, w: number, h: number): Box | null {
  if (!titled(d)) return null;
  const { x, y, size } = spotOf(d);
  const px = (size / 100) * Math.min(w, h);
  pen.save();
  pen.font = `600 ${px}px ${FONT}`;
  pen.letterSpacing = `${-0.04 * px}px`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillStyle = d.title.light ? '#ffffff' : PALETTE.ink;
  pen.fillText(d.title.text, x * w, y * h);
  const width = pen.measureText(d.title.text).width;
  pen.restore();
  return { left: x * w - width / 2, top: y * h - px / 2, width, height: px };
}
