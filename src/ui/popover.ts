// The ring menus' layout and actions: the tower and house menu, and the build menu on an empty spot. Where the
// ring goes, the camera's box for it, and what its buttons do. The buttons themselves are React (game/Popover.tsx).
import {
  DEPOT_RADIUS,
  ROAD_WIDTH,
  SONIC_LEAD,
  WALL_GAP,
} from "../config/balance";
import { emit } from "../core/events";
import { roadLength, S } from "../core/state";
import { roadPos } from "../world/road";
import type { Point, TowerType, Upgradable } from "../core/types";
import { cam, cameraGoal, cameraMoving, fitCamera, restLens } from "../render/camera";
import { house } from "../render/house";
import { lens, project, screen, toMap } from "../render/canvas";
import * as act from "../sim/log";
import * as motion from "./motion";
import gsap from "gsap";
import { flushSync } from "react-dom";
import { view, type Spot } from "./view";
import { standAt } from "../towers/gate";

/** Bumped on every open, so the menu (game/Popover.tsx) mounts afresh: its own arc and entrance. */
export let popKey = 0;

export function openPopover(t: Upgradable): void {
  view.pick = t;
  view.spot = null;
  view.focus = null;
  popKey++;
  // rendered now, not on React's schedule: the camera (input/modes focusItem) centres the menu's laid-out span next
  flushSync(() => emit("changed"));
}

/** The build menu on an empty spot: every tower that can stand there. */
export function openBuild(spot: Spot): void {
  view.pick = null;
  view.spot = spot;
  view.focus = null;
  popKey++;
  flushSync(() => emit("changed"));
}

export function closePopover(): void {
  if (!view.pick && !view.spot) return;
  view.pick = null;
  view.spot = null;
  emit("changed");
}

/** Where the open menu's item stands (a gate on its tunnel's curve, off its cell), or null with no menu open. */
function menuAnchor(): Point | null {
  if (view.pick) return standAt(view.pick);
  const s = view.spot;
  if (!s) return null;
  return s.gate ? standAt({ x: s.x, y: s.y, type: "gate" }) : { x: s.x, y: s.y };
}

/** Builds the picked kind on the open build spot; the new tower shows its range for a moment. */
export function buildPicked(type: TowerType): void {
  const s = view.spot;
  if (!s) return;
  const t = act.place(s.x, s.y, type);
  closePopover();
  if (t) view.focus = { tower: t, until: S.clock + 1.4 };
  emit("changed");
}

/** Buys a tower type from the build menu, which stays open: the same button now builds it. */
export function unlockPicked(type: TowerType): void {
  act.unlock(type);
}

/**
 * The menu has just been rendered: lay it out where the camera is heading, fixed there until the camera lands.
 * `instant` (the build menu): it comes out at once, the map glides in under it; else it waits, hidden, for the camera.
 */
export function popoverOpened(instant = false): void {
  menuSettling = true;
  positionPopover(true);
  if (instant) {
    menuWaiting = false;
    const buttons = menuButtons();
    motion.menuIn(
      buttons,
      layout!.at.map((q) => ({ x: -q.x, y: -q.y })),
    );
    return;
  }
  gsap.set(menuButtons(), { autoAlpha: 0 });
  menuWaiting = true;
}


/** Half a menu button's width, in px (see #pop .pb in style.css). */
const BUTTON = 28;
/** Button centres sit this far out from the edge of what was picked, in px: the same for every menu. */
const RING = 2 * BUTTON + 20;
/** How far the ring may widen (× RING) to keep every button off the road; the first that does is used. */
const RING_GROWTH = [1, 1.4, 1.8, 2.3, 2.9];
/** The widening picked on open, kept while the menu is open. */
let ringGrow = 1;
const SPACING = 22; // between neighbouring buttons on the ring
export const MENU_MARGIN = { side: 12, top: 72, bottom: 24 };
const MARGIN = MENU_MARGIN; // screen edges, the HUD on top

/** The menu's buttons, in arc order (game/Popover.tsx renders them in this order). */
const menuButtons = (): HTMLElement[] =>
  Array.from(document.querySelectorAll<HTMLElement>("#pop .pb"));

