// Canvas gestures: pan, pinch and wheel zoom, turning the map (mouse only: Space held), and taps (a tower or the house opens its menu; in edit mode an empty
// build spot opens its build menu; the helicopter ready on its yard takes off). No long press.
import { DEPOT_RADIUS, TAP_PX, ZOOM_MAX } from "../config/balance";
import { S } from "../core/state";
import type { Point, Tower, Upgradable } from "../core/types";
import { clamp, key } from "../core/util";
import { cam, hold, letGo, minZoom, movedBy, spinBy, stopCamera, toWorld, zoomAt } from "../render/camera";
import { canvas } from "../render/canvas";
import { closePopover, heliPicked } from "../ui/popover";
import { canLaunch, padSpot } from "../sim/heli";
import { view, type Spot } from "../ui/view";
import { enterEdit, focusItem, focusSpot, overview, syncEdit } from "./modes";
import { gateAvailable, gateSpot, standAt } from "../towers/gate";
import { ui } from "../app/bridge";
import { isApp } from "../platform/env";
import { watchSpace } from "./space";
import { cellOpen, tunnelSpot } from "../enemies/digger/tunnels";

type Gesture =
  | {
      type: "pan";
      sx: number;
      sy: number;
      anchor: Point;
      moved: boolean;
    }
  | { type: "pinch"; d0: number; z0: number; anchor: Point }
  | { type: "turn"; x: number };

/** Radians the map turns per px dragged. */
const TURN = (0.35 * Math.PI) / 180;

const pointers = new Map<number, Point>();
let gesture: Gesture | null = null;

const mid = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** Nearest tower within a finger's reach of screen point (sx, sy). */
function towerNear(sx: number, sy: number): Tower | null {
  const w = toWorld(sx, sy);
  let hit: Tower | null = null;
  let best = Math.max(0.5, TAP_PX / cam.z);
  for (const t of S.towers) {
    const p = standAt(t); // a gate stands on its tunnel's curve
    const d = Math.hypot(p.x - w.x, p.y - w.y);
    if (d <= best) {
      best = d;
      hit = t;
    }
  }
  return hit;
}

/** Something to edit (build spot, tower, road) within r cells of w. */
function editableNear(w: Point, r: number): boolean {
  const R = Math.ceil(r);
  for (let dx = -R; dx <= R; dx++)
    for (let dy = -R; dy <= R; dy++) {
      const x = Math.round(w.x) + dx;
      const y = Math.round(w.y) + dy;
      const k = key(x, y);
      if (
        Math.hypot(x - w.x, y - w.y) <= r &&
        (S.buildSpots.has(k) || S.towerAt.has(k) || S.roadSet.has(k))
      )
        return true;
    }
  return false;
}

/** How close a tap must be to an empty spot to open its build menu, in cells. */
const SPOT_REACH = 0.6;

/** The empty build spot under a tap, or a free dug tunnel cell (for a gate), whichever is nearer. */
function spotAt(sx: number, sy: number): Spot | null {
  const w = toWorld(sx, sy);
  let best = SPOT_REACH;
  let hit: Spot | null = null;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const x = Math.round(w.x) + dx;
      const y = Math.round(w.y) + dy;
      const d = Math.hypot(x - w.x, y - w.y);
      if (d < best && S.buildSpots.has(key(x, y))) {
        best = d;
        hit = { x, y, gate: false };
      }
    }
  if (!gateAvailable()) return hit;
  for (const t of S.tunnels)
    t.cells.forEach((c, i) => {
      if (!cellOpen(t, i) || !gateSpot(c.x, c.y)) return;
      const p = tunnelSpot(t, i);
      const d = Math.hypot(p.x - w.x, p.y - w.y);
      if (d < best) {
        best = d;
        hit = { x: c.x, y: c.y, gate: true };
      }
    });
  return hit;
}

/** A tap on the helicopter's yard (nearer it than the house's middle): the helicopter, if one stands there. */
function yardAt(sx: number, sy: number): boolean {
  if (!S.heli || S.heli.state === "down") return false;
  const w = toWorld(sx, sy);
  const p = padSpot();
  const d = Math.hypot(p.x - w.x, p.y - 0.06 - w.y); // aimed at the slab's top, a little up the screen
  return d <= Math.max(0.5, TAP_PX / cam.z) && d < Math.hypot(w.x, w.y);
}

