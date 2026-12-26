// Umami, on our own server: page views and a few events, with no cookies. No session recorder and no heatmaps.
// Visits and events are anonymous until the player says yes (ui/Consent.tsx; /privacy changes the answer). Then they carry
// the account's id (`identify`), guests' too: a guest is one user per device, someone signed in by email one user on all
// of theirs. Never names or emails.
// Built app only, and sent only from the live address (`data-domains`).
import { SITE } from '../app/site';
import { store } from '../core/storage';
import { isApp } from '../platform/env';

const tracked = import.meta.env.PROD && !isApp; // the apps' events: not yet

/** The tracker's script tag, for the document head (routes/__root.tsx). */
export const TRACKER = tracked
  ? [{ src: 'https://stats.heybibi.se/script.js', defer: true, 'data-website-id': '79cd27a3-1107-4089-a77e-27382f7839d4', 'data-domains': new URL(SITE).hostname }]
  : [];

interface Events {
  /** A run's first moment on the game screen. */
  'game-started': { mode: string };
  /** The house fell, or the player ended the run from the pause dialog (closing the tab isn't seen). */
  'game-ended': { mode: string; reason: 'lost' | 'quit'; wave: number; road: number; seconds: number };
  /** The button on the game-over screen. */
  'play-again': { mode: string };
  /** First sign-in by email with this address. Guest accounts, made silently for everyone, don't count. */
  'account-created': undefined;
  /** Sign-in by email to an account that existed already. */
  'signed-in': undefined;
}

type Umami = { track: (name: string, data?: object) => void; identify: (id: string) => void };
const umami = (): Umami | undefined => (window as { umami?: Umami }).umami;

export function track<K extends keyof Events>(name: K, ...[data]: Events[K] extends undefined ? [] : [Events[K]]): void {
  whenReady((u) => u.track(name, data));
}

const KEY = 'consent';
/** The player's answer about their id, or null before there is one. */
export const consent = (): 'yes' | 'no' | null => {
  const v = store.getItem(KEY);
  return v === 'yes' || v === 'no' ? v : null;
};

export function setConsent(yes: boolean): void {
  store.setItem(KEY, yes ? 'yes' : 'no');
  sendId();
  dispatchEvent(new Event('consent'));
  // the tracker can't forget an id: a fresh page without it, once the switch has slid over
  if (!yes && sent) setTimeout(() => location.reload(), 250);
}

/** The account playing now, and the one the tracker was told. */
let current = '';
let sent = '';
/** Ties what follows to this account, once the player has said yes. */
export function identify(id: string): void {
  current = id;
  sendId();
}

function sendId(): void {
  if (!current || current === sent || consent() !== 'yes') return;
  const id = (sent = current);
  whenReady((u) => u.identify(id));
}

function whenReady(send: (u: Umami) => void): void {
  if (!tracked) return;
  const go = (): void => {
    const u = umami();
    if (u) send(u); // none: blocked, or offline
  };
  if (umami() || document.readyState === 'complete') go();
  else addEventListener('load', go, { once: true }); // the script is still on its way
}