/** How far the house reaches from its centre, in cells: its farthest corner, raised by its ground floor. */
function houseReach(): number {
  const look = house();
  const far = Math.max(...look.ground.outline.map((q) => Math.hypot(q.x, q.y)));
  // the wall rings the house further out (it is drawn while built or being built)
  const walled = S.depot.upgrades.walls > 0 || S.depot.job?.branch === "walls";
  return Math.max(
    DEPOT_RADIUS,
    far + (walled ? WALL_GAP + 0.15 : look.ground.rise),
  );
}

/** Where the arc's middle points from the picked item (radians, 0 = right). The only thing chosen per open (the
 * ring's radius and the buttons' spacing are fixed); kept while open. */
let heading = 0;
/** The menu is laid out but waits, hidden, for the camera to arrive before it comes out. */
let menuWaiting = false;
/** The menu stays where the camera is heading (fixed on screen) until the camera lands. */
let menuSettling = false;
/** Zoom the arc was laid out at. Later zooms scale the whole menu, so it lies on the ground. */
let layoutZ = 1;
/** The last arc laid out, relative to the picked item in px: button centres, label widths and sides, the item's reach. */
let layout: {
  at: { x: number; y: number }[];
  tags: number[];
  clearOf: number;
} | null = null;

type Side = "r" | "l" | "t" | "b";
/** Where button q's label goes: outward from the item. Near the top or bottom of the ring it sits above or below the
 * button (beside it, it would run into the next button round the ring); elsewhere right or left. */
function tagSide(q: { x: number; y: number }): Side {
  if (Math.abs(q.x) < 0.5 * Math.hypot(q.x, q.y)) return q.y < 0 ? "t" : "b";
  return q.x < 0 ? "l" : "r";
}
const TAG_H = 14; // a label's height, px (11px caps)
const TAG_GAP = 6; // between a button and a label above or below it

/** A label's box beside button q (px, relative to the item), on the side `tagSide` gives. */
function tagBox(q: { x: number; y: number }, w: number) {
  const side = tagSide(q);
  if (side === "t" || side === "b") {
    const y0 = side === "t" ? q.y - BUTTON - TAG_GAP - TAG_H : q.y + BUTTON + TAG_GAP;
    return { x0: q.x - w / 2, x1: q.x + w / 2, y0, y1: y0 + TAG_H };
  }
  const x0 = side === "r" ? q.x + BUTTON + 12 : q.x - BUTTON - 12 - w;
  return { x0, x1: x0 + w, y0: q.y - 10, y1: q.y + 10 };
}

/**
 * The box the open menu and its item cover, in px relative to the item's centre: the item, every
 * button and every label. The camera centres it, so item and menu sit in the middle of the screen together.
 */
export function menuSpan(): {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
} | null {
  if ((!view.pick && !view.spot) || !layout) return null;
  const { at, tags, clearOf } = layout;
  const box = { x0: -clearOf, x1: clearOf, y0: -clearOf, y1: clearOf };
  at.forEach((q, i) => {
    const t = tags[i] ? tagBox(q, tags[i]) : null;
    box.x0 = Math.min(box.x0, q.x - BUTTON, t?.x0 ?? Infinity);
    box.x1 = Math.max(box.x1, q.x + BUTTON, t?.x1 ?? -Infinity);
    box.y0 = Math.min(box.y0, q.y - BUTTON, t?.y0 ?? Infinity);
    box.y1 = Math.max(box.y1, q.y + BUTTON, t?.y1 ?? -Infinity);
  });
  return box;
}

/** Button centres on an arc of radius R whose middle points along `h`, ordered top to bottom. */
function arc(n: number, R: number, da: number, h: number) {
  const dir = Math.cos(h) >= 0 ? 1 : -1; // top to bottom on either side
  return Array.from({ length: n }, (_, i) => {
    const a = h + dir * (i - (n - 1) / 2) * da;
    return { x: Math.cos(a) * R, y: Math.sin(a) * R };
  });
}

/** Road centreline points every half cell, for keeping the menu off the road. */
function roadSamples(): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let d = 0; d <= roadLength(); d += 0.5) out.push(roadPos(d));
  return out;
}

/** The map point `q` px on screen from the map point `base`, with the camera at rest. */
function onMap(base: Point, q: Point, z: number): Point {
  const d = toMap(q.x / z, q.y / z, restLens().spin);
  return { x: base.x + d.x, y: base.y + d.y };
}