/** The house or tower under a tap, if any (the yard is the house's). */
function itemAt(sx: number, sy: number): Upgradable | null {
  const w = toWorld(sx, sy);
  const reach = TAP_PX / cam.z;
  if (yardAt(sx, sy)) return S.depot;
  if (
    Math.hypot(w.x, w.y) <= Math.max(DEPOT_RADIUS, reach) &&
    !S.towerAt.has(key(Math.round(w.x), Math.round(w.y)))
  )
    return S.depot;
  return towerNear(sx, sy);
}

/**
 * Overview: a tap on the house or a tower opens its menu (zooming in), a tap near the road or a build dot goes into
 * edit mode there. Edit mode: a tap on a dot opens its build menu, on a tower or the house its menu; a tap on
 * anything else leaves edit mode (back to the overview), menu open or not.
 */
function tap(sx: number, sy: number): void {
  if (S.phase !== "play") return;
  // the helicopter waiting on its yard: a tap sends it off (not ready, the tap opens the house menu below)
  if (yardAt(sx, sy) && canLaunch()) return heliPicked();
  const w = toWorld(sx, sy);
  const item = itemAt(sx, sy);
  const spot = item || !view.edit ? null : spotAt(sx, sy);
  if (view.pick || view.spot) {
    // a menu is open: another tower, the house or an empty spot switches to it (same zoom, the camera just
    // moves), the same one closes it, a tap on anything else leaves edit mode
    const was = view.pick;
    const wasSpot = view.spot;
    closePopover();
    if (item) return void (item !== was && focusItem(item));
    if (spot) {
      if (spot.x !== wasSpot?.x || spot.y !== wasSpot.y || spot.gate !== wasSpot.gate) focusSpot(spot);
      return;
    }
    return overview();
  }
  if (item) return focusItem(item);
  if (spot) return focusSpot(spot);
  if (!view.edit) {
    if (editableNear(w, Math.max(1, TAP_PX / cam.z))) enterEdit(w);
    return;
  }
  overview();
}

/** Canvas gestures: pan, pinch and wheel zoom, and taps (placed towers don't move). */
export function bindPointer(): void {
  let space = false;
  if (!isApp)
    watchSpace(
      canvas,
      (on) => {
        space = on;
        canvas.classList.toggle("turn", on);
      },
      () => ui.path === "/play" && S.phase === "play",
    );

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stopCamera();
    movedBy(e.pointerType);
    if (space && e.pointerType === "mouse") gesture = { type: "turn", x: e.clientX };
    else if (pointers.size === 1) {
      // a placed tower stays put: pressing on one is a tap (its menu) or the start of a pan, like anywhere else
      gesture = {
        type: "pan",
        sx: e.clientX,
        sy: e.clientY,
        anchor: toWorld(e.clientX, e.clientY),
        moved: false,
      };
    } else if (pointers.size === 2) {
      letGo();
      const [a, b] = [...pointers.values()];
      const m = mid(a, b);
      gesture = {
        type: "pinch",
        d0: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        z0: cam.z,
        anchor: toWorld(m.x, m.y),
      };
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture;
    if (!g) return;
    if (g.type === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const m = mid(a, b);
      zoomAt(
        m.x,
        m.y,
        (g.z0 * Math.hypot(a.x - b.x, a.y - b.y)) / g.d0,
        g.anchor,
      );
    } else if (g.type === "turn") {
      spinBy((e.clientX - g.x) * TURN);
      g.x = e.clientX;
    } else if (g.type === "pan") {
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 8) {
        g.moved = true;
        g.anchor = toWorld(e.clientX, e.clientY); // from here on: no jump over the way it took to count as a pan
      }
      if (g.moved) hold(e.clientX, e.clientY, g.anchor); // the ground stays under the finger
    }
  });

  function end(e: PointerEvent, cancel: boolean): void {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    letGo();
    const g = gesture;
    if (g?.type === "pan" && !g.moved && !cancel && pointers.size === 0)
      tap(e.clientX, e.clientY);
    if (g?.type === "pinch") syncEdit();
    if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      gesture = {
        type: "pan",
        sx: p.x,
        sy: p.y,
        anchor: toWorld(p.x, p.y),
        moved: true,
      };
    } else if (pointers.size === 0) gesture = null;
  }

  canvas.addEventListener("pointerup", (e) => end(e, false));
  canvas.addEventListener("pointercancel", (e) => end(e, true));
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      stopCamera();
      zoomAt(
        e.clientX,
        e.clientY,
        clamp(cam.z * Math.exp(-e.deltaY * 0.0015), minZoom(), ZOOM_MAX),
      );
      syncEdit();
    },
    { passive: false },
  );
  document.addEventListener("gesturestart", (e) => e.preventDefault());
}
