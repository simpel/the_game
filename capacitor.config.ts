// The iPhone and iPad app (Capacitor): `pnpm build:app`, then `pnpm cap sync` copies the bundle into ios/.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'se.joelsanden.road', // permanent once published
  appName: 'Road',
  webDir: 'dist-app/client',
  backgroundColor: '#efe9df',
  zoomEnabled: false,
  loggingBehavior: 'debug',
  plugins: {
    // the page is light whatever the phone's theme; its own CSS keeps clear of notches (env(safe-area-inset-*))
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'LIGHT' },
    // Apple only: no Google sign-in, by choice, and the others' SDKs stay out of the apps
    SocialLogin: { providers: { apple: true, google: false, facebook: false, twitter: false } },
    // the app is open: it shows its own news, so no banner over the game
    PushNotifications: { presentationOptions: [] },
  },
};

export default config;
