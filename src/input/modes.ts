// Overview (whole map) ⇄ edit (zoomed in, with a build/delete toggle). Manual zoom switches too; every wave start
// zooms back out to the overview.
import { ZOOM_MAX } from "../config/balance";
import { emit, on } from "../core/events";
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
} from "../render/camera";
import {
  closePopover,
  MENU_MARGIN,
  menuSpan,
  openPopover,
} from "../ui/popover";
import { view } from "../ui/view";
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
 * Opens the menu on a tower or the house and glides the camera so the item and its menu (arc and
 * labels) are centred on screen together; from the overview it zooms in as well.
 */
export function focusItem(t: Upgradable): void {
  const z = view.edit ? cameraGoal().z : editZoom(); // switching items keeps the zoom it was heading for
  view.edit = true;
  const at = standAt(t);
  moveCamera({ x: at.x, y: at.y, z }); // first centred on the item, so the menu lays out where it will be
  openPopover(t);
  const box = menuSpan();
  if (box) {
    // the box's centre to the middle of the free screen (below the HUD, above the tray, see MENU_MARGIN)
    const dx = (box.x0 + box.x1) / 2;
    const dy =
      (box.y0 + box.y1) / 2 + (MENU_MARGIN.bottom - MENU_MARGIN.top) / 2;
    moveCamera({ x: at.x + dx / z, y: at.y + dy / z, z });
  }
  emit("changed");
}

// Every wave starts with the whole map in view, even from edit mode (not while a tower is being dragged).
on("waveStart", () => {
  if (S.phase === "play" && !view.drag) overview();
});
