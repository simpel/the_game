// Overview (whole map) ⇄ edit (zoomed in: tap a build dot for its build menu). The edit switch toggles it; manual
// zoom switches too. Waves don't change it: they come on a clock, so building is never cut short.
import { ZOOM_MAX } from "../config/balance";
import { emit } from "../core/events";
import { S } from "../core/state";
import type { Point, Upgradable } from "../core/types";
import { clamp } from "../core/util";
import {
  cam,
  cameraGoal,
  fitCamera,
  fitTarget,
  minZoom,
  moveCamera,
  restLens,
} from "../render/camera";
import {
  closePopover,
  MENU_MARGIN,
  menuSpan,
  openBuild,
  openPopover,
} from "../ui/popover";
import { toMap } from "../render/canvas";
import { view, type Spot } from "../ui/view";
import { standAt } from "../towers/gate";

/** After a manual zoom: zoomed well past the fit means editing. */
export function syncEdit(): void {
  if (S.phase !== "play") return;
  const edit = cam.z > fitTarget().z * 1.25;
  if (edit === view.edit) return;
  view.edit = edit;
  if (!edit) closePopover();
  emit("changed");
}

/** Back out to the overview; `full` (the cog's Fit map) shows the whole map however big it has grown. */
export function overview(full = false): void {
  view.edit = false;
  closePopover();
  fitCamera(false, full);
  emit("changed");
}

export function enterEdit(at: Point): void {
  view.edit = true;
  moveCamera({ x: at.x, y: at.y, z: editZoom() });
  emit("changed");
}

const editZoom = (): number =>
  clamp(Math.max(cam.z * 1.7, fitTarget().z * 1.7, 60), minZoom(), ZOOM_MAX);

/**
 * Opens the menu on a tower or the house and glides the camera so the item and its menu (ring and
 * labels) are centred on screen together; from the overview it zooms in as well.
 */
export function focusItem(t: Upgradable): void {
  focusMenu(standAt(t), () => openPopover(t));
}

/** The same for the build menu on an empty build spot (or a free tunnel cell, for a gate). */
export function focusSpot(spot: Spot): void {
  const at = spot.gate ? standAt({ ...spot, type: "gate" }) : spot;
  focusMenu(at, () => openBuild(spot));
}

function focusMenu(at: Point, open: () => void): void {
  const z = view.edit ? cameraGoal().z : editZoom(); // switching items keeps the zoom it was heading for
  view.edit = true;
  moveCamera({ x: at.x, y: at.y, z }); // first centred on the item, so the menu lays out where it will be
  open();
  const box = menuSpan();
  if (box) {
    // the box's centre to the middle of the free screen (below the HUD, see MENU_MARGIN)
    const dx = (box.x0 + box.x1) / 2;
    const dy =
      (box.y0 + box.y1) / 2 + (MENU_MARGIN.bottom - MENU_MARGIN.top) / 2;
    const d = toMap(dx / z, dy / z, restLens().spin);
    moveCamera({ x: at.x + d.x, y: at.y + d.y, z });
  }
  emit("changed");
}

/** Toggles edit mode (the edit switch): in, zoomed on the middle of the screen; out, back to the overview. */
export function toggleEdit(): void {
  if (S.phase !== "play") return;
  if (view.edit) overview();
  else enterEdit({ x: cam.x, y: cam.y });
}
