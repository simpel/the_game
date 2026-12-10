// The time button: a pie grows through the break like a clock, its centre
// shows the wave number (dark while paused), and a badge shows the early-send coins. Tapping it drops a column of
// Pause · Play · Fast · Next wave. Next wave carries the coins for sending it early. The button and menu are React
// (game/Hud.tsx); this holds the modes and the per-frame pie.
import { FIRST_BREAK, WAVE_BREAK } from "../config/balance";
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

/** Per frame: a pie grows through the break like a clock hand sweeping, full when the next wave comes. */
export function tickClock(): void {
  // in a break it grows like a clock toward the next wave; during a wave it shows what is left of the wave(s)
  // running, shrinking as enemies fall (sent-early waves add to it)
  let fill = 0;
  if (S.phase === "play" && S.waveState === "break") {
    const total = S.wave === 0 ? FIRST_BREAK : WAVE_BREAK;
    fill = total > 0 ? 1 - Math.min(1, Math.max(0, S.breakLeft) / total) : 1; // no break: new road drawing out
  } else if (S.phase === "play")
    fill = S.wavePeak > 0 ? Math.min(1, enemiesLeft() / S.wavePeak) : 0;
  const pie = document.getElementById("clockFill");
  if (pie) pie.style.strokeDasharray = `${fill * 100} 100`;
}
