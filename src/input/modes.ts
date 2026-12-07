// Overview (whole map) ⇄ edit (zoomed in, with a build/delete toggle). Manual zoom switches too.
import { ZOOM_MAX } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Point } from '../core/types';
import { clamp } from '../core/util';
import { cam, fitCamera, fitTarget, minZoom, moveCamera } from '../render/camera';
import { closePopover } from '../ui/popover';
import { view } from '../ui/view';

/** After a manual zoom: zoomed well past the fit means editing. */
export function syncEdit(): void {
  if (S.phase !== 'play') return;
  const edit = cam.z > fitTarget().z * 1.25;
  if (edit === view.edit) return;
  view.edit = edit;
  if (edit) view.mode = 'build';
  else closePopover();
  emit('changed');
}

export function overview(): void {
  view.edit = false;
  closePopover();
  fitCamera();
  emit('changed');
}

export function enterEdit(at: Point): void {
  view.edit = true;
  view.mode = 'build';
  const z = clamp(Math.max(cam.z * 1.7, fitTarget().z * 1.7, 60), minZoom(), ZOOM_MAX);
  moveCamera({ x: at.x, y: at.y, z });
  emit('changed');
}

export function setMode(mode: 'build' | 'delete'): void {
  view.mode = mode;
  closePopover();
  emit('changed');
}
