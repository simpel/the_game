// The iOS and Android apps' side of device.ts (Capacitor). Loaded by the apps only (client-app.tsx).
import { KeepAwake } from '@capacitor-community/keep-awake';
import { App } from '@capacitor/app';
import { Clipboard } from '@capacitor/clipboard';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { PushNotifications } from '@capacitor/push-notifications';
import { Share } from '@capacitor/share';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE_IOS, GOOGLE_WEB, type Provider } from '../auth/signInIds';
import { SITE } from '../app/site';
import { store } from '../core/storage';
import { linkPath } from './links';
import { device, type Haptic, type NativeApp } from './device';
import { ANDROID_GAMES, IOS_GAMES } from './gamesSetup';
import { ANDROID_PUSH } from './pushSetup';
import { updates } from './update';

const FEEL: Record<Haptic, () => Promise<void>> = {
  placed: () => Haptics.impact({ style: ImpactStyle.Light }),
  upgradeDone: () => Haptics.impact({ style: ImpactStyle.Medium }),
  hurt: () => Haptics.impact({ style: ImpactStyle.Heavy }),
  unlocked: () => Haptics.notification({ type: NotificationType.Success }),
  gameOver: () => Haptics.notification({ type: NotificationType.Error }),
};

const quiet = (): void => {}; // a phone without the feature: nothing to do about it

/** A picture as a file the share sheet can read: its address on the device. */
async function save(file: File): Promise<string> {
  const data = await new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done((r.result as string).split(',')[1]);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(file);
  });
  return (await Filesystem.writeFile({ path: file.name, data, directory: Directory.Cache })).uri;
}

/** The phone's sheet for one provider. The nonce ties the token to this one time: a copy of it is no use later. */
async function signIn(provider: Provider): Promise<{ token: string; nonce: string; code?: string } | null> {
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  try {
    if (provider === 'apple') await SocialLogin.initialize({ apple: { useProperTokenExchange: true } });
    else await SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB, iOSClientId: GOOGLE_IOS, iOSServerClientId: GOOGLE_WEB, skipAuthOnlyAuthorizationAfterSignIn: true } });
    const { result } = await SocialLogin.login({ provider, options: { nonce } });
    const token = 'idToken' in result ? result.idToken : null;
    if (!token) throw new Error('no token');
    return { token, nonce, code: 'authorizationCode' in result ? result.authorizationCode : undefined };
  } catch (e) {
    if ((e as { code?: string }).code === 'USER_CANCELLED') return null;
    throw e;
  }
}

const TOKEN_MS = 15_000;
/** Android's list of what the app may tell, in the phone's settings: one per switch (server/push.ts names them). */
const CHANNELS = [
  { id: 'passed', name: 'Road beaten', importance: 4 },
  { id: 'season', name: 'Weekly challenge', importance: 3 },
] as const;

const push: NonNullable<NativeApp['push']> = {
  async permission(ask) {
    const { receive } = await (ask ? PushNotifications.requestPermissions() : PushNotifications.checkPermissions());
    return receive === 'granted' || receive === 'denied' ? receive : 'prompt';
  },
  async token() {
    if (device.platform === 'android') for (const c of CHANNELS) await PushNotifications.createChannel(c);
    let over = (): void => {};
    try {
      return await new Promise<string>((done, fail) => {
        const got = PushNotifications.addListener('registration', (t) => done(t.value));
        const failed = PushNotifications.addListener('registrationError', (e) => fail(new Error(e.error)));
        const timer = setTimeout(() => fail(new Error('no token')), TOKEN_MS);
        over = () => {
          clearTimeout(timer);
          for (const l of [got, failed]) void l.then((h) => h.remove(), quiet);
        };
        void Promise.all([got, failed]).then(() => PushNotifications.register()).catch(fail);
      });
    } finally {
      over();
    }
  },
  onOpen(fn) {
    const open = (path: unknown): void => {
      const to = typeof path === 'string' && linkPath(SITE + path);
      if (to) fn(to);
    };
    void PushNotifications.addListener('pushNotificationActionPerformed', (a) => open((a.notification.data as { path?: unknown } | undefined)?.path));
    // iOS: the tap that started the app came before anyone listened (AppDelegate.swift)
    const first = store.getItem('openPath');
    if (first) store.removeItem('openPath');
    open(first);
  },
};

/** Ours, in the app projects: GamesPlugin.swift and GamesPlugin.java. */
const Games = registerPlugin<{
  signedIn(): Promise<{ signedIn: boolean }>;
  signIn(): Promise<{ signedIn: boolean }>;
  report(o: { board: string; score: number; feats: string[] }): Promise<void>;
  open(o: { board?: string }): Promise<void>;
}>('Games');

const games = ({ board, feats }: typeof IOS_GAMES): NativeApp['games'] =>
  board
    ? {
        signedIn: async () => (await Games.signedIn()).signedIn,
        signIn: async () => (await Games.signIn()).signedIn,
        report: (best, done) => Games.report({ board, score: best, feats: done.map((f) => feats[f]) }),
        open: (view) => Games.open(view === 'board' ? { board } : {}),
      }
    : null;

/** The link that started the app is followed once, not again when the page reloads. */
const OPENED = 'openedLink';

export function installNative(): void {
  const platform = Capacitor.getPlatform() as typeof device.platform;
  device.platform = platform;
  document.documentElement.dataset.platform = platform; // style.css: each platform's own controls

  // iOS: quiet with the silent switch, and over the player's own music
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = 'ambient';

  device.haptic = (kind) => void FEEL[kind]().catch(quiet);
  device.copy = (text) => Clipboard.write({ string: text });
  device.share = async (text, file) => {
    try {
      await Share.share({ text, files: file && [await save(file)] });
      return 'sent';
    } catch (e) {
      return /cancell?ed/i.test((e as Error).message) ? 'closed' : 'failed';
    }
  };

  device.updates = updates;
  device.app = {
    onBack: (fn) => void App.addListener('backButton', fn),
    onActive: (fn) => void App.addListener('appStateChange', (s) => fn(s.isActive)),
    onLink: (fn) => {
      const open = (url?: string): void => {
        const path = url && linkPath(url);
        if (path) fn(path);
      };
      void App.addListener('appUrlOpen', (e) => open(e.url));
      void App.getLaunchUrl().then((l) => {
        if (!l?.url || sessionStorage.getItem(OPENED) === l.url) return;
        sessionStorage.setItem(OPENED, l.url);
        open(l.url);
      }, quiet);
    },
    keepAwake: (on) => void (on ? KeepAwake.keepAwake() : KeepAwake.allowSleep()).catch(quiet),
    // Apple has no sign-in of its own on Android
    signInWith: platform === 'ios' ? (GOOGLE_IOS ? ['apple', 'google'] : ['apple']) : ['google'],
    signIn,
    push: platform === 'ios' || ANDROID_PUSH ? push : null,
    games: games(platform === 'ios' ? IOS_GAMES : ANDROID_GAMES),
    leave: () => void App.minimizeApp().catch(quiet),
  };
}