/**
 * How bad an arc at heading h would be: buttons and labels over the road or other towers, or off
 * screen, cost most; then a slight wish for the right, then the left (labels read best beside the item).
 */
function arcCost(
  self: Upgradable | null,
  base: Point,
  p: { x: number; y: number },
  z: number,
  at: { x: number; y: number }[],
  tags: number[],
  road: { x: number; y: number }[],
  h: number,
): number {
  // sample points: each button's centre and rim (a button over the road hides it: weighs most), then its label
  const pts: { x: number; y: number; button: boolean }[] = [];
  at.forEach((q, i) => {
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.7, 0.7],
      [-0.7, 0.7],
      [0.7, -0.7],
      [-0.7, -0.7],
    ])
      pts.push({ x: q.x + dx * BUTTON, y: q.y + dy * BUTTON, button: true });
    if (tags[i]) {
      const b = tagBox(q, tags[i]);
      for (let x = b.x0; x <= b.x1; x += 16) pts.push({ x, y: (b.y0 + b.y1) / 2, button: false });
    }
  });
  const roadR = ROAD_WIDTH / 2 + 0.1;
  let cost = 0;
  // a label running into another button or label is the worst: an arc heading up or down puts labels
  // across their neighbours, so those headings lose unless nothing else fits
  const boxes = at.map((q) => ({
    x0: q.x - BUTTON,
    x1: q.x + BUTTON,
    y0: q.y - BUTTON,
    y1: q.y + BUTTON,
  }));
  const labels = at.map((q, i) => (tags[i] ? tagBox(q, tags[i]) : null));
  const hit = (
    a: { x0: number; x1: number; y0: number; y1: number },
    b: typeof a,
  ) => a.x0 < b.x1 + 4 && b.x0 < a.x1 + 4 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2;
  labels.forEach((l, i) => {
    if (!l) return;
    boxes.forEach((b, j) => j !== i && hit(l, b) && (cost += 20));
    labels.forEach((m, j) => j > i && m && hit(l, m) && (cost += 20));
  });
  for (const q of pts) {
    const sx = p.x + q.x;
    const sy = p.y + q.y;
    if (
      sx < MARGIN.side ||
      sx > screen.width - MARGIN.side ||
      sy < MARGIN.top ||
      sy > screen.height - MARGIN.bottom
    )
      cost += 1; // the camera centres the menu afterwards, so the edges matter less than the road
    const w = onMap(base, q, z);
    if (
      road.some(
        (r) =>
          Math.abs(r.x - w.x) < roadR + 0.25 &&
          Math.abs(r.y - w.y) < roadR + 0.25 &&
          Math.hypot(r.x - w.x, r.y - w.y) < roadR + 0.25,
      )
    )
      cost += q.button ? 8 : 2; // never a button over the road if any heading keeps it clear
    if (S.towers.some((o) => o !== self && Math.hypot(o.x - w.x, o.y - w.y) < 0.5))
      cost += 1;
  }
  return cost + 0.4 * (1 - Math.cos(h)) + 0.3 * Math.abs(Math.sin(h));
}

/** How many buttons of an arc would sit over the road (centre within the road's half width and a bit). */
function buttonsOnRoad(base: Point, z: number, at: { x: number; y: number }[], road: { x: number; y: number }[]): number {
  const r = ROAD_WIDTH / 2 + BUTTON / z;
  return at.filter((q) => {
    const w = onMap(base, q, z);
    return road.some((p) => Math.abs(p.x - w.x) < r && Math.abs(p.y - w.y) < r && Math.hypot(p.x - w.x, p.y - w.y) < r);
  }).length;
}

/**
 * The menu: the buttons on a ring round the tower, house or build spot, always the same distance out and the same
 * spacing apart; only where the arc starts changes, picked on open to keep buttons and labels off the road, other
 * towers and the screen edges (right if nothing is in the way), labels on the outside. The camera then centres item
 * and menu together (input/modes). Runs every frame, so it follows the camera.
 */
