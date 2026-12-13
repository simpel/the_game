// Canvas gestures: pan, pinch and wheel zoom, and taps (a tower or the house opens its menu, an empty build spot
// its build menu). A long press on an empty spot opens its build menu where it is; drag onto a tower and let go to
// build it.
import { DEPOT_RADIUS, TAP_PX, ZOOM_MAX } from "../config/balance";
import { S } from "../core/state";
import type { Point, Tower, Upgradable } from "../core/types";
import { clamp, key } from "../core/util";
import { cam, minZoom, stopCamera, toWorld, zoomAt } from "../render/camera";
import { canvas } from "../render/canvas";
import { buildButtonAt, buildPicked, closePopover, openBuild } from "../ui/popover";
import type { TowerType } from "../core/types";
import { view, type Spot } from "../ui/view";
import { enterEdit, focusItem, focusSpot, overview, syncEdit } from "./modes";
import { gateAvailable, gateSpot, standAt } from "../towers/gate";
import { cellOpen, tunnelSpot } from "../enemies/digger/tunnels";

type Gesture =
  | {
      type: "pan";
      sx: number;
      sy: number;
      cx: number;
      cy: number;
      moved: boolean;
    }
  | { type: "pinch"; d0: number; z0: number; anchor: Point }
  /** A long press opened the build menu: the finger picks a tower by sliding onto it. */
  | { type: "drag"; sx: number; sy: number; moved: boolean };

const pointers = new Map<number, Point>();
let gesture: Gesture | null = null;

/** How long a still press on an empty spot takes to open its build menu, in ms. */
const LONG_PRESS = 280;
let pressTimer: ReturnType<typeof setTimeout> | null = null;
/** The build button the dragging finger is over. */
let hot: HTMLButtonElement | null = null;

function setHot(b: HTMLButtonElement | null): void {
  if (b === hot) return;
  hot?.classList.remove("hot");
  hot = b;
  hot?.classList.add("hot");
}

function cancelPress(): void {
  if (pressTimer) clearTimeout(pressTimer);
  pressTimer = null;
}

/** A press held still on an empty spot: its build menu opens round it, the camera stays put (it's under the finger). */
function longPress(sx: number, sy: number): void {
  pressTimer = null;
  const g = gesture;
  if (g?.type !== "pan" || g.moved || pointers.size !== 1 || S.phase !== "play") return;
  const spot = spotAt(sx, sy);
  if (!spot) return;
  const s = view.spot;
  if (!s || s.x !== spot.x || s.y !== spot.y || s.gate !== spot.gate) {
    closePopover();
    openBuild(spot);
  }
  gesture = { type: "drag", sx, sy, moved: false };
  navigator.vibrate?.(8);
}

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

/** The house or tower under a tap, if any. */
function itemAt(sx: number, sy: number): Upgradable | null {
  const w = toWorld(sx, sy);
  const reach = TAP_PX / cam.z;
  if (
    Math.hypot(w.x, w.y) <= Math.max(DEPOT_RADIUS, reach) &&
    !S.towerAt.has(key(Math.round(w.x), Math.round(w.y)))
  )
    return S.depot;
  return towerNear(sx, sy);
}

function tap(sx: number, sy: number): void {
  if (S.phase !== "play") return;
  const w = toWorld(sx, sy);
  const item = itemAt(sx, sy);
  const spot = item ? null : spotAt(sx, sy);
  if (view.pick || view.spot) {
    // a menu is open: another tower, the house or an empty spot switches to it (same zoom, the camera just
    // moves), the same one closes it, a tap on nothing deselects and zooms back out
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
  // overview: a tap near the road just zooms in there; edit: a tap on nothing zooms back out
  if (!view.edit) {
    if (editableNear(w, Math.max(1, TAP_PX / cam.z))) enterEdit(w);
    return;
  }
  overview();
}

/** Canvas gestures: pan, pinch and wheel zoom, and taps (placed towers don't move). */
export function bindPointer(): void {
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stopCamera();
    if (pointers.size === 1) {
      // a placed tower stays put: pressing on one is a tap (its menu) or the start of a pan, like anywhere else
      gesture = {
        type: "pan",
        sx: e.clientX,
        sy: e.clientY,
        cx: cam.x,
        cy: cam.y,
        moved: false,
      };
      // still on an empty spot for a moment: its build menu (not on a tower or the house: those only tap)
      cancelPress();
      if (S.phase === "play" && !itemAt(e.clientX, e.clientY) && spotAt(e.clientX, e.clientY)) {
        const { clientX: x, clientY: y } = e;
        pressTimer = setTimeout(() => longPress(x, y), LONG_PRESS);
      }
    } else if (pointers.size === 2) {
      cancelPress();
      setHot(null);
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
    } else if (g.type === "drag") {
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 8) g.moved = true;
      setHot(buildButtonAt(e.clientX, e.clientY));
    } else if (g.type === "pan") {
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 8) {
        g.moved = true;
        cancelPress();
      }
      if (g.moved) {
        cam.x = g.cx - dx / cam.z;
        cam.y = g.cy - dy / cam.z;
      }
    }
  });

  function end(e: PointerEvent, cancel: boolean): void {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    const g = gesture;
    cancelPress();
    if (g?.type === "pan" && !g.moved && !cancel && pointers.size === 0)
      tap(e.clientX, e.clientY);
    if (g?.type === "drag") {
      // let go on a tower: build it; held without sliding: the menu stays open to tap; slid off it: it closes
      const b = cancel ? null : buildButtonAt(e.clientX, e.clientY);
      setHot(null);
      if (b && !b.disabled) buildPicked(b.dataset.t as TowerType);
      else if (g.moved || cancel) closePopover();
    }
    if (g?.type === "pinch") syncEdit();
    if (pointers.size === 1) {
      const p = [...pointers.values()][0];
      gesture = {
        type: "pan",
        sx: p.x,
        sy: p.y,
        cx: cam.x,
        cy: cam.y,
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
