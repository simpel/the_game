// Web Audio plumbing: one context, a master volume and limiter, mute, and per-sound throttling.
// Browsers only let audio start after the player's first tap or key, so the context is created then.
import { store } from '../core/storage';

let ctx: AudioContext | null = null;
let master: GainNode;
let noiseBuffer: AudioBuffer;

const VOLUME = 0.6;
let muted = store.getItem('muted') === '1';

export const isMuted = (): boolean => muted;

export function setMuted(m: boolean): void {
  muted = m;
  store.setItem('muted', m ? '1' : '0');
  if (ctx) master.gain.setTargetAtTime(m ? 0 : VOLUME, ctx.currentTime, 0.02);
}

/** Creates (or resumes) the audio context. Call from a user gesture the browser counts as one (index.ts). */
export function unlock(): void {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : VOLUME;
    const limiter = ctx.createDynamicsCompressor(); // many sounds at once never clip
    limiter.threshold.value = -12;
    limiter.ratio.value = 8;
    master.connect(limiter).connect(ctx.destination);
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') void ctx.resume(); // iOS also has 'interrupted', after a call
}

/** Silence in a background tab; back on return. */
export function setBackground(hidden: boolean): void {
  if (!ctx) return;
  if (hidden) void ctx.suspend();
  else void ctx.resume();
}

const lastPlayed = new Map<string, number>();

/**
 * True if sound `name` may play now: at most once per `gap` seconds, so a row of towers
 * firing together reads as one rhythm instead of noise.
 */
export function allow(name: string, gap: number): boolean {
  if (!ctx || ctx.state !== 'running' || muted) return false;
  const now = ctx.currentTime;
  if (now - (lastPlayed.get(name) ?? -1) < gap) return false;
  lastPlayed.set(name, now);
  return true;
}

export interface Tone {
  freq: number;
  /** Glide to this frequency over the sound's length. */
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  /** Seconds from now. */
  at?: number;
}

/** One enveloped oscillator note. */
export function tone({ freq, to, dur, type = 'sine', gain = 0.1, attack = 0.005, at = 0 }: Tone): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export interface Noise {
  dur: number;
  /** Filter centre / cutoff in Hz, optionally gliding to `to`. */
  freq: number;
  to?: number;
  filter?: BiquadFilterType;
  q?: number;
  gain?: number;
  attack?: number;
  at?: number;
}

/** A filtered noise burst: thumps, rumbles, shimmer. */
export function noise({ dur, freq, to, filter = 'lowpass', q = 1, gain = 0.1, attack = 0.005, at = 0 }: Noise): void {
  if (!ctx) return;
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(env).connect(master);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + dur + 0.02);
}
