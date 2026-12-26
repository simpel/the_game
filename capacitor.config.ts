// The iOS and Android apps (Capacitor): `pnpm build:app`, then `pnpm cap sync` copies the bundle into ios/ and android/.
import type { CapacitorConfig } from '@capacitor/cli';
import { UPDATE_KEY } from './src/platform/updateKey.ts';

const config: CapacitorConfig = {
  appId: 'se.joelsanden.road', // permanent once published
  appName: 'Road',
  webDir: 'dist-app/client',
  backgroundColor: '#efe9df',
  zoomEnabled: false,
  loggingBehavior: 'debug',
  android: { minWebViewVersion: 111 }, // what Vite builds for
  server: { errorPath: 'outdated.html' },
  plugins: {
    // the page is light whatever the phone's theme; its own CSS keeps clear of notches (env(safe-area-inset-*))
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    // Apple and Google only: the others' SDKs stay out of the apps
    SocialLogin: { providers: { apple: true, google: true, facebook: false, twitter: false } },
    // the app is open: it shows its own news, so no banner over the game
    PushNotifications: { presentationOptions: [] },
    // over-the-air updates (src/platform/update.ts): signed bundles only, and back to the store's one if the game
    // hasn't drawn a frame in time
    LiveUpdate: { publicKey: UPDATE_KEY || undefined, readyTimeout: 20_000, autoBlockRolledBackBundles: true, autoDeleteBundles: true },
  },
};

export default config;
