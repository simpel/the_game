// The sound of each moment, synthesized: soft sines and triangles, filtered noise for earth and impacts.
// Notes come from one pentatonic scale so overlapping sounds stay consonant.
import type { EnemyType, TowerType } from '../core/types';
import { allow, noise, tone } from './engine';

/** C major pentatonic, C5 up. */
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
const note = (i: number) => SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];

/** Each tower type has its own voice, matching its shape and role. */
export const fireSounds: Record<TowerType | 'guard', () => void> = {
  gun: () => allow('gun', 0.07) && tone({ freq: 1046.5, to: 784, dur: 0.06, type: 'triangle', gain: 0.07 }),
  guard: () => allow('guard', 0.1) && tone({ freq: 784, to: 587, dur: 0.07, type: 'triangle', gain: 0.07 }),
  burst: () => {
    if (!allow('burst', 0.12)) return;
    tone({ freq: 220, to: 110, dur: 0.12, gain: 0.12 });
    noise({ dur: 0.08, freq: 900, gain: 0.04 });
  },
  healer: () => {
    if (!allow('healer', 0.3)) return;
    tone({ freq: 659.25, to: 987.77, dur: 0.28, type: 'sine', gain: 0.05, attack: 0.03 }); // a soft rising chime
  },
  frost: () => {
    if (!allow('frost', 0.2)) return;
    tone({ freq: 1318.5, to: 1046.5, dur: 0.35, gain: 0.04, attack: 0.02 });
    noise({ dur: 0.3, freq: 5000, filter: 'bandpass', q: 3, gain: 0.03, attack: 0.03 });
  },
  long: () => {
    if (!allow('long', 0.15)) return;
    tone({ freq: 1568, to: 392, dur: 0.22, type: 'triangle', gain: 0.08 });
    tone({ freq: 784, to: 196, dur: 0.25, gain: 0.05 });
  },
  gate: () => allow('gate', 0.1) && tone({ freq: 698, to: 523, dur: 0.07, type: 'triangle', gain: 0.06 }),
};

export function impact(): void {
  if (!allow('impact', 0.08)) return;
  noise({ dur: 0.18, freq: 1200, to: 300, gain: 0.08 });
  tone({ freq: 140, to: 70, dur: 0.15, gain: 0.08 });
}

export function kill(type: EnemyType): void {
  if (type === 'boss') {
    [0, 2, 4, 5].forEach((n, i) => tone({ freq: note(n), dur: 0.3, type: 'triangle', gain: 0.09, at: i * 0.09 }));
    noise({ dur: 0.6, freq: 800, to: 150, gain: 0.08 });
    return;
  }
  if (!allow('kill', 0.035)) return;
  // a soft pop on a random scale note: a stream of kills becomes a little melody
  tone({ freq: note(Math.floor(Math.random() * 5) + 2), dur: 0.09, gain: 0.06 });
}

/**
 * One beat of the shield alarm, repeated by the simulation (see tickAlarm) faster as
 * the shield drops. Louder, higher and sharper with danger: a soft blip → an urgent beep.
 */
export function alarm(danger: number): void {
  if (!allow('alarm', 0.2)) return;
  // a double beep (beep-beep), clearly above the battle even early on
  const freq = 660 + danger * 330;
  const gain = 0.1 + danger * 0.08;
  const len = 0.09 - danger * 0.03;
  for (const at of [0, len * 1.6]) {
    tone({ freq, dur: len, type: 'triangle', gain, attack: 0.004, at });
    tone({ freq: freq * 2, dur: len, type: 'sine', gain: gain * 0.35, attack: 0.004, at }); // edge so it cuts through
  }
}

export const jammed = (): void => void (allow('jam', 0.15) && tone({ freq: 150, dur: 0.12, type: 'square', gain: 0.025 }));

export function placed(): void {
  tone({ freq: note(2), dur: 0.08, gain: 0.08 });
  tone({ freq: note(4), dur: 0.12, gain: 0.08, at: 0.06 });
}

export function removed(): void {
  tone({ freq: note(4), dur: 0.08, gain: 0.07 });
  tone({ freq: note(1), dur: 0.12, gain: 0.07, at: 0.06 });
}

/** A wave sets off: two low notes, a call. */
export function waveStart(): void {
  tone({ freq: note(2) / 2, dur: 0.14, type: 'triangle', gain: 0.08 });
  tone({ freq: note(0) / 2, dur: 0.3, type: 'triangle', gain: 0.08, at: 0.16 });
}

/** Lives back: a soft rising triad. */
export function healed(): void {
  [0, 2, 4].forEach((n, i) => tone({ freq: note(n + 4), dur: 0.18, type: 'sine', gain: 0.06, at: i * 0.07 }));
}

export function upgradeDone(): void {
  [0, 2, 4].forEach((n, i) => tone({ freq: note(n + 2), dur: 0.14, gain: 0.07, at: i * 0.06 }));
}

export function goal(): void {
  tone({ freq: note(4), dur: 0.5, gain: 0.07, attack: 0.01 });
  tone({ freq: note(7), dur: 0.7, gain: 0.05, attack: 0.01, at: 0.12 });
}

export function roadGrew(): void {
  tone({ freq: 330, to: 660, dur: 0.45, gain: 0.05, attack: 0.05 });
  noise({ dur: 0.4, freq: 400, to: 1600, filter: 'bandpass', q: 2, gain: 0.03, attack: 0.05 });
}

export const dug = (): void => void (allow('dug', 0.12) && noise({ dur: 0.07, freq: 700, filter: 'bandpass', q: 2, gain: 0.05 }));

export function tunnelOpen(): void {
  noise({ dur: 0.7, freq: 300, to: 80, gain: 0.14, attack: 0.04 });
  tone({ freq: 98, to: 65, dur: 0.6, gain: 0.1 });
}

/** Something ran into a gate: a dull metal clang. */
export function gateHit(): void {
  if (!allow('gateHit', 0.12)) return;
  tone({ freq: 220, to: 180, dur: 0.18, type: 'square', gain: 0.05 });
  noise({ dur: 0.12, freq: 1800, to: 600, gain: 0.06 });
}

/** The sonic bomb: a deep boom with a falling hiss behind it. */
export function sonic(): void {
  tone({ freq: 110, dur: 1.1, type: 'sine', gain: 0.2, attack: 0.005 });
  noise({ dur: 1.2, freq: 2400, to: 80, gain: 0.14 });
}

export function banner(): void {
  if (!allow('banner', 0.5)) return;
  tone({ freq: note(3), dur: 0.35, gain: 0.05, attack: 0.01 });
}

export function gameOver(): void {
  [4, 2, 0].forEach((n, i) => tone({ freq: note(n) / 2, dur: 0.5, type: 'triangle', gain: 0.1, at: i * 0.22 }));
}
