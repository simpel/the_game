// The iOS and Android apps (Capacitor): `pnpm build:app`, then `pnpm cap sync` copies the bundle into ios/ and android/.
import type { CapacitorConfig } from '@capacitor/cli';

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
  },
};

export default config;
