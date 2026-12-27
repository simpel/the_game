// Umami, on our own server: page views and a few events, with no cookies. No session recorder and no heatmaps.
// Visits and events are anonymous until the player says yes (ui/Consent.tsx; /privacy changes the answer). Then they carry
// the account's id (`identify`), guests' too: a guest is one user per device, someone signed in by email one user on all
// of theirs. Never names or emails.
// Built app only, and sent only from the live address (`data-domains`). The iPhone and iPad app sends the same
// themselves, tagged with the platform: they load no code from anywhere.
import { SITE } from '../app/site';
import { store } from '../core/storage';
import { device } from '../platform/device';
import { apiUrl, isApp } from '../platform/env';

const HOST = 'https://stats.joelsanden.se';
const WEBSITE = '79cd27a3-1107-4089-a77e-27382f7839d4';
const tracked = import.meta.env.PROD && (!isApp || apiUrl('') === SITE);

/** The tracker's script tag, for the document head (routes/__root.tsx). */
export const TRACKER = tracked && !isApp
  ? [{ src: `${HOST}/script.js`, defer: true, 'data-website-id': WEBSITE, 'data-domains': new URL(SITE).hostname }]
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
const umami = (): Umami | undefined => (isApp ? app : (window as { umami?: Umami }).umami);

/** What Umami's script does on the website, for the apps: one request each, and gone if it doesn't arrive. */
const visit = { cache: '', id: '' };
async function post(type: 'event' | 'identify', extra: object): Promise<void> {
  const payload = {
    website: WEBSITE, hostname: new URL(SITE).hostname, url: location.pathname, title: document.title, referrer: '',
    screen: `${screen.width}x${screen.height}`, language: navigator.language, tag: device.platform,
    ...(visit.id && { id: visit.id }), ...extra,
  };
  try {
    const res = await fetch(`${HOST}/api/send`, {
      method: 'POST', credentials: 'omit', keepalive: true,
      headers: { 'Content-Type': 'application/json', ...(visit.cache && { 'x-umami-cache': visit.cache }) },
      body: JSON.stringify({ type, payload }),
    });
    visit.cache = ((await res.json()) as { cache?: string }).cache ?? visit.cache;
  } catch {}
}
let queue = Promise.resolve(); // one at a time: the first answer says which visit the rest belong to
const line = (type: 'event' | 'identify', extra: object): void => void (queue = queue.then(() => post(type, extra)));
const app: Umami = {
  track: (name, data) => line('event', { name, data }),
  identify: (id) => {
    visit.id = id;
    line('identify', {});
  },
};
/** A screen opened in the apps (the website's script sees them by itself). */
export const viewed = (path: string): void => {
  if (tracked && isApp) line('event', { url: path });
};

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
