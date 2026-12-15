// The time button: a ring round its edge fills through the countdown like a clock, its centre
// shows the wave number (dark while paused). Tapping it drops a column of
// Pause · Play · Fast · Next wave. Next wave carries the coins for sending it early. The button and menu are React
// (game/Hud.tsx); this holds the modes and the per-frame ring.
import { emit } from "../core/events";
import { S } from "../core/state";
import { enemiesLeft } from "../sim/waves";
import {
  FastForward,
  Pause,
  Play,
  SkipForward,
  type LucideIcon,
} from "lucide-react";

type Mode = "pause" | "play" | "fast";
const ICONS: Record<Mode | "next", LucideIcon> = {
  pause: Pause,
  play: Play,
  fast: FastForward,
  next: SkipForward,
};
const LABELS: Record<Mode | "next", string> = {
  pause: "Pause",
  play: "Play",
  fast: "Fast",
  next: "Next wave",
};

const mode = (): Mode => (S.paused ? "pause" : S.speed > 1 ? "fast" : "play");

export function setMode(m: Mode): void {
  if (S.phase !== "play") return;
  S.paused = m === "pause";
  if (m !== "pause") S.speed = m === "fast" ? 2 : 1;
  emit("changed");
}

export const togglePause = (): void =>
  setMode(S.paused ? (S.speed > 1 ? "fast" : "play") : "pause");
export const toggleFast = (): void =>
  setMode(mode() === "fast" ? "play" : "fast");

export const timeMode = mode;
export const TIME_ICONS = ICONS;
export const TIME_LABELS = LABELS;
export type TimeMode = Mode;

/**
 * How close the next coin is, 0 → 1: coins come as a wave's health comes off (sim/purse.ts), so of every open purse
 * still owing coins, the one nearest its next coin.
 */
export function coinProgress(): number {
  let best = 0;
  for (const p of S.purses) {
    if (p.paid >= p.coins || p.total <= 0) continue;
    best = Math.max(best, Math.min(1, Math.max(0, (p.coins * p.removed) / p.total - p.paid)));
  }
  return best;
}

/** Per frame: the ring round the coin button eases toward how close the next coin is; it empties when one lands. */
let coinShown = 0;
export function tickCoin(): void {
  const want = S.phase === "play" ? coinProgress() : 0;
  coinShown = want < coinShown - 0.5 ? want : coinShown + (want - coinShown) * 0.2; // a coin paid: snap back to empty
  const ring = document.getElementById("coinFill");
  if (ring) ring.style.strokeDasharray = `${coinShown * 100} 100`;
}

/** Per frame: the ring fills through the countdown like a clock hand sweeping, full when the next wave comes. */
export function tickClock(): void {
  // counting down (the last wave is all on the road) it grows like a clock toward the next wave; while a wave is
  // still coming out it shows what is left on the road, shrinking as enemies fall
  let fill = 0;
  if (S.phase === "play" && S.breakTotal > 0)
    fill = 1 - Math.min(1, Math.max(0, S.breakLeft) / S.breakTotal);
  else if (S.phase === "play")
    fill = S.wavePeak > 0 ? Math.min(1, enemiesLeft() / S.wavePeak) : 0;
  const pie = document.getElementById("clockFill");
  if (pie) pie.style.strokeDasharray = `${fill * 100} 100`;
}