export function positionPopover(opening = false): void {
  const t = view.pick;
  const stand = menuAnchor();
  const pop = document.getElementById("pop");
  if (!stand || !pop) return;
  // where the item will be once the camera has centred it: the menu waits there, it doesn't chase the camera
  // once it is out, it is fixed to the ground: the current camera places it and its zoom scales it
  const goal = opening || menuSettling ? cameraGoal() : cam;
  if (opening) layoutZ = goal.z;
  const k = goal.z / layoutZ;
  const onScreen = project((stand.x - goal.x) * goal.z, (stand.y - goal.y) * goal.z, opening || menuSettling ? restLens() : lens);
  const p = { x: onScreen.dx + screen.width / 2, y: onScreen.dy + screen.height / 2 };
  const buttons = menuButtons();
  const tags = buttons.map(
    (b) => (b.querySelector(".tag") as HTMLElement | null)?.offsetWidth ?? 0,
  );
  const reach = t?.kind === "depot" ? houseReach() : t ? 0.4 : 0.25;
  const clearOf = reach * layoutZ; // the house, tower or spot, in px
  const step = 2 * BUTTON + SPACING; // centre to centre along the ring
  if (opening) {
    // the ring keeps its spacing; if no heading keeps every button off the road (a spot right by the road with
    // many buttons wraps most of the way round), the ring widens step by step, so the arc spans less of a circle
    const road = roadSamples();
    let fewest = Infinity;
    for (const grow of RING_GROWTH) {
      const R = clearOf + RING * grow;
      let best = Infinity;
      let bestH = 0;
      for (let i = 0; i < 36; i++) {
        const h = (i / 36) * 2 * Math.PI;
        const c = arcCost(t, stand, p, layoutZ, arc(buttons.length, R, step / R, h), tags, road, h);
        if (c < best) ((best = c), (bestH = h));
      }
      const hits = buttonsOnRoad(stand, layoutZ, arc(buttons.length, R, step / R, bestH), road);
      if (hits < fewest) ((fewest = hits), (heading = bestH), (ringGrow = grow));
      if (!hits) break;
    }
  }
  const R = clearOf + RING * ringGrow;
  const at = arc(buttons.length, R, step / R, heading);
  layout = { at, tags, clearOf };
  pop.style.left = Math.round(p.x) + "px";
  pop.style.top = Math.round(p.y) + "px";
  pop.style.transform = `scale(${k})`;
  buttons.forEach((b, i) => {
    // left/top, not translate or transform: GSAP owns the transform for the entrance, and it would
    // absorb a CSS translate into its own (the offset then counts twice until it clears)
    b.style.left = `${Math.round(at[i].x) - BUTTON}px`; // rounded: CSS rejects 1e-15
    b.style.top = `${Math.round(at[i].y) - BUTTON}px`;
    const side = tagSide(at[i]); // the label on the outside: .tl left, .tt above, .tu under, else right
    b.classList.toggle("tl", side === "l");
    b.classList.toggle("tt", side === "t");
    b.classList.toggle("tu", side === "b");
  });
  // the camera has landed: the discs fly out from the item's centre, one after another
  if (menuSettling && !opening && !cameraMoving()) {
    menuSettling = false;
    if (menuWaiting) {
      menuWaiting = false;
      motion.menuIn(
        buttons,
        at.map((q) => ({ x: -q.x, y: -q.y })),
      );
    }
  }
}

/** Heals the house; the ring stays open so it can be tapped again. */
export function healPicked(): void {
  const t = view.pick;
  if (t) act.repair(t);
}

/**
 * The house's sonic bomb: the menu closes (an open menu freezes the game), the view zooms out to the whole
 * map, and the wave leaves the house once it is there (the lead is game time, so it scales with fast mode).
 */
export function sonicPicked(): void {
  if (!act.sonic(SONIC_LEAD * S.speed)) return;
  view.edit = false;
  closePopover();
  fitCamera();
}

/**
 * The house's helicopter: launched, the menu closes and the view zooms out to watch it fly; shot down, the
 * same button builds a new one and the menu stays open.
 */
export function heliPicked(): void {
  const rebuild = S.heli?.state === "down";
  if (!act.heli() || rebuild) return;
  view.edit = false;
  closePopover();
  fitCamera();
}

/** "sell": the picked tower goes, half its cost comes back. */
export function removePicked(): void {
  const t = view.pick;
  if (!t || t.kind === "depot") return;
  act.sell(t);
  closePopover();
  // back out to the whole map (as overview() in input/modes, which imports this file)
  view.edit = false;
  fitCamera();
  emit("changed");
}
