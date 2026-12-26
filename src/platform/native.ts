// The iOS and Android apps' side of device.ts (Capacitor). Loaded by the apps only (client-app.tsx).
import { KeepAwake } from '@capacitor-community/keep-awake';
import { App } from '@capacitor/app';
import { Clipboard } from '@capacitor/clipboard';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { SocialLogin } from '@capgo/capacitor-social-login';
import { GOOGLE_IOS, GOOGLE_WEB, type Provider } from '../auth/signInIds';
import { linkPath } from './links';
import { device, type Haptic } from './device';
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
    leave: () => void App.minimizeApp().catch(quiet),
  };
}
